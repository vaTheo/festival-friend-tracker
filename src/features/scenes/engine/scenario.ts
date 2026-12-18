// Scenario API (006, research R3, from the spike's shared/types.ts): the contract between a living
// stage and one scene. Every pose is a pure function of (time, stage seed, cast, cast change, clicks,
// ambiance, bounds); the stage resets each character with rest() before every update, so nothing
// carries over between frames (FR-014). People are known by person id (colours repeat, R4); the
// farewell of the last leaver and clicks kept across cast changes are the stage's own behaviour.
import type * as THREE from 'three'
import type { Ambiance } from '@/domain/ambiance'
import type { SceneSky } from '@/domain/golden-hour'
import type { ResolvedOutfit } from '@/domain/outfit'
import { clamp, type Spot, type TimedClick } from '@/domain/motion'
import type { CastMember, PeopleChange } from '@/domain/scene-people'
import type { SceneKey } from '@/domain/scene-pick'
import type { Rng } from '@/domain/seed'
import type { WidthClass } from '@/domain/stage-layout'
import type { BackgroundKind } from './background'
import type { G, mesh, stretch, toon } from './materials'
import type { WornItem } from './outfits'
import type { flat } from './prop-materials'

/** What a stage draws: a festival scene, or the picker preview's `portrait` (never in the festival form, 007 R22). */
export type StageScene = SceneKey | 'portrait'

/** Scene time (s) at which the still picture and frozen accents are posed. */
export const STILL_TIME = 2
/** Most moving accents one scene may have (each 1 draw, 2 at most). */
export const MAX_ACCENTS = 3

/** A click on a person (`id`) at scene time `time`; kept for 9 s at most, latest wins (data-model). */
export type Click = TimedClick

/** Hand of a character: L is the character's own left (screen right when it faces the camera). */
export type Side = 'L' | 'R'

/** The arm on the camera side for a body turned by `yaw` (facing right, its own left arm is in front). */
export const camSide = (yaw: number): Side => (yaw > 0 ? 'L' : 'R')
/** The other hand. */
export const otherSide = (side: Side): Side => (side === 'L' ? 'R' : 'L')

/** A scene moment an outfit item can join (007 research R16): drum circle, solo, conga lead, chat. */
export type ItemMoment = 'music' | 'solo' | 'lead' | 'quiet'

/** Where a hand item is this frame: one hand, both hands, or set aside on the body. */
export type HandPlace = Side | 'both' | 'socket'

/** What the scene said about the outfit this frame; `rest()` clears it (poses stay pure in time). */
export interface DressState {
  /** Hands used by the scene (busyHands, clap, reach); grip props are read by `dress` itself. */
  L: boolean
  R: boolean
  /** Both hands busy, character still: the totem stands planted beside it. */
  plant: boolean
  /** The moment the item plays, and the hand place it was posed for. */
  moment: ItemMoment | null
  momentHand: HandPlace | null
}

/**
 * World-unit layout of a stage. x: left (-) to right (+) on screen. y: up, ground at 0. z: depth,
 * + towards the camera. The camera looks down -z, tilted 0.25 rad.
 */
export interface Bounds {
  /** Full visible width in world units. */
  width: number
  /** Usable x range for character feet (side margins removed). */
  left: number
  right: number
  /** z of the front row (nearest the camera) and of the back row. */
  front: number
  back: number
  /** z of the horizon line: background props may stand between `back` and here. */
  horizon: number
  /** CSS px per world unit (horizontal). */
  pxPerUnit: number
  /** Scale of every character root, and standing character height in world units. */
  characterScale: number
  characterHeight: number
  /** Stage size in CSS px; `freeHeightPx` is the part under the festival bars, `barsPx` the rest on top. */
  widthPx: number
  heightPx: number
  freeHeightPx: number
  barsPx: number
  /** Width class of the stage (R12): scenes pick their layout from it. */
  widthClass: WidthClass
  /** Ground z of the visible window's bottom edge. */
  near: number
  /** CSS px per world unit of z on screen at the ground (depth is squashed about 4×). */
  depthPx: number
  /** World height above the ground at depth z whose top still shows under the bars. */
  ceiling(z: number): number
  /** CSS px (from the stage's top-left) where world point (x, y, z) lands. */
  project(x: number, y: number, z: number): { x: number; y: number }
}

/**
 * One person's chibi. `root` is in world units (scaled by `characterScale`, Euler order YXZ): set its
 * x, z and rotation.y every frame. Parts are in the chibi's local units (about 0.9 tall). At
 * rotation.y = 0 it faces the camera. Every pose helper is absolute and chains.
 */
export interface Character {
  /** Person id: the identity of a character (picking, clicks, looks). */
  readonly id: string
  /** Index in the cast (a leaver: its index in `change.previous`). */
  readonly index: number
  readonly root: THREE.Group
  readonly body: THREE.Group
  readonly head: THREE.Group
  readonly armL: THREE.Group
  readonly armR: THREE.Group
  readonly legL: THREE.Group
  readonly legR: THREE.Group
  readonly shadow: THREE.Mesh
  /** The worn outfit item (key, place, copies), or null: "Rien" or no outfit (007). Read-only for scenes. */
  readonly wear: WornItem | null
  /** This frame's busy hands and item moment, read by the engine's `dress` pass. */
  readonly dressing: Readonly<DressState>

  /** Neutral standing pose; resets root y, pitch, roll, visibility, shadow and parts (not x, z, yaw). */
  rest(): this
  /** Asleep this frame: closed eyes, no catchlight (rest() opens them again). */
  eyesClosed(): this
  /** Feet at world (x, z). */
  place(x: number, z: number): this
  /** root.rotation.y = angle (0 faces the camera, +π/2 faces screen right). */
  face(angle: number): this
  /** Turns towards world (x, z); `towardCamera` 0..1 blends towards the camera (0.35: a 3/4 view). */
  faceTowards(x: number, z: number, towardCamera?: number): this
  faceCharacter(other: Character, towardCamera?: number): this
  /** Head only, towards world (x, z), clamped to ±1.1 rad from the body. */
  lookAt(x: number, z: number): this
  /** Walk cycle at `phase` (2π = one stride pair); `amount` 0..1 scales the swing. */
  walk(phase: number, amount?: number): this
  bounce(time: number, speed?: number, amount?: number): this
  stomp(time: number, speed?: number): this
  /** Raise one or both arms (0 down .. 1 straight up). */
  armsUp(amount?: number, side?: Side | 'both'): this
  wave(time: number, side?: Side): this
  clap(time: number, speed?: number): this
  /** Arm straight out in front (amount 0..1 of 90°). */
  reach(side: Side, amount?: number): this
  /** Arms out sideways like a T (0..1). */
  armsOut(amount?: number): this
  sit(): this
  /** On the back, face to the sky. */
  lieDown(): this
  /** Jump progress u in [0, 1] (on the ground at 0 and 1), peak `height` world units. */
  hop(u: number, height?: number): this
  /** Body lean: + forward, - backward (radians). */
  lean(angle: number): this
  /** Head tilt sideways (radians). */
  tilt(angle: number): this
  /** Squash (> 0) or stretch (< 0) the body. */
  squash(amount: number): this
  /** Attaches `object` (chibi local units) to a hand: origin at the palm, +y towards the shoulder. */
  hold<T extends THREE.Object3D>(object: T, side?: Side): T
  handWorld(side: Side, out: THREE.Vector3): THREE.Vector3
  headWorld(out: THREE.Vector3): THREE.Vector3
  /**
   * This frame the scene uses `side` (default both) without a prop in that grip: a hand item moves to
   * the free hand or its socket (FR-011). `plant`: a still, seated act; the totem stands beside it.
   */
  busyHands(side?: Side | 'both', options?: { plant?: boolean }): this
  /**
   * The worn item joins `kind` this frame (true: the engine posed the arms, the scene skips its own
   * arm pose); false when the item has no such move or its hands are taken.
   */
  itemMoment(kind: ItemMoment, time: number): boolean
}

export interface CharacterOptions {
  /** Overrides the outfit read from the cast member's look key (harnesses, item sweeps). */
  outfit?: ResolvedOutfit
  /** A person who just left: drawn and posed, never picked, kept out of `Stage.characters`. */
  leaver?: boolean
}

/** What the still picture and the accents get: the same whoever comes, 0 people included. */
export interface DecorContext {
  key: StageScene
  /** Stage seed (the festival id): two festivals with the same scene differ, a reload does not. */
  seed: string
  bounds: Bounds
  ambiance: Ambiance
  /** True on the one stage of the festival that carries the cast (R12); false: decor only. */
  castHere: boolean
  /** Seeded stream for `label`, over the scene key and the stage seed. */
  rng(label: string): Rng
  toon: typeof toon
  flat: typeof flat
  /** Shared unit geometries: never dispose them. */
  G: typeof G
  mesh: typeof mesh
  stretch: typeof stretch
  stillTime: number
}

/** `backdrop(ctx)` fills `ctx.root` with static objects, painted once into the still picture. */
export interface BackdropContext extends DecorContext {
  root: THREE.Group
}

/** A small moving part drawn every frame over the still picture; posed at the still time when frozen. */
export interface Accent {
  object: THREE.Object3D
  /** Pose for scene time `time` (s): pure, no state between calls. */
  update(time: number): void
  /** Frees what this accent created (shared engine geometries and materials stay). */
  dispose?(): void
}

/** A cast set at scene time `at` over `before` (a new look shows as the same person with another look key). */
export interface Restyle {
  at: number
  before: readonly CastMember[]
}

export interface ScenarioContext extends DecorContext {
  /** People coming, in attendance order; exactly one character each. Empty only during a farewell. */
  cast: readonly CastMember[]
  /**
   * People of the running change who left, in `change.previous` order: build a leaver for each. The
   * leavers of a chained change still walking off are not here: the stage builds that change again
   * on its own root and shows only them (T110).
   */
  leavers: readonly CastMember[]
  /** The cast change still running at this build, or null (first build, size change, settled). */
  change: PeopleChange | null
  /** The latest new cast (looks included) and the cast before it; absent on a first build or after an instant change. */
  restyle?: Restyle
  /** Group for everything the scene draws (characters and props); world units. */
  root: THREE.Group
  /** A chibi for `person`, added to `root`. Make every character in `build`, never in `update`. */
  makeCharacter(person: CastMember, options?: CharacterOptions): Character
}

export interface Stage {
  /** One per cast member, in cast order (picking reads it). */
  readonly characters: readonly Character[]
  /** Poses everything for scene time `time`; `clicks` = clicks at or before `time`, oldest first. */
  update(time: number, clicks: readonly Click[]): void
  /** Frees what the scene created itself (shared engine resources stay). */
  dispose?(): void
}

/** Where the shared before/after acts (engine/ambiances.ts) stand in a scene's decor, world units. */
export interface AmbianceSpots {
  /** Clear ground for the small tents and the sleep pile: feet x from x0 to x1, z from back to front. */
  ground: { x0: number; x1: number; back: number; front: number }
  /** Middle of the sleep pile, on that ground. */
  pile: Spot
  /** A narrower ground for the sleep pile alone (the lagoon: short of its waterfall's cliff, 013); tents keep `ground`. */
  pileGround?: { x0: number; x1: number; back: number; front: number }
}

/** A scene's spot list kept on the stage: the ground inside the feet range, the pile on that ground. */
export function onStage(b: Bounds, ground: AmbianceSpots['ground'], pile: Spot): AmbianceSpots {
  const x0 = clamp(ground.x0, b.left, b.right)
  const x1 = clamp(ground.x1, b.left, b.right)
  const kept = x1 > x0 ? { x0, x1 } : { x0: b.left, x1: b.right }
  const back = clamp(ground.back, b.back, b.front)
  const front = clamp(ground.front, back, b.front)
  return { ground: { ...kept, back, front }, pile: { x: clamp(pile.x, kept.x0, kept.x1), z: clamp(pile.z, back, front) } }
}

export interface Scenario {
  key: StageScene
  /** The world drawn this many times larger around a standing character's middle (default 1). */
  zoom?: number
  /** The zoom for this cast when its items need more room than `zoom` leaves (015: the star beanie's points). */
  zoomFor?(cast: readonly CastMember[]): number
  /** Engine background frozen in the still picture: `kind` frames the camera, `sky` is the scene's own (014); `water` adds the lagoon. */
  background: { kind: BackgroundKind; water?: boolean; sky: SceneSky }
  /** The scene's own still background, painted once with depth; may return a cleanup. */
  backdrop?(ctx: BackdropContext): void | (() => void)
  /** At most MAX_ACCENTS moving accents, built for every cast size, 0 included. */
  accents?(ctx: DecorContext): readonly Accent[]
  /** Called on the cast stage with at least one person, or with none during the last leaver's farewell. */
  build(ctx: ScenarioContext): Stage
  /** The scene's spot list for the shared before/after acts (FR-024): built instead of `build` then. */
  ambianceSpots(bounds: Bounds): AmbianceSpots
}
