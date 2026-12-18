// One living stage (006, research R3, R7, R8, R9; spike shared/stage.ts with the opt/combined
// `keepdecor`, `freedecor` and `asyncbuild` as plain behaviour): the scene graph of one festival stage
// split in a still part (background, backdrop, accents while frozen), painted once by the renderer,
// and a live part (the cast and the moving accents) posed at each beat. A people change rebuilds only
// the cast; the last leaver gets its farewell; an earlier change's leavers keep walking off in a
// farewell build of their own (FR-008, farewells.ts); clicks are kept by person id. No renderer here.
import * as THREE from 'three'
import type { Ambiance } from '@/domain/ambiance'
import { farewellRunning, peopleChange, type CastMember, type PeopleChange } from '@/domain/scene-people'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { createBackground, dust, riverWater, type Background, type Dust, type RiverWater, type StageSize } from './background'
import { ambianceStage } from './ambiances'
import { makeBounds } from './bounds'
import { createCastDraw } from './batching'
import type { Drawer } from './draw-helpers'
import { createCharacter } from './characters'
import { G, mesh, stretch, toon } from './materials'
import { dress } from './dress'
import { disposeFarewell, poseFarewells, runningChained, type Farewell } from './farewells'
import { characterTarget, type PickTarget } from './picking'
import { flat } from './prop-materials'
import {
  MAX_ACCENTS,
  STILL_TIME,
  type Accent,
  type Bounds,
  type Character,
  type CharacterOptions,
  type Click,
  type DecorContext,
  type Restyle,
  type Scenario,
  type ScenarioContext,
  type Stage,
} from './scenario'
import { mergeStatic } from './static-merge'
import { blitCamera, blitScene } from './still-picture'

/** Scene seconds a click stays visible to the scene (data-model "Scenario input"). */
export const CLICK_KEEP_S = 9
/** A parallel compile that never reports (lost context) must not hold the first picture (as 003). */
export const COMPILE_CAP_MS = 3000
// Bank of the lagoon (003 river): the water runs from here to the window bottom.
const WATER_FAR = -0.3

/** What a stage needs from the renderer to compile its programs (a stand-in in unit tests). */
export type StageCompiler = Pick<THREE.WebGLRenderer, 'compileAsync' | 'getRenderTarget' | 'setRenderTarget'>

interface LivingStageInput {
  scenario: Scenario
  /** Stage seed: the festival id. */
  seed: string
  ambiance: Ambiance
  /** The one segment of the festival that carries the cast (R12); false: decor only. */
  castHere: boolean
  cast: readonly CastMember[]
  /** The renderer has WEBGL_multi_draw (`hasMultiDraw`): the cast is one batch; otherwise 003 instancing. */
  multiDraw?: boolean
}

/** What a stage plays now, as its overlay marker mirrors it (contracts/ui.md, R20). */
export interface StageStatus {
  /** Leavers still drawn (their farewell runs). */
  leavers: number
  /** `out` while a leave plays (also with a join at once), `in` while only a join plays. */
  walking: 'in' | 'out' | null
  /** Person id of the latest click a scene still sees. */
  reaction: string | null
}

export interface LivingStage {
  readonly camera: THREE.OrthographicCamera
  /** Background, backdrop and frozen accents: rendered into the still picture only. */
  readonly still: THREE.Group
  /** Cast, its batch or instances and the moving accents: rendered over the still every live frame. */
  readonly live: THREE.Group
  /** Null before the first layout. */
  readonly bounds: Bounds | null
  /** One per cast member, in cast order; leavers are not in it (never picked). */
  readonly characters: readonly Character[]
  /** The still picture no longer matches `still`: paint it before the next blit. */
  readonly stillDirty: boolean
  /** Moves on every cast build: a frozen picture painted with an older cast is stale. */
  readonly castVersion: number
  /** Fits to `size` (CSS px); a new size rebuilds everything and keeps the running change. */
  layout(size: StageSize): void
  /** New cast at scene time `time`: only the cast is rebuilt. `instant` (reduced motion): no walk, no farewell. */
  setCast(cast: readonly CastMember[], time: number, instant?: boolean): void
  setAmbiance(ambiance: Ambiance): void
  /** A click on a cast member at scene time `time`; false for anyone else (leavers included). */
  click(personId: string, time: number): boolean
  /** Hit areas of the cast members shown in the last pose, stage CSS px (leavers never). */
  targets(): PickTarget[]
  /** True while something moves: a cast, or the last leaver's farewell. */
  animated(time: number): boolean
  status(time: number): StageStatus
  /** Poses the live part for scene time `time` and syncs its instances; ends a finished farewell. `still`: a frozen picture. */
  pose(time: number, still?: boolean): void
  /** Poses the frozen accents at STILL_TIME, lets `draw` render `still`, then frees the merged decor buffers. */
  paintStill(draw: (root: THREE.Group, camera: THREE.OrthographicCamera) => void): void
  /** Compiles what the stage draws (still for a target, live and blit for the canvas), at most COMPILE_CAP_MS. */
  compile(compiler: StageCompiler, lights: THREE.Scene): Promise<void>
  dispose(): void
}

function group(name: string): THREE.Group {
  const g = new THREE.Group()
  g.name = name
  return g
}

function meshCount(root: THREE.Object3D): number {
  let n = 0
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) n++
  })
  return n
}

/** Puts the parts of every `character` back on layer 0, so a new drawing pass collects them again. */
function restoreSources(node: THREE.Object3D, inside: boolean) {
  if (inside) node.layers.set(0)
  for (const child of node.children) restoreSources(child, inside || node.name === 'character')
}

/**
 * Compiles the programs of what `root` draws now (visible, on the camera's layers): one mesh per
 * (material, geometry, instancing) is enough; three's own compile would also build programs for
 * hidden parts and instanced sources (layer 1).
 */
function compileDrawn(compiler: StageCompiler, root: THREE.Object3D, camera: THREE.Camera, lights: THREE.Scene): Promise<unknown>[] {
  const picked = new Map<string, THREE.Object3D>()
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh
    if (!(m.isMesh || (o as THREE.Points).isPoints) || !o.layers.test(camera.layers)) return
    const instanced = o as THREE.InstancedMesh
    const key = `${(m.material as THREE.Material).id}:${m.geometry.id}:${instanced.isInstancedMesh ? 1 : 0}:${instanced.instanceColor ? 1 : 0}`
    if (!picked.has(key)) picked.set(key, o)
  })
  return [...picked.values()].map((o) => compiler.compileAsync(o, camera, lights))
}

/** Where one `build` goes: its characters into `root`, its leavers also into `leavers`. */
interface BuildTarget {
  cast: readonly CastMember[]
  change: PeopleChange | null
  root: THREE.Group
  leavers: Character[]
  /** A farewell copy (farewells.ts): its cast only places its leavers, never attached nor drawn. */
  leaversOnly: boolean
}

// The look too (007 R18): a saved outfit alone rebuilds the cast, with no walk-in (same ids).
// Names are not drawn, so a rename alone keeps the cast (the overlay's sameCastAndNames does not).
function sameDrawnCast(a: readonly CastMember[], b: readonly CastMember[]): boolean {
  return a.length === b.length && a.every((m, i) => m.personId === b[i].personId && m.colour === b[i].colour && m.look === b[i].look)
}

class Living implements LivingStage {
  readonly still = group('still')
  readonly live = group('live')
  readonly camera: THREE.OrthographicCamera
  bounds: Bounds | null = null
  stillDirty = true
  castVersion = 0

  private readonly scenario: Scenario
  private readonly seed: string
  private ambiance: Ambiance
  private readonly castHere: boolean
  private readonly multiDraw: boolean
  private cast: CastMember[]
  /** Everyone of the cast and of the running changes, by person id: leavers are built from it. */
  private members = new Map<string, CastMember>()
  /** Latest scene time seen (cast change or pose): an ended farewell is not built again. */
  private clock = -Infinity
  private size: StageSize | null = null

  private readonly backgroundRoot = group('background')
  private readonly backdropRoot = group('backdrop')
  private readonly accentRoot = group('accents')
  private readonly castRoot = group('cast')
  private readonly background: Background
  private readonly water: RiverWater | null
  private readonly air: Dust | null
  private merged: THREE.BufferGeometry[] = []
  private backdropCleanup: (() => void) | null = null
  private accents: readonly Accent[] = []

  private stage: Stage | null = null
  private made: Character[] = []
  private leavers: Character[] = []
  private farewells: Farewell[] = []
  private drawer: Drawer | null = null
  private drawnMeshes = -1
  private change: PeopleChange | null = null
  private restyle: Restyle | undefined = undefined
  private zoom: number | undefined = undefined
  private clicks: Click[] = []

  constructor(input: LivingStageInput) {
    this.scenario = input.scenario
    this.seed = input.seed
    this.ambiance = input.ambiance
    this.castHere = input.castHere
    this.multiDraw = input.multiDraw === true
    this.cast = input.cast.slice()
    const { kind, water, sky } = input.scenario.background
    this.background = createBackground(this.backgroundRoot, kind, sky)
    this.camera = this.background.camera
    this.water = water ? riverWater() : null
    if (this.water) {
      this.water.mesh.name = 'water'
      this.backgroundRoot.add(this.water.mesh)
    }
    // The spike's dancefloor background came with its dust.
    this.air = kind === 'dancefloor' ? dust() : null
    if (this.air) this.backgroundRoot.add(this.air.points)
    this.still.add(this.backgroundRoot, this.backdropRoot)
    this.live.add(this.castRoot)
  }

  get characters(): readonly Character[] {
    return this.stage?.characters ?? []
  }

  layout(size: StageSize) {
    const last = this.size
    if (last && last.width === size.width && last.height === size.height && last.freeHeight === size.freeHeight) return
    this.size = { ...size }
    this.fit(size)
  }

  private zoomOf(cast: readonly CastMember[]): number | undefined {
    return this.scenario.zoomFor?.(cast) ?? this.scenario.zoom
  }

  private fit(size: StageSize) {
    // The change is kept: a resize mid walk-in or farewell replays the same instant (FR-014).
    this.zoom = this.zoomOf(this.cast)
    const frame = this.background.fit(size, this.zoom)
    const width = this.camera.right - this.camera.left
    this.water?.layout(frame, WATER_FAR, (this.scenario.background.sky.sunX - 0.5) * width)
    this.air?.seed(this.rng('dust'), width)
    this.background.update(STILL_TIME)
    this.water?.update(STILL_TIME)
    this.air?.update(STILL_TIME)
    this.bounds = makeBounds(this.camera, frame.near, size)
    this.rebuild()
  }

  setCast(next: readonly CastMember[], time: number, instant = false) {
    if (sameDrawnCast(this.cast, next)) {
      this.cast = next.slice()
      return
    }
    const ids = next.map((m) => m.personId)
    this.clock = Math.max(this.clock, time)
    for (const m of [...this.cast, ...next]) this.members.set(m.personId, m)
    this.change = instant
      ? null
      : peopleChange(
          this.cast.map((m) => m.personId),
          ids,
          time,
          this.change,
        )
    this.restyle = instant ? undefined : { at: time, before: this.cast }
    this.cast = next.slice()
    this.forgetMembers()
    this.clicks = this.clicks.filter((c) => ids.includes(c.id))
    if (!this.bounds) return
    // A look that needs another framing (the preview's star beanie) refits the camera.
    if (this.size && this.zoomOf(this.cast) !== this.zoom) return this.fit(this.size)
    this.buildCast()
    this.placeAccents()
  }

  setAmbiance(ambiance: Ambiance) {
    if (ambiance === this.ambiance) return
    this.ambiance = ambiance
    if (this.bounds) this.rebuild()
  }

  click(personId: string, time: number): boolean {
    if (!this.stage || !this.cast.some((m) => m.personId === personId)) return false
    this.clicks = this.clicks.filter((c) => time - c.time <= CLICK_KEEP_S)
    this.clicks.push({ id: personId, time })
    return true
  }

  targets(): PickTarget[] {
    const bounds = this.bounds
    if (!bounds) return []
    return this.characters.flatMap((character) => characterTarget(character, bounds) ?? [])
  }

  animated(time: number): boolean {
    return this.stage !== null && (this.cast.length > 0 || farewellRunning(this.change, time))
  }

  status(time: number): StageStatus {
    const change = this.stage ? this.change : null
    const farewell = change !== null && farewellRunning(change, time)
    const earlier = this.farewells.filter((f) => farewellRunning(f.change, time))
    const leaving = (farewell && change.left.length > 0) || earlier.length > 0
    return {
      leavers: (farewell ? this.leavers.length : 0) + earlier.reduce((n, f) => n + f.leavers.length, 0),
      walking: leaving ? 'out' : farewell ? 'in' : null,
      reaction: this.clicksAt(time).at(-1)?.id ?? null,
    }
  }

  pose(time: number, still = false) {
    this.clock = Math.max(this.clock, time)
    if (this.stage && !this.animated(time)) {
      // The last leaver is gone: the stage is still again, its accents back in the picture.
      this.disposeCast()
      this.placeAccents()
    }
    if (this.stage) {
      for (const character of this.made) character.rest()
      this.stage.update(time, this.clicksAt(time))
      // The farewell is over: whatever the scene did, the leavers are no longer drawn.
      if (!farewellRunning(this.change, time)) for (const leaver of this.leavers) leaver.root.visible = false
      this.farewells = poseFarewells(this.farewells, time, this.clicksAt(time))
    }
    if (this.accentRoot.parent === this.live) for (const accent of this.accents) accent.update(time)
    this.live.updateMatrixWorld()
    // Outfit items after the scene's pose, on current matrices; `dress` leaves theirs current (007 R9).
    // A frozen picture (reduced motion, still mode) shows them in their neutral pose (FR-010).
    if (this.stage) {
      const ctx = { time, bounds: this.bounds, water: this.water !== null, still }
      for (const character of this.made) dress(character, ctx)
    }
    this.syncInstances()
  }

  paintStill(draw: (root: THREE.Group, camera: THREE.OrthographicCamera) => void) {
    if (this.accentRoot.parent === this.still) for (const accent of this.accents) accent.update(STILL_TIME)
    this.still.updateMatrixWorld()
    draw(this.still, this.camera)
    // The merged backdrop is only ever drawn into the still: its GPU buffers go once it is painted
    // (three uploads them again from the kept arrays if the still is ever repainted).
    for (const geometry of this.merged) geometry.dispose()
    this.stillDirty = false
  }

  async compile(compiler: StageCompiler, lights: THREE.Scene) {
    const previous = compiler.getRenderTarget()
    // The still renders into a target (linear output): its programs differ from the canvas ones.
    const target = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, depthBuffer: true })
    this.still.updateMatrixWorld()
    this.live.updateMatrixWorld()
    this.syncInstances()
    compiler.setRenderTarget(target)
    const jobs = compileDrawn(compiler, this.still, this.camera, lights)
    compiler.setRenderTarget(null)
    jobs.push(...compileDrawn(compiler, this.live, this.camera, lights), compiler.compileAsync(blitScene(), blitCamera))
    compiler.setRenderTarget(previous)
    let timer = 0
    const cap = new Promise<void>((resolve) => {
      timer = window.setTimeout(resolve, COMPILE_CAP_MS)
    })
    await Promise.race([Promise.all(jobs), cap])
    window.clearTimeout(timer)
    target.dispose()
  }

  dispose() {
    this.disposeCast()
    this.disposeDecor()
    this.background.dispose()
    this.water?.dispose()
    this.air?.dispose()
    this.still.clear()
    this.live.clear()
  }

  /** Seeded stream for `label`, over the scene key and the stage seed (same picture on every build). */
  private rng(label: string) {
    return mulberry32(fnv1a(`${this.scenario.key}:${this.seed}:${label}`))
  }

  /** Clicks a scene sees at `time`: already happened, at most CLICK_KEEP_S old, oldest first. */
  private clicksAt(time: number): Click[] {
    return this.clicks.filter((c) => c.time <= time && time - c.time <= CLICK_KEEP_S)
  }

  private decorContext(bounds: Bounds): DecorContext {
    return {
      key: this.scenario.key,
      seed: this.seed,
      bounds,
      ambiance: this.ambiance,
      castHere: this.castHere,
      rng: (label) => this.rng(label),
      toon,
      flat,
      G,
      mesh,
      stretch,
      stillTime: STILL_TIME,
    }
  }

  /** Decor and cast from scratch (first layout, new size, new ambiance). */
  private rebuild() {
    this.disposeCast()
    this.disposeDecor()
    this.stillDirty = true
    const bounds = this.bounds
    if (!bounds) return
    const decor = this.decorContext(bounds)
    if (this.scenario.backdrop) {
      const cleanup = this.scenario.backdrop({ ...decor, root: this.backdropRoot })
      this.backdropCleanup = typeof cleanup === 'function' ? cleanup : null
      this.merged = mergeStatic(this.backdropRoot)
    }
    this.accents = this.scenario.accents?.(decor) ?? []
    if (this.accents.length > MAX_ACCENTS) throw new Error(`${this.accents.length} accents: at most ${MAX_ACCENTS}`)
    for (const accent of this.accents) this.accentRoot.add(accent.object)
    this.buildCast()
    this.placeAccents()
  }

  /** The cast on the current decor: built on the cast segment with people, or for the last leaver's farewell. */
  private buildCast() {
    this.disposeCast()
    this.castVersion++
    const bounds = this.bounds
    if (!bounds || !this.castHere) return
    const change = this.change
    const earlier = runningChained(change, this.clock)
    if (this.cast.length === 0 && (change?.left.length ?? 0) === 0 && earlier.length === 0) return
    try {
      const target: BuildTarget = { cast: this.cast, change, root: this.castRoot, leavers: this.leavers, leaversOnly: false }
      const stage = this.act(this.castContext(bounds, target))
      this.stage = stage
      if (stage.characters.length !== this.cast.length) {
        throw new Error(`stage.characters has ${stage.characters.length} entries for ${this.cast.length} people`)
      }
      for (const { change: older, after } of earlier) {
        const root = group('farewell')
        this.castRoot.add(root)
        const cast = after.flatMap((id) => this.members.get(id) ?? [])
        const target: BuildTarget = { cast, change: older, root, leavers: [], leaversOnly: true }
        const built = this.act(this.castContext(bounds, target))
        this.farewells.push({ change: older, root, stage: built, leavers: target.leavers })
      }
    } catch (error) {
      this.disposeCast()
      throw error
    }
    this.live.updateMatrixWorld()
    this.syncInstances()
  }

  /** The scene's own acts during the festival; the shared arrival or sleep pile before and after it (FR-024). */
  private act(ctx: ScenarioContext): Stage {
    return this.ambiance === 'during' ? this.scenario.build(ctx) : ambianceStage(ctx, this.scenario.ambianceSpots(ctx.bounds))
  }

  /** What `build` gets for `target`. */
  private castContext(bounds: Bounds, target: BuildTarget): ScenarioContext {
    const { cast, change, root } = target
    return {
      ...this.decorContext(bounds),
      cast,
      leavers: change ? change.left.flatMap((id) => this.members.get(id) ?? []) : [],
      change,
      restyle: this.restyle,
      root,
      makeCharacter: (person, options = {}) => this.makeCharacter(person, options, target),
    }
  }

  private makeCharacter(person: CastMember, options: CharacterOptions, target: BuildTarget): Character {
    const leaver = options.leaver === true
    const index = leaver
      ? (target.change?.previous.indexOf(person.personId) ?? -1)
      : target.cast.findIndex((m) => m.personId === person.personId)
    const character = createCharacter(person, index, options, this.ambiance === 'after')
    if (leaver) target.leavers.push(character)
    // A farewell copy's cast is posed by its scene but never drawn: kept out of the graph and batch.
    if (target.leaversOnly && !leaver) return character
    this.made.push(character)
    target.root.add(character.root)
    return character
  }

  /** Drops the members no longer in the cast nor in a change that can still be built. */
  private forgetMembers() {
    const kept = new Set(this.cast.map((m) => m.personId))
    for (let c = this.change; c; c = c.chained) for (const id of c.previous) kept.add(id)
    for (const id of this.members.keys()) if (!kept.has(id)) this.members.delete(id)
  }

  /** Accents move with the cast and freeze into the still picture without it; a move repaints the still. */
  private placeAccents() {
    if (this.accents.length === 0) return
    const target = this.stage ? this.live : this.still
    const from = this.accentRoot.parent
    if (from !== target) {
      if (from === this.still || target === this.still) this.stillDirty = true
      target.add(this.accentRoot)
    } else if (target === this.live) {
      // Drawn last, after the cast's instances (same order on every rebuild).
      this.live.add(this.accentRoot)
    }
  }

  /** Collects the cast's parts into its batch (or instances) again when the cast graph gained or lost meshes. */
  private syncInstances() {
    if (!this.stage) return
    const count = meshCount(this.castRoot)
    if (count !== this.drawnMeshes) {
      this.dropInstances()
      restoreSources(this.castRoot, false)
      this.drawer = createCastDraw(this.castRoot, this.multiDraw)
      this.live.add(this.drawer.group)
      if (this.accentRoot.parent === this.live) this.live.add(this.accentRoot)
      this.drawnMeshes = count
    }
    this.drawer?.sync(this.camera)
  }

  private dropInstances() {
    if (!this.drawer) return
    this.drawer.dispose()
    this.live.remove(this.drawer.group)
    this.drawer = null
  }

  private disposeCast() {
    this.stage?.dispose?.()
    this.stage = null
    for (const farewell of this.farewells) disposeFarewell(farewell)
    this.farewells = []
    this.dropInstances()
    this.castRoot.clear()
    this.made = []
    this.leavers = []
    this.drawnMeshes = -1
  }

  private disposeDecor() {
    for (const accent of this.accents) accent.dispose?.()
    this.accents = []
    this.accentRoot.removeFromParent()
    this.accentRoot.clear()
    this.backdropCleanup?.()
    this.backdropCleanup = null
    for (const geometry of this.merged) geometry.dispose()
    this.merged = []
    this.backdropRoot.clear()
  }
}

export function createLivingStage(input: LivingStageInput): LivingStage {
  return new Living(input)
}
