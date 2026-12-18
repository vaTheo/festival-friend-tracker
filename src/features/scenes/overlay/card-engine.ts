// The one warm scene engine (003 R15, perf pass G13/R5) of its two owners: the festival card stage
// and the outfit picker's preview (007 R22, never visible together; the newer owner takes over).
// Opening a card or the picker reuses one canvas and one WebGL context instead of creating,
// compiling and losing a context each time, so the page keeps two contexts at most. The lease
// ignores the governor (006 R18): a card stage always holds its whole cast, still or animated.
import type { EngineMode, EngineState, HoverEngine, SceneHit, SceneStage, StageStatuses } from '@/features/scenes/engine/scene-engine'

// The one lazy load of the engine chunk, for the calendar overlay too; the card stage and the
// preview reach the engine only through this module, so no feature above the overlay imports it.
export type { SceneHit, SceneStage }
export type EngineModule = typeof import('@/features/scenes/engine/scene-engine')
export const loadSceneEngine = (): Promise<EngineModule> => import('@/features/scenes/engine/scene-engine')

export interface CardOwner {
  onState(state: EngineState, ready: boolean): void
  /** What the card stage plays now (its click reaction), as the engine reports it. */
  onStatus?(statuses: StageStatuses): void
  /** Drives the owner's stage like a hovered one, 30 fps: the outfit preview (007 R22, FR-005). */
  hovered?: boolean
}

export interface CardLease {
  canvas: HTMLCanvasElement
  setStages(stages: SceneStage[]): void
  setMode(mode: EngineMode): void
  /** The character under stage point (x, y), with the card's larger pick radius (R10); null when none. */
  pick(x: number, y: number): SceneHit | null
  /** Plays the click reaction of `hit` (not under reduced motion, FR-037). */
  click(hit: SceneHit): void
  /** Top of that character's head in stage coordinates; null while it is not drawn. */
  head(key: string, personId: string): { x: number; y: number } | null
  release(): void
}

interface Slot {
  canvas: HTMLCanvasElement
  engine: HoverEngine
  owner: CardOwner | null
  stages: SceneStage[]
  /** The context was lost while a card used it: replaced once that card lets go. */
  lost: boolean
}

/** Idle time after the last card closed before the context is freed. */
export const CARD_IDLE_MS = 30_000
/** Classes of the card canvas; `opacity-100` is added once its first frame is drawn. */
const CARD_CANVAS_CLASS = 'absolute inset-0 size-full opacity-0 transition-opacity duration-(--dur-glow)'
const SHOWN_CLASS = 'opacity-100'

let slot: Slot | null = null
let idleTimer = 0

function onHidden() {
  if (document.visibilityState === 'hidden' && slot && !slot.owner) disposeCardEngine()
}

function onLost() {
  if (!slot) return
  if (slot.owner) slot.lost = true
  else disposeCardEngine()
}

function cancelIdle() {
  window.clearTimeout(idleTimer)
  idleTimer = 0
}

function create(mod: EngineModule, mode: EngineMode): Slot {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('role', 'presentation')
  canvas.className = CARD_CANVAS_CLASS
  // The engine reports its first state while being created, before the slot exists.
  const ref: { slot?: Slot } = {}
  // Throws without WebGL: the card then keeps its gradient.
  const engine = mod.createSceneEngine(canvas, {
    mode,
    onState: (state, ready) => ref.slot?.owner?.onState(state, ready),
    onStatus: (statuses) => ref.slot?.owner?.onStatus?.(statuses),
    prewarm: false,
  })
  ref.slot = { canvas, engine, owner: null, stages: [], lost: false }
  canvas.addEventListener('webglcontextlost', onLost)
  document.addEventListener('visibilitychange', onHidden)
  return ref.slot
}

/** Frees the warm engine and its context now (idle timeout, hidden tab, lost context). */
export function disposeCardEngine() {
  cancelIdle()
  if (!slot) return
  const { canvas, engine } = slot
  slot = null
  // Removed first: dispose loses the context on purpose, which must not re-enter onLost.
  canvas.removeEventListener('webglcontextlost', onLost)
  document.removeEventListener('visibilitychange', onHidden)
  canvas.remove()
  engine.dispose()
}

// Parked out of view, the last scene keeps its materials, so its shader programs stay compiled for
// the next card, while the engine sees no visible stage: paused, its loop stopped (SC-010).
function parked(stage: SceneStage): SceneStage {
  const { box } = stage
  const height = box.bottom - box.top
  return { ...stage, box: { ...box, top: -2 * height, bottom: -height } }
}

// Same key as the engine's own stage key; not imported, so `three` stays out of the main bundle.
const keyOf = (stage: SceneStage | undefined) => (stage ? `${stage.box.festivalId}:${stage.box.segment}` : null)

function release(owned: Slot, owner: CardOwner) {
  if (slot !== owned || owned.owner !== owner) return
  owned.owner = null
  if (owner.hovered) owned.engine.hover(null)
  owned.engine.setStages(owned.stages.map(parked), 0)
  owned.canvas.classList.remove(SHOWN_CLASS)
  owned.canvas.remove()
  if (owned.lost) return disposeCardEngine()
  idleTimer = window.setTimeout(disposeCardEngine, CARD_IDLE_MS)
}

/**
 * The warm engine for `owner` (a card stage or the outfit preview), created on first use and kept
 * warm between leases; a newer owner takes it over (the canvas moves to its box). Throws when
 * WebGL is unavailable.
 */
export function acquireWarmEngine(mod: EngineModule, mode: EngineMode, owner: CardOwner): CardLease {
  cancelIdle()
  slot ??= create(mod, mode)
  const owned = slot
  // A takeover from the preview: its stage is not hovered any more.
  if (owned.owner?.hovered) owned.engine.hover(null)
  owned.owner = owner
  owned.canvas.classList.remove(SHOWN_CLASS)
  owned.engine.setMode(mode)
  return {
    canvas: owned.canvas,
    setStages(stages) {
      if (slot !== owned || owned.owner !== owner) return
      owned.stages = stages
      owned.engine.setStages(stages, 0)
      if (owner.hovered) owned.engine.hover(keyOf(stages[0]))
    },
    setMode(mode) {
      if (slot !== owned || owned.owner !== owner) return
      owned.engine.setMode(mode)
      // The engine eases only a stage that moves when hovered: after a still spell, hover it anew.
      if (!owner.hovered) return
      owned.engine.hover(null)
      owned.engine.hover(keyOf(owned.stages[0]))
    },
    pick: (x, y) => (slot === owned && owned.owner === owner ? owned.engine.pick(x, y) : null),
    click(hit) {
      if (slot === owned && owned.owner === owner) owned.engine.click(hit)
    },
    head: (key, personId) => (slot === owned && owned.owner === owner ? owned.engine.head(key, personId) : null),
    release: () => release(owned, owner),
  }
}
