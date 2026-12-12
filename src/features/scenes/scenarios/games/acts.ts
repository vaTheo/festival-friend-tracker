// La récré, the frame of a game (spike scenarios/games.ts): one Act per person (place, yaw, height,
// pose), comic marks and the props in play (frisbee, bubbles, ribbon, limbo pole, rock-paper-scissors
// signs), plus the moves every game shares: running from spot to spot, idling, flopping on the back,
// the frozen statues of soleil, and chat perché on a mushroom. Pure in time.
import { angleTo, clamp, easeInOut, lerp, seg, yawTo, type Spot } from '@/domain/motion'
import { S } from '@/features/scenes/engine/scenery'
import { camSide, type Character, type Side } from '@/features/scenes/engine/scenario'
import { shroomFoot, type Layout } from './layout'

export type Pose = (c: Character) => void

export interface Act {
  x: number
  z: number
  yaw: number
  pose?: Pose
  moving?: boolean
  /** Feet height above the ground (standing on a mushroom). */
  y?: number
}

/** Where a prop end is: a character's hand, a world point, or a blend of two ends. */
export type End = { i: number; side: Side } | { p: readonly [number, number, number] } | { from: End; to: End; u: number }
export type MarkKind = '!' | '?' | 'heart'

export interface Frame {
  acts: Act[]
  marks: { kind: MarkKind; i: number }[]
  frisbee?: { a: End; b: End; u: number; h: number; spin: boolean }
  bubbles?: { x: number; y: number; z: number; s: number }[]
  ribbon?: { i: number; r: number }
  pole?: { a: End; b: End }
  /** Rock (0), paper (1) or scissors (2) over a head. */
  rps?: { i: number; kind: number }[]
}

export interface Plan {
  frame(time: number): Frame
}

export const EMPTY: Frame = { acts: [], marks: [] }

/**
 * Acts whose hands the scene declares busy (007 FR-011, R12): the engine sees only grip props (the
 * wand), claps and reaches by itself; these props are posed at the hands from outside. SCENE.md lists
 * the same names (its unit test compares them).
 */
export const BUSY_HAND_ACTS = ['frisbee', 'limbo pole', 'ribbon', 'soleil caller'] as const

type Hand = { i: number; side: Side }

/** Every hand an end is tied to: a frisbee or pole end at a hand, flying from it or coming back to it. */
function handsOf(e: End, out: Hand[]) {
  if ('i' in e) out.push(e)
  else if ('from' in e) {
    handsOf(e.from, out)
    handsOf(e.to, out)
  }
}

/** Hands holding the frame's frisbee, limbo pole or ribbon: an outfit hand item stays out of them. */
export function heldHands(f: Frame): Hand[] {
  const out: Hand[] = []
  // The thrower follows through and the catcher waits for the whole flight: both hands stay busy.
  if (f.frisbee) {
    handsOf(f.frisbee.a, out)
    handsOf(f.frisbee.b, out)
  }
  if (f.pole) {
    handsOf(f.pole.a, out)
    handsOf(f.pole.b, out)
  }
  if (f.ribbon) out.push({ i: f.ribbon.i, side: 'R' })
  return out
}

/** On the way from a to b at u; moving acts face the way and run (or walk). */
export function travel(a: Spot, b: Spot, u: number, time: number, fast = true): Act {
  const k = clamp(u)
  const x = lerp(a.x, b.x, k)
  const z = lerp(a.z, b.z, k)
  const d = Math.hypot(b.x - a.x, b.z - a.z)
  if (k <= 0 || k >= 1 || d < 0.05) return { x, z, yaw: 0 }
  const yaw = angleTo(a.x, a.z, b.x, b.z) * 0.78
  return { x, z, yaw, moving: true, pose: (c) => c.walk(time * (fast ? 16 : 9), 1).lean(fast ? 0.22 : 0.05) }
}

/** Position along keyframes [(t, x)] (linear), and its speed there. */
export function along(keys: readonly (readonly [number, number])[], s: number): { x: number; v: number } {
  if (s <= keys[0][0]) return { x: keys[0][1], v: 0 }
  for (let k = 1; k < keys.length; k++) {
    const [t1, x1] = keys[k]
    const [t0, x0] = keys[k - 1]
    if (s < t1) return { x: lerp(x0, x1, (s - t0) / (t1 - t0)), v: (x1 - x0) / (t1 - t0) }
  }
  return { x: keys[keys.length - 1][1], v: 0 }
}

export function idle(time: number, phase: number): Pose {
  return (c) => c.bounce(time + phase, 0.8, 0.5)
}

/** Body falls on its back over u (0 standing .. 1 lying), arms out. */
export function flop(c: Character, u: number) {
  const k = easeInOut(clamp(u))
  c.root.rotation.x = (-Math.PI / 2) * k
  c.root.position.y += 0.13 * S * k
  c.shadow.visible = k < 0.5
  if (k > 0.3) c.armsOut(k)
}

/** Legs kicking in the air (on the back) around `base`, `amount` of the full kick. */
export function kick(c: Character, time: number, speed: number, amount: number, base = -0.6) {
  c.legL.rotation.x = base - amount * Math.sin(time * speed)
  c.legR.rotation.x = base + amount * Math.sin(time * speed)
}

/** Silly frozen pose number `kind` (statues of "1, 2, 3, soleil"). */
export function statue(c: Character, kind: number) {
  switch (kind % 4) {
    case 0:
      c.legL.rotation.x = -1.3
      c.armsOut(1)
      break
    case 1:
      c.armsUp(1)
      c.tilt(0.4)
      c.legR.rotation.z = 0.5
      break
    case 2:
      c.lean(0.55)
      c.reach('L', 1)
      c.reach('R', 1)
      c.legR.rotation.x = 1.0
      break
    default:
      c.armsUp(1, 'L')
      c.armR.rotation.z = 1.6
      c.legL.rotation.x = 0.9
      c.tilt(-0.35)
  }
}

/**
 * Chat perché on mushroom m over local time s: run from `from` to its foot (t0..t1), jump on the
 * cap (t1..t1 + 0.25), taunt `it` from up there, jump down to the foot over t3 - 0.3..t3.
 */
export function perchAct(L: Layout, m: number, from: Spot, s: number, t0: number, t1: number, t3: number, it: Spot, time: number, i: number): Act {
  const foot = shroomFoot(L, m)
  const top = { x: L.shrooms[m], z: L.shroomZ }
  if (s < t1) {
    const a = travel(from, foot, seg(t0, t1, s), time)
    return a.moving ? a : { ...a, yaw: yawTo(a, top, 0.2) }
  }
  if (s < t1 + 0.25) {
    const u = (s - t1) / 0.25
    return { x: top.x, z: lerp(foot.z, top.z, u), yaw: 0, y: L.perch * u, pose: (c) => c.hop(u, 0.12).armsUp(1) }
  }
  if (s < t3 - 0.3) {
    const y = yawTo(top, it, 0.45)
    return { x: top.x, z: top.z, yaw: y, y: L.perch, pose: (c) => taunt(c, time, i, y) }
  }
  if (s < t3) {
    const u = (s - (t3 - 0.3)) / 0.3
    return { x: top.x, z: lerp(top.z, foot.z, u), yaw: 0, y: L.perch * (1 - u), pose: (c) => c.hop(u, 0.22).armsOut(0.8) }
  }
  return { x: foot.x, z: foot.z, yaw: 0, pose: idle(time, i * 0.4) }
}

/** Safe on a mushroom: waves and sways at "it". */
function taunt(c: Character, time: number, i: number, yaw: number) {
  c.wave(time + i * 0.37, camSide(yaw))
  c.bounce(time + i * 0.2, 2, 0.7)
  c.tilt(0.18 * Math.sin(time * 5 + i))
}
