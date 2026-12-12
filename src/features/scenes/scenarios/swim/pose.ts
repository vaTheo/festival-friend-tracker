// La baignade, a character's whole state at one instant as plain data (spike scenarios/swim/pose.ts):
// place, height, facing, act, and the splash and spray it causes. Acts, changes and click reactions
// only produce Poses; body.ts poses the chibi from one, effects.ts draws the water from them.
import { angleTo, clamp, easeInOut, lerp, lerpAngle, smoothstep, type Spot } from '@/domain/motion'
import { STRIDE } from '@/features/scenes/engine/kit'
import { CHEST, DECK, deckAt, LADDER, type Layout } from './layout'

export type Act =
  | 'stand' | 'walk' | 'tiptoe' | 'run' | 'toe' | 'tuck' | 'spin' | 'starjump' | 'superman' | 'pencil'
  | 'tread' | 'wade' | 'swim' | 'float' | 'spit' | 'throw' | 'flinch' | 'carry' | 'ride' | 'climb' | 'push'
  | 'laugh' | 'judge' | 'cheer' | 'legup' | 'windmill' | 'fall' | 'slip' | 'fallback' | 'flop' | 'shake'
  | 'wave' | 'dive' | 'hidden' | 'fan' | 'shower' | 'byewalk' | 'byewade'

export interface Splash {
  t0: number
  x: number
  z: number
  size: number
}

export interface Spray {
  kind: 'fountain' | 'arc' | 'shake' | 'rain'
  x: number
  y: number
  z: number
  /** fountain: side (+1 / -1) in x2; arc: target point and progress u; rain: from y down to y2 (head top), x2 = lean. */
  x2: number
  y2: number
  z2: number
  u: number
}

export interface Pose {
  x: number
  z: number
  /** Root height (chest-deep swimmer: CHEST). */
  y: number
  yaw: number
  act: Act
  /** Act progress 0..1, or the walk phase for walk-like acts. */
  u: number
  /** In the water: legs hidden, no shadow. */
  wet: boolean
  /** In the air (jumping, falling): no shadow. */
  air: boolean
  /** 0..1 lying on the back (pivot at the feet). */
  lie: number
  splash: Splash | null
  spray: Spray | null
  ring: { x: number; z: number; r: number } | null
}

/** Chest-deep below this root height: legs hidden, no shadow. */
const WET_Y = -0.25

export function P(x: number, z: number, y: number, yaw: number, act: Act, u = 0, extra: Partial<Pose> = {}): Pose {
  return { x, z, y, yaw, act, u, wet: y < WET_Y, air: false, lie: 0, splash: null, spray: null, ring: null, ...extra }
}

/** At u of the straight way a -> b (height ya -> yb), doing `act` (walk phase from the distance). */
export function move(a: Spot, b: Spot, u: number, ya: number, yb: number, act: Act, cam = 0.25): Pose {
  const k = clamp(u)
  const d = Math.hypot(b.x - a.x, b.z - a.z)
  const yaw = d > 1e-3 ? angleTo(a.x, a.z, b.x, b.z) * (1 - cam) : 0
  return P(lerp(a.x, b.x, k), lerp(a.z, b.z, k), lerp(ya, yb, k), yaw, act, k * d * STRIDE)
}

/** Flight from a (height y0) to b (height y1), `h` above the chord at its middle. */
export function flight(a: Spot, b: Spot, u: number, y0: number, y1: number, h: number, act: Act, yaw: number): Pose {
  const k = clamp(u)
  const p = P(lerp(a.x, b.x, k), lerp(a.z, b.z, k), lerp(y0, y1, k) + 4 * h * k * (1 - k), yaw, act, k)
  p.air = true
  p.wet = false
  return p
}

/** Blend of two poses' places (the act of `b`). */
export function mix(a: Pose, b: Pose, w: number): Pose {
  const y = lerp(a.y, b.y, w)
  return { ...b, x: lerp(a.x, b.x, w), z: lerp(a.z, b.z, w), y, yaw: lerpAngle(a.yaw, b.yaw, w), lie: lerp(a.lie, b.lie, w), wet: y < WET_Y && !b.air }
}

/** World point of the mouth (for fountains). */
export function mouth(p: Pose): { x: number; y: number; z: number } {
  // Upright: mouth ~0.95 above the root; lying: the head is ~1.05 behind the feet along -forward.
  const fx = Math.sin(p.yaw)
  const fz = Math.cos(p.yaw)
  const up = 1 - p.lie
  return { x: p.x - fx * 1.0 * p.lie + fx * 0.1 * up, y: p.y + 0.92 * up + 0.22 * p.lie, z: p.z - fz * 1.0 * p.lie + fz * 0.1 * up }
}

/** Walk-like act between two poses (changes, settling): wade in the water, walk on land. */
export function travelAct(y: number): Act {
  return y < WET_Y ? 'wade' : 'walk'
}

/** Chest-deep bobbing, out of step per person. */
export const bob = (t: number, i: number) => CHEST + 0.035 * Math.sin(t * 2.6 + i * 1.7)
export const add = (a: Spot, dx: number, dz: number): Spot => ({ x: a.x + dx, z: a.z + dz })

/** Fountain spat from the mouth, drops going to `side`. */
export function fountain(p: Pose, side: number): Pose {
  const m = mouth(p)
  p.spray = { kind: 'fountain', x: m.x, y: m.y, z: m.z, x2: side, y2: 0, z2: 0, u: 0 }
  return p
}

export function splashed(p: Pose, t0: number, at: Spot, size: number): Pose {
  p.splash = { t0, x: at.x, z: at.z, size }
  return p
}

/** Facing along the jetty (towards the lake) and back towards the bank. */
export const fwd = (L: Layout) => Math.atan2(L.dir.x, L.dir.z) * 0.75
export const back = (L: Layout) => lerpAngle(0, Math.atan2(-L.dir.x, -L.dir.z), 0.75)
/** Facing the bank across the jetty (the ladder's side). */
export const toBank = (L: Layout) => Math.atan2(-L.normal.x, -L.normal.z)

/** Climb the ladder: from the water at its foot up to the deck (back to the camera). */
export function climb(L: Layout, u: number, fromYaw: number): Pose {
  const p = move(L.ladderWater, L.ladderDeck, easeInOut(u), CHEST, DECK, 'climb')
  p.y = lerp(CHEST, DECK, smoothstep(0.1, 0.9, u))
  p.wet = p.y < WET_Y
  p.yaw = lerpAngle(fromYaw, toBank(L), smoothstep(0, 0.3, u))
  return p
}

/** Walk along the deck from the ladder to `to` (0..1 along the jetty), turning from the bank to the lake. */
export function deckWalk(L: Layout, to: number, u: number, act: Act, turnEnd = 0.3): Pose {
  const p = move(deckAt(L, LADDER), deckAt(L, to), u, DECK, DECK, act)
  p.yaw = lerpAngle(toBank(L), fwd(L), smoothstep(0, turnEnd, u))
  return p
}
