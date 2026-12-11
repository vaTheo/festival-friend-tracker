// Le camp, one character's state as pure data (spike scenarios/camp.ts): its ground place, facing,
// what it is doing (for clicks), its pose layers, what it holds and the comic marks over its head.
// Acts and reactions only build these; pose.ts applies them to a character.
import { clamp, mixSpot, yawTo, type Spot } from '@/domain/motion'
import { STRIDE } from '@/features/scenes/engine/kit'
import type { Side } from '@/features/scenes/engine/scenario'

export type Mode = 'stand' | 'walk' | 'sit' | 'lie' | 'sleep'
export type MarkKind = 'z' | '!' | '?' | 'heart'
/** Hand props and the headtorch, hidden unless a state shows them. */
export type Held = 'cup' | 'cupR' | 'pot' | 'stickL' | 'stickR' | 'torch'

export interface MarkReq {
  kind: MarkKind
  /** Extra height over the head, and x offset (world units). */
  lift: number
  dx: number
}

/** One pose layer; `t` in the ones that loop is the frame time, given when the state is applied. */
export type Pose =
  | { k: 'walk'; phase: number; run: boolean }
  | { k: 'sweep' }
  | { k: 'look'; at: Spot }
  | { k: 'greet'; at: Spot; i: number }
  | { k: 'peek'; lean: number; out?: number }
  | { k: 'hop'; u: number; h: number; up?: number }
  | { k: 'puzzled'; head: number }
  | { k: 'pet'; amount: number; stroke: number }
  | { k: 'lie'; amount: number; lift: number }
  | { k: 'sleep' }
  | { k: 'stretch'; s: number }
  | { k: 'sitBounce'; look: Spot }
  | { k: 'pour'; amount: number }
  | { k: 'jerk'; u: number }
  | { k: 'bounce'; speed: number; amount: number; offset?: number }
  /** `hop` < 0: no hop yet. */
  | { k: 'clink'; side: Side; hop: number }
  | { k: 'hug'; sway: number }
  | { k: 'wriggle' }
  | { k: 'kick'; amount: number }
  | { k: 'laughLying' }
  | { k: 'sitCup'; look: Spot }
  | { k: 'sitWave' }
  | { k: 'sitHold' }
  | { k: 'burnt'; u: number }
  | { k: 'shake' }
  | { k: 'eye'; look: Spot }
  | { k: 'plop'; u: number }
  | { k: 'bounceSit' }
  | { k: 'flung'; u: number }
  | { k: 'dazed' }
  | { k: 'getUp'; u: number; h: number }
  | { k: 'drum'; lift: number; rise: number; slam: boolean }
  | { k: 'drumWatch'; lift: number; lean: number; look: Spot }
  | { k: 'drumIdle'; look: Spot }
  | { k: 'drumAll'; lift: number; roll: number }
  | { k: 'poke'; side: Side; amount: number }
  | { k: 'jumpBack'; u: number }
  | { k: 'stunned' }
  | { k: 'watchPoke'; look: Spot; bounce: boolean }
  | { k: 'whoa'; up: number }
  | { k: 'laughClap' }
  | { k: 'sip'; i: number }
  | { k: 'cheers'; lift: number }
  | { k: 'sitRelax' }
  | { k: 'peekOut'; reach: number }
  | { k: 'waveBack' }
  | { k: 'hugged'; up: number; squash: number }
  | { k: 'topple'; u: number; dir: number }
  | { k: 'laughSit'; i: number }
  | { k: 'chat'; i: number }
  | { k: 'wonder'; i: number }
  | { k: 'scan'; i: number }
  | { k: 'point'; side: Side; u: number }
  | { k: 'armsUp'; amount: number }
  | { k: 'startle'; u: number }
  | { k: 'fallOut'; v: number }
  | { k: 'dazedGround'; early: boolean }
  | { k: 'call' }
  | { k: 'lookRound'; head: number }
  | { k: 'shrug'; v: number }
  | { k: 'selfHug' }

export interface St extends Spot {
  yaw: number
  mode: Mode
  poses: readonly Pose[]
  held?: readonly Held[]
  marks?: readonly MarkReq[]
  /** Pot tilt (rad) while pouring. */
  potTilt?: number
  /** The chai stream runs from the pourer ('from', right hand) to the cup ('to', left hand). */
  pour?: 'from' | 'to'
  /** Seconds since the fire was poked (sparks fly while under 1.4). */
  sparks?: number
}

export const at = (s: Spot, yaw: number, mode: Mode, ...poses: Pose[]): St => ({ x: s.x, z: s.z, yaw, mode, poses })

/** Same state with more pose layers on top. */
export const plus = (st: St, ...poses: Pose[]): St => ({ ...st, poses: [...st.poses, ...poses] })

/** Same state holding `held` too. */
export const holding = (st: St, ...held: Held[]): St => ({ ...st, held: [...(st.held ?? []), ...held] })

/** Same state with a comic mark over the head. */
export const say = (st: St, kind: MarkKind, lift = 0, dx = 0.12): St => ({ ...st, marks: [...(st.marks ?? []), { kind, lift, dx }] })

/** Walking from `from` to `to` at progress u (a run swings harder and leans). */
export function walking(from: Spot, to: Spot, u: number, run = false): St {
  const k = clamp(u)
  const d = Math.hypot(to.x - from.x, to.z - from.z)
  const p = mixSpot(from, to, k)
  const yaw = yawTo(from, to, 0.25)
  if (d < 1e-3 || k <= 0 || k >= 1) return at(p, d < 1e-3 ? 0 : yaw, 'stand')
  return at(p, yaw, 'walk', { k: 'walk', phase: k * d * STRIDE * (run ? 0.75 : 1), run })
}

/** Two-leg walk through a waypoint (round the fire). */
export const walkVia = (a: Spot, via: Spot, b: Spot, u: number): St => (u < 0.5 ? walking(a, via, u * 2) : walking(via, b, (u - 0.5) * 2))

/** Feet of someone lying in the hammock, on the ground in front of it (where it gets out). */
export const outOfHammock = (s: Spot): Spot => ({ x: s.x, z: s.z + 0.45 })

export const lying = (st: St) => st.mode === 'lie' || st.mode === 'sleep'
