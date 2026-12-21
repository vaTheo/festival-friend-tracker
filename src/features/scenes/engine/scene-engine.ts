// Lazy entry of the scene engine, reached only through `import()` from SceneOverlay: owns the runtime states `running` / `still` /
// `paused` / `lost` and the shared 12 fps beat (hovered stage eases to 30, frozen stages are one blit), and builds the stages on the one surface.
import type { Ambiance } from '@/domain/ambiance'
import { easeInOut, lerp } from '@/domain/motion'
import { PERSON_COLORS } from '@/domain/palette'
import { castMember, type CastMember } from '@/domain/scene-people'
import type { StageBox } from '@/domain/stage-layout'
import { camp } from '@/features/scenes/scenarios/camp'
import { danceCircle } from '@/features/scenes/scenarios/dance-circle'
import { games } from '@/features/scenes/scenarios/games'
import { livingFestival } from '@/features/scenes/scenarios/living-festival'
import { parade } from '@/features/scenes/scenarios/parade'
import { spinJam } from '@/features/scenes/scenarios/spin-jam'
import { swim } from '@/features/scenes/scenarios/swim'
import { AMBIENT_FPS, createLossHistory, HOVER_FPS, type DetailLevel, type LossHistory, type LossStep } from './governor'
import { createLivingStage, type LivingStage, type StageStatus } from './living-stage'
import { CARD_PICK_RADIUS, pick, type PickedPerson, type SceneHead } from './picking'
import { beatTime, createFrameLoop } from './frame-loop'
import { createStageRenderer } from './renderer'
import type { DrawItem } from './renderer-types'
import { portrait } from './portrait'
import { STILL_TIME, type Scenario, type StageScene } from './scenario'

/** States the engine reports; `loading` and `unsupported` belong to the overlay. */
export type EngineState = 'running' | 'still' | 'paused' | 'lost'
export type EngineMode = 'running' | 'still'

/** What a stage marker mirrors (contracts/ui.md): moving now, and what its living stage plays. */
export interface StageMarks extends StageStatus {
  /** Drawn live now (friends, a farewell, or easing): `data-stage-active`. */
  active: boolean
  /** A scene or ambiance cross-fade in flight: `data-fading`. */
  fading: boolean
  /** The focus, moving, engine running: `data-smooth`. Absent rather than false, like the attribute:
   *  `reportMarks` writes `|| undefined` so JSON drops the key and the marks signature stays the same for non-focus stages. */
  smooth?: true
}

/** Stage key (`festivalId:segment`) → its marks, for every stage of the current layout. */
export type StageStatuses = ReadonlyMap<string, StageMarks>

export interface SceneEngineOptions {
  mode: EngineMode
  /**
   * Called on every state or readiness change. `setStages` with a different stage set reports
   * `ready = false` synchronously, then `true` after a complete draw.
   */
  onState(state: EngineState, ready: boolean): void
  /** Governor step to still mode (level 2). */
  onDetail?(level: DetailLevel): void
  /**
   * Default true. The card stage passes false: it draws one known scene, and building the
   * sample stages would only delay its first frame.
   */
  prewarm?: boolean
  /** The marks of every stage; called when one of them changes. */
  onStatus?(statuses: StageStatuses): void
  /** Default true; false for the restart after a second graphics loss. */
  antialias?: boolean
  /** Graphics losses of the page, kept across engines by the overlay; default: this engine's own. */
  losses?: LossHistory
  /**
   * A loss the engine cannot come back from as is: start a new engine on a new canvas without
   * antialiasing, or give the scenes up. Without it every loss waits for the restore.
   */
  onLoss?(step: Exclude<LossStep, 'restore'>): void
}

export interface SceneStage {
  /** Scroller coordinates, the day-cell area of the stage. */
  box: StageBox
  /** Height under the lowest bar of the row: the camera fits the scene there. */
  freeHeight: number
  /** A festival scene; the picker preview leases the warm engine with `portrait`. */
  scene: StageScene
  /** The festival's whole cast, in attendance order; the same array while it is unchanged. */
  cast: readonly CastMember[]
  /** This segment carries the cast; the other segments of the festival are decor only. */
  castHere: boolean
  ambiance: Ambiance
}

/** A character under a point: its stage key, who it is and its head, scroller coordinates. */
export interface SceneHit extends PickedPerson {
  key: string
  head: { x: number; y: number }
}

interface SceneEngine {
  /** Stages in scroller coordinates; `viewTop` is the weekday header bottom (nothing drawn above). */
  setStages(stages: SceneStage[], viewTop: number): void
  /** The character drawn under scroller point (x, y), as last posed; null in a bar band or above `viewTop`. */
  pick(x: number, y: number): SceneHit | null
  /** Top of the head of `personId` on stage `key`, scroller coordinates; null when not drawn or under the weekday header. */
  head(key: string, personId: string): { x: number; y: number } | null
  /** Plays the click reaction of `hit`; false (nothing plays) under reduced motion or still mode. */
  click(hit: SceneHit): boolean
  redraw(): void
  setMode(mode: EngineMode): void
  dispose(): void
}

/** What the calendar overlay drives on top of `SceneEngine`. */
export interface HoverEngine extends SceneEngine {
  /** Key of the stage at the smooth rate (mouse hover or touch focus), null when none. */
  hover(key: string | null): void
}

// Hover wake and settle of the rate, 12 → 30 → 12 (the app's easing).
const WAKE_S = 0.3
const SETTLE_S = 0.5
// A late frame (busy main thread) must not jump an easing to its end.
const MAX_STEP_S = 0.1
// A rate easing down may put the beat a little behind the last time drawn: held there, never back.
const MAX_HOLD_S = 0.1

/** Cross-fade of a scene or ambiance change. */
const FADE_S = 0.3

/** Frame rate of a stage at hover easing `mix` (0: ambient, 1: hovered). */
const rateOf = (mix: number) => lerp(AMBIENT_FPS, HOVER_FPS, easeInOut(mix))

// The seven scenes and the picker's portrait: a full Record, so a key without a scenario fails the typecheck.
const SCENARIOS: Record<StageScene, Scenario> = { 'dance-circle': danceCircle, camp, games, 'living-festival': livingFestival, parade, 'spin-jam': spinJam, swim, portrait }

/** Scene seconds now, quantised to the ambient beat the frames are drawn on: a change never sits between beats. */
const sceneNow = () => beatTime(performance.now(), AMBIENT_FPS)

const stageKey = ({ box }: SceneStage) => `${box.festivalId}:${box.segment}`
// The card stage's segment (data-model "Stage"): picked by head radius, it has no bar band.
const CARD_SEGMENT = -1

/** One built stage and what it was built from. */
interface Built {
  view: LivingStage
  scene: StageScene
  ambiance: Ambiance
  castHere: boolean
  cast: readonly CastMember[]
  /** The picture this one fades in over, with the clock of the fade (shared with its draw item). */
  fade?: { from: LivingStage; mix: number; start: number }
}

/** The previous item of a stage, when it would draw exactly the same (kept so `items` keeps its identity). */
const sameItem = (item: DrawItem | undefined, key: string, stage: SceneStage, view: LivingStage, fade: Built['fade']): item is DrawItem =>
  item !== undefined &&
  item.key === key &&
  item.view === view &&
  item.fade === fade &&
  item.freeHeight === stage.freeHeight &&
  item.box.left === stage.box.left &&
  item.box.top === stage.box.top &&
  item.box.right === stage.box.right &&
  item.box.bottom === stage.box.bottom

/** Runs a stage call that may throw from a scenario: a broken scene loses its cast, never the engine. */
function guarded(run: () => void) {
  try {
    run()
  } catch (error) {
    console.error(error)
  }
}

// Wide and narrow, with friends: the cast batch, the decor and the accents of both layouts.
const SAMPLE_CAST: CastMember[] = PERSON_COLORS.slice(0, 5).map((color, i) => castMember({ id: `prewarm-${i}`, color, name: '' }))
const SAMPLE_SIZES = [
  { width: 1200, height: 180, freeHeight: 120 },
  { width: 180, height: 130, freeHeight: 70 },
]

/**
 * Laid-out stages whose programs cover what a calendar stage draws: compiled at creation,
 * so a stage first scrolled into view compiles nothing mid-scroll.
 */
export function sampleStages(multiDraw: boolean): LivingStage[] {
  return SAMPLE_SIZES.map((size) => {
    const view = createLivingStage({ scenario: danceCircle, seed: 'prewarm', ambiance: 'during', castHere: true, cast: SAMPLE_CAST, multiDraw })
    view.layout(size)
    return view
  })
}

/** Throws when WebGL is unavailable: the overlay turns that into `unsupported`. */
export function createSceneEngine(canvas: HTMLCanvasElement, opts: SceneEngineOptions): HoverEngine {
  // Still mode turns still through state(); refresh() then stops the loop and draws the frozen pictures.
  const renderer = createStageRenderer(canvas, {
    antialias: opts.antialias,
    onDetail(level) {
      opts.onDetail?.(level)
      refresh()
    },
    onResize() {
      refresh()
    },
    info: {
      pick(x, y) {
        const origin = canvas.getBoundingClientRect()
        const hit = pickAt(x - origin.left, y - origin.top)
        return hit && { festivalId: hit.festivalId, personId: hit.personId }
      },
      heads() {
        const origin = canvas.getBoundingClientRect()
        return items.flatMap(({ key, box }): SceneHead[] =>
          (stages.get(key)?.view.targets() ?? []).flatMap(({ personId, head }) => {
            const x = box.left + head.x
            const y = box.top + head.y
            // Only heads a click would reach: not covered by a nearer character, the header or a bar band.
            if (pickAt(x, y)?.personId !== personId) return []
            return [{ festivalId: box.festivalId, personId, x: origin.left + x, y: origin.top + y }]
          }),
        )
      },
    },
  })
  const losses = opts.losses ?? createLossHistory()
  let mode = opts.mode
  let disposed = false
  // Kept alive, never drawn: disposing them would release the shader programs they warmed.
  let samples: LivingStage[] = []
  // A parallel compile in flight (real GPUs): drawing now would wait for the link on the main thread.
  let warming = false
  let warmed = 0
  const prewarm = () => {
    if (opts.prewarm === false) return
    for (const sample of samples) sample.dispose()
    samples = sampleStages(renderer.multiDraw)
    const pending = renderer.compile(samples.map((view) => ({ view, stillTime: STILL_TIME })))
    if (!pending) return
    warming = true
    const run = ++warmed
    void pending.then(() => {
      if (run !== warmed || disposed) return
      warming = false
      refresh()
    })
  }
  prewarm()
  let stages = new Map<string, Built>()
  let currentStages: SceneStage[] = []
  let items: DrawItem[] = []
  let viewTop = 0
  let lost = false
  // A complete draw of every visible stage happened since the stage set last changed.
  let drawn = false
  let last = ''
  let lastMarks = ''

  // Hover easing by stage key: 0 ambient, 1 hovered (absent: 0).
  const mixes = new Map<string, number>()
  // Scene time last drawn per stage key (an easing rate never draws it back in time).
  const held = new Map<string, number>()
  let hovered: string | null = null
  // rAF time of the previous loop tick, null while the loop is stopped (easings step in rAF time).
  let lastTick: number | null = null

  const hidden = () => document.visibilityState === 'hidden'
  /** Animation allowed at all: reduced motion and governor still mode keep everything frozen. */
  const allowed = () => mode === 'running' && !renderer.detail.still
  /** Drawn live at `atMs` (performance.now ms): friends on stage or a farewell running. */
  const moving = (item: DrawItem, atMs: number) => allowed() && (item.fade !== undefined || (stages.get(item.key)?.view.animated(atMs / 1000) ?? false))
  const animating = () => {
    const at = performance.now()
    return items.some((item) => moving(item, at) && renderer.visible(item.box, viewTop))
  }
  const state = (): EngineState => {
    if (lost) return 'lost'
    if (hidden() || renderer.visibleCount(items, viewTop) === 0) return 'paused'
    return animating() ? 'running' : 'still'
  }
  /** The canvas runs at 30 while a stage is hovered or easing, else on the ambient beat. */
  const loopFps = () => (mixes.size > 0 || items.some((item) => item.fade) ? HOVER_FPS : AMBIENT_FPS)
  const reportMarks = (now: EngineState) => {
    if (!opts.onStatus) return
    const at = performance.now()
    const marks = new Map<string, StageMarks>()
    for (const item of items) {
      const view = stages.get(item.key)?.view
      if (!view) continue
      const active = now === 'running' && moving(item, at)
      marks.set(item.key, { active, fading: item.fade !== undefined, smooth: (active && item.key === hovered) || undefined, ...view.status(at / 1000) })
    }
    const signature = JSON.stringify([...marks])
    if (signature === lastMarks) return
    lastMarks = signature
    opts.onStatus(marks)
  }
  const report = () => {
    const now = state()
    const ready = now === 'paused' || (now !== 'lost' && drawn)
    reportMarks(now)
    const key = `${now}:${ready}`
    if (key === last) return
    last = key
    opts.onState(now, ready)
  }

  /** Moves each hover easing by one loop tick of rAF time `nowMs`. */
  const step = (nowMs: number) => {
    const dt = lastTick === null ? 0 : Math.min(MAX_STEP_S, (nowMs - lastTick) / 1000)
    lastTick = nowMs
    // Armed while it moves, dropped when it stops: a lasting focus must wake on a late stage,
    // new friends or the end of reduced motion, and free the canvas when its farewell ends.
    const focus = items.find((item) => item.key === hovered)
    const up = focus !== undefined && moving(focus, performance.now())
    if (up && !mixes.has(focus.key)) mixes.set(focus.key, 0)
    for (const [key, mix] of mixes) {
      const rising = up && key === hovered
      const next = rising ? Math.min(1, mix + dt / WAKE_S) : Math.max(0, mix - dt / SETTLE_S)
      if (next === 0 && !rising) mixes.delete(key)
      else mixes.set(key, next)
    }
  }

  // The frame's clock: rAF ms for loop frames, performance.now() ms for layout draws.
  let frameNow = 0
  let frameAt = 0
  /** Scene time of `item` in this frame, on its beat; null: its frozen picture. */
  const timeOf = (item: DrawItem): number | null => {
    if (!moving(item, frameAt)) return null
    let time = beatTime(frameNow, rateOf(mixes.get(item.key) ?? 0))
    const before = held.get(item.key)
    if (before !== undefined && time < before && before - time < MAX_HOLD_S) time = before
    held.set(item.key, time)
    return time
  }

  /** Moves each cross-fade to `atMs` (performance.now ms); a finished one, or none allowed any more, ends. */
  const advanceFades = (atMs: number) => {
    let ended = false
    for (const built of stages.values()) {
      const { fade } = built
      if (!fade) continue
      const progress = (atMs - fade.start) / (FADE_S * 1000)
      if (progress < 1 && allowed()) {
        fade.mix = easeInOut(Math.max(0, progress))
        continue
      }
      built.fade = undefined
      guarded(() => fade.from.dispose())
      const item = items.find(({ view }) => view === built.view)
      if (item) item.fade = undefined
      ended = true
    }
    // A new list lets the renderer free the outgoing picture's still.
    if (ended) items = items.slice()
  }

  // What the last still draw showed (items keep their identity while nothing moved): a measure pass
  // after an unrelated DOM mutation (toast, dialog) would otherwise draw every stage again.
  let stillItems: DrawItem[] | null = null
  let stillTop = 0
  let stillWidth = 0
  let stillHeight = 0
  /** False when nothing was drawn (lost, hidden, warming, or the same frozen picture). */
  const draw = (nowMs: number | null, gapMs?: number): boolean => {
    if (lost || hidden() || warming) return false
    advanceFades(performance.now())
    if (nowMs === null) {
      const same = stillItems === items && stillTop === viewTop && stillWidth === renderer.width && stillHeight === renderer.height
      if (same && drawn) return false
      stillItems = items
      stillTop = viewTop
      stillWidth = renderer.width
      stillHeight = renderer.height
      renderer.draw(items, viewTop, null)
      stillDraws++
      // Stages drawn directly are not their final still (accents unposed): not ready, one more frame paints more.
      drawn = renderer.unpainted === 0
      if (!drawn) paintLater()
      return true
    }
    stillItems = null
    frameNow = nowMs
    frameAt = performance.now()
    renderer.draw(items, viewTop, timeOf, 1000 / loopFps(), gapMs)
    drawn = true
    return true
  }
  // The frame asked to paint the stills a still draw left unpainted (0: none asked).
  let painting = 0
  // Still draws so far, and the count the paint frames last saw (-1: none seen since a layout draw).
  let stillDraws = 0
  let seen = -1
  const paintLater = () => {
    if (painting === 0) painting = requestAnimationFrame(onPaintFrame)
  }
  const onPaintFrame = () => {
    painting = 0
    // A layout draw (scroll, resize) can follow in this same frame: draw only after a whole frame
    // without one, so a frame holds a single draw and at most 2 paints.
    if (seen !== stillDraws) {
      seen = stillDraws
      return paintLater()
    }
    // `drawn` false: this still draw goes through even with the same items.
    refresh()
    seen = stillDraws
  }
  const loop = createFrameLoop((now, gapMs) => {
    // Self-stopping guard: a pause no event announced still cancels rAF within a frame.
    if (state() !== 'running') return refresh()
    step(now)
    draw(now, gapMs)
    report()
    // The last farewell just ended: stop the loop and keep the frozen pictures.
    if (state() !== 'running') refresh()
  }, loopFps)
  // Loop only while something moves: it must be stopped within a frame otherwise. `settled`:
  // nothing changed since the last draw, so a frame whose beat is already drawn can wait.
  const refresh = (settled = false) => {
    // Reduced motion or still mode: no easing, every stage frozen at once.
    if (!allowed()) mixes.clear()
    const now = state()
    if (now === 'running') loop.start()
    else {
      loop.stop()
      lastTick = null
    }
    if (now === 'running') {
      // The loop then skips the rest of this beat: a scroll frame draws once. No gap for the
      // governor: its lateness comes from the loop's own frames, in rAF time. Only a frame really
      // drawn counts: a skipped one (warming, hidden) must not swallow the loop's next beat.
      if ((!settled || !loop.recent()) && draw(performance.now())) loop.touch()
    } else if (now !== 'lost') {
      // `paused` with no visible stage still draws (a bare clear): the canvas would keep the last
      // scenes over empty weeks otherwise. Hidden or lost tabs draw nothing.
      draw(null)
    }
    report()
  }

  /** The character under scroller point (x, y): only in the stage holding it, below its bar band. */
  const pickAt = (x: number, y: number): SceneHit | null => {
    if (lost || y < viewTop) return null
    const item = items.find(({ box }) => x >= box.left && x < box.right && y >= box.top && y < box.bottom)
    const view = item && stages.get(item.key)?.view
    if (!item || !view) return null
    const { box } = item
    const card = box.segment === CARD_SEGMENT
    if (!card && y - box.top < box.bottom - box.top - item.freeHeight) return null
    const hit = pick(view.targets(), x - box.left, y - box.top, card ? CARD_PICK_RADIUS : undefined)
    if (!hit) return null
    return { key: item.key, festivalId: box.festivalId, personId: hit.personId, head: { x: box.left + hit.head.x, y: box.top + hit.head.y } }
  }

  /** A living stage for `stage`, laid out at its real size (the renderer's first layout is then a no-op). */
  const build = (stage: SceneStage): Built => {
    const { box, freeHeight, scene, castHere, cast, ambiance } = stage
    const view = createLivingStage({ scenario: SCENARIOS[scene], seed: box.festivalId, ambiance, castHere, cast, multiDraw: renderer.multiDraw })
    guarded(() => view.layout({ width: box.right - box.left, height: box.bottom - box.top, freeHeight }))
    return { view, scene, ambiance, castHere, cast }
  }

  /** Rebuilds or updates what changed; true when the set of stages or what one of them shows changed. */
  const sync = (next: SceneStage[]): boolean => {
    let changed = next.length !== stages.size
    let same = next.length === items.length
    const keep = new Map<string, Built>()
    const list = next.map((stage, i) => {
      const key = stageKey(stage)
      const old = stages.get(key)
      let built = old
      // A new scene or ambiance is a new picture that fades in over the old one.
      const retheme = old !== undefined && (old.scene !== stage.scene || old.ambiance !== stage.ambiance)
      if (old && (retheme || old.castHere !== stage.castHere)) built = undefined
      if (!built) {
        changed = true
        built = build(stage)
        if (old && retheme && allowed()) built.fade = { from: old.view, mix: 0, start: performance.now() }
      } else if (built.cast !== stage.cast) {
        changed = true
        // A new cast walks in or says goodbye on the shared clock; reduced motion swaps at once.
        const { view } = built
        guarded(() => view.setCast(stage.cast, sceneNow(), !allowed()))
        built.cast = stage.cast
      }
      const { view } = built
      keep.set(key, built)
      const { fade } = built
      const before = items[i]
      if (sameItem(before, key, stage, view, fade)) return before
      same = false
      return { key, box: stage.box, freeHeight: stage.freeHeight, view, stillTime: STILL_TIME, fade }
    })
    if (!same) items = list
    for (const [key, old] of stages) {
      const now = keep.get(key)
      if (now === old) continue
      // The replaced picture lives on as the outgoing one of its successor; an older outgoing one is done.
      if (now?.fade?.from !== old.view) old.view.dispose()
      if (old.fade) old.fade.from.dispose()
    }
    for (const key of [...mixes.keys(), ...held.keys()]) {
      if (keep.has(key)) continue
      mixes.delete(key)
      held.delete(key)
    }
    stages = keep
    return changed
  }
  const rebuildAll = () => {
    for (const { view, fade } of stages.values()) {
      view.dispose()
      fade?.from.dispose()
    }
    stages.clear()
  }

  // three's own listener prevents the default too; this one moves the state machine.
  const onLost = (event: Event) => {
    event.preventDefault()
    lost = true
    drawn = false
    refresh()
    // 2nd loss within a minute: restart without antialiasing; 3rd: give up.
    const step = losses.record(performance.now())
    if (step !== 'restore') opts.onLoss?.(step)
  }
  const onRestored = () => {
    lost = false
    // Programs and buffers died with the context: every stage is built again.
    rebuildAll()
    items = []
    prewarm()
    sync(currentStages)
    refresh()
  }
  const onVisibility = () => refresh()
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', onVisibility)
  report()

  return {
    setStages(next, top) {
      currentStages = next
      const before = items
      const moved = top !== viewTop
      viewTop = top
      const changed = sync(next)
      if (changed) {
        drawn = false
        report()
      }
      // Drawn in the same frame as the measure pass, so the scenes never lag the scrolled DOM.
      refresh(!changed && !moved && items === before)
    },
    redraw() {
      stillItems = null
      refresh()
    },
    pick: pickAt,
    head(key, personId) {
      const item = items.find((candidate) => candidate.key === key)
      const target = stages.get(key)?.view.targets().find((t) => t.personId === personId)
      if (!item || !target || lost) return null
      const y = item.box.top + target.box.top
      return y < viewTop ? null : { x: item.box.left + target.head.x, y }
    },
    click(hit) {
      const view = stages.get(hit.key)?.view
      if (!view || !allowed() || !view.click(hit.personId, sceneNow())) return false
      // The loop draws the reaction at its next beat; the marker reports it now.
      report()
      return true
    },
    setMode(next) {
      mode = next
      // The loop draws every stage now: a pending paint frame would draw once more beside it.
      if (next === 'running' && painting !== 0) {
        cancelAnimationFrame(painting)
        painting = 0
      }
      refresh()
    },
    hover(key) {
      if (key === hovered) return
      hovered = key
      // The canvas goes to 30 at once; the stage's own rate eases up from 12. A frozen stage (no
      // friends) has nothing to speed up: the canvas stays on the ambient beat.
      const item = items.find((candidate) => candidate.key === key)
      if (item && moving(item, performance.now())) mixes.set(item.key, mixes.get(item.key) ?? 0)
      refresh(true)
    },
    dispose() {
      disposed = true
      loop.stop()
      cancelAnimationFrame(painting)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      document.removeEventListener('visibilitychange', onVisibility)
      rebuildAll()
      for (const sample of samples) sample.dispose()
      renderer.dispose()
    },
  }
}
