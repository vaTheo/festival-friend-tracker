// Le festival vivant, one character's pose as data (spike scenarios/living-festival.ts): a ground
// spot, a yaw, a lift and a seat, plus an `act` that moves the limbs and asks for props and marks
// through `Fx`. Walking along a path, blending a pose out (getting up for a click or a goodbye) and
// back in live here. Absolute: the stage rests every character before each frame.
import type * as THREE from 'three'
import { clamp, lerp, yawTo, type Spot } from '@/domain/motion'
import { STRIDE } from '@/features/scenes/engine/kit'
import type { MarkKind } from '@/features/scenes/engine/marks'
import type { Character, Side } from '@/features/scenes/engine/scenario'
import { S } from '@/features/scenes/engine/scenery'
import { pathLength } from './layout'

export const HALF = Math.PI / 2
/** Arm rest angle of the chibi (mirror of engine/characters.ts ARM_REST). */
const ARM_REST = 0.15

/** Per-frame effects the acts ask for (reset every update; nothing carries over). */
export interface Fx {
  ball(k: number, at: THREE.Vector3): void
  club(at: THREE.Vector3, spin: number): void
  mark(kind: MarkKind, x: number, y: number, z: number): void
  markOver(c: Character, kind: MarkKind, lift?: number): void
  flash(): void
  cup(c: Character): void
  drum(c: Character): void
  pack: { worn: boolean; ground: Spot | null }
  v: THREE.Vector3
  w: THREE.Vector3
  /** Same, but drawing nothing: to replay a pose's limbs without its marks and props. */
  mute: Fx | null
}

/** One character's pure state at a time: ground spot, yaw, root lift, seat 0..1, and its limbs. */
export interface Pose {
  x: number
  z: number
  yaw: number
  y: number
  seat: number
  act?: (c: Character, fx: Fx) => void
}

/** One act of the director: person `i`'s pose `tau` s into it (0..ACT). */
export interface Act {
  name: string
  at(i: number, tau: number): Pose
}

export const stand = (x: number, z: number, yaw: number, act?: Pose['act']): Pose => ({ x, z, yaw, y: 0, seat: 0, act })

/** Yaw from (ax, az) towards (bx, bz), eased `toCamera` towards the camera. Kept over `yawTo`: the
 * fourteen call sites hold scalar coordinates (act formulas), not Spots. */
export const yawAt = (ax: number, az: number, bx: number, bz: number, toCamera = 0.3) => yawTo({ x: ax, z: az }, { x: bx, z: bz }, toCamera)

/** 0 -> 1 -> 0 over a..b. Kept over motion's bump: past b this one leaves sin(PI) (about 1e-16), and
 * the ola's `up > 0` (acts-group.ts) picks its branch on that. */
export const bump = (a: number, b: number, x: number) => Math.sin(Math.PI * clamp((x - a) / (b - a)))

/** The arm on the camera side: facing screen right (+yaw) that is the character's own left. */
export const camSide = (yaw: number): Side => (yaw > 0 ? 'L' : 'R')

/** Walk from a to b at u (0..1): place, facing the way, stepping. */
export function walking(a: Spot, b: Spot, u: number, run = false, extra?: Pose['act']): Pose {
  const k = clamp(u)
  const d = Math.hypot(b.x - a.x, b.z - a.z)
  const x = lerp(a.x, b.x, k)
  const z = lerp(a.z, b.z, k)
  if (d < 0.05)
    return stand(x, z, 0, (c, fx) => {
      c.bounce(u * 4, 1, 0.6)
      extra?.(c, fx)
    })
  return stand(x, z, yawAt(a.x, a.z, b.x, b.z, 0.25), (c, fx) => {
    c.walk(k * d * STRIDE, 1)
    if (run) c.lean(0.25)
    extra?.(c, fx)
  })
}

/** Walk along a path at u (0..1): place, facing the way, stepping by the distance walked. */
export function walkPath(pts: readonly Spot[], u: number, run = false, extra?: Pose['act']): Pose {
  const walked = clamp(u) * pathLength(pts)
  let d = walked
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1]
    const b = pts[k]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    if (d <= len || k === pts.length - 1) {
      const f = len > 0 ? clamp(d / len) : 1
      return stand(lerp(a.x, b.x, f), lerp(a.z, b.z, f), yawAt(a.x, a.z, b.x, b.z, 0.25), (c, fx) => {
        c.walk(walked * STRIDE, 1)
        if (run) c.lean(0.25)
        extra?.(c, fx)
      })
    }
    d -= len
  }
  return stand(pts[0].x, pts[0].z, 0)
}

/** Ground spot along a path at u. */
export function pathAt(pts: readonly Spot[], u: number): Spot {
  const p = walkPath(pts, u)
  return { x: p.x, z: p.z }
}

/** Places and poses `c`; a seat lowers the root and folds the legs forward. */
export function applyPose(c: Character, p: Pose, fx: Fx): void {
  c.place(p.x, p.z).face(p.yaw)
  c.root.position.y = p.y
  if (p.seat > 0) {
    const k = p.seat
    c.legL.rotation.x = -HALF * k
    c.legR.rotation.x = -HALF * k
    c.root.position.y -= 0.15 * S * k
    c.shadow.position.y += 0.15 * k
  }
  p.act?.(c, fx)
}

/** Takes `f` (0..1) of the way from the current limbs and root tilt/lift back to rest. */
function fadeLimbs(c: Character, f: number): void {
  const keep = 1 - f
  for (const part of [c.body, c.head, c.legL, c.legR]) part.rotation.set(part.rotation.x * keep, part.rotation.y * keep, part.rotation.z * keep)
  c.armL.rotation.set(c.armL.rotation.x * keep, c.armL.rotation.y * keep, lerp(-ARM_REST, c.armL.rotation.z, keep))
  c.armR.rotation.set(c.armR.rotation.x * keep, c.armR.rotation.y * keep, lerp(ARM_REST, c.armR.rotation.z, keep))
  c.root.rotation.x *= keep
  c.root.rotation.z *= keep
  c.root.position.y *= keep
}

/**
 * Pose p only `k` (0..1) of the way: lift, seat, limbs and roll scaled towards a plain stand. Blends a
 * click reaction or a goodbye out of a lying / seated / lifted pose and back into it (no snap).
 * `mute`: limbs only, no marks or props.
 */
export function partly(p: Pose, k: number, mute: boolean, extra?: Pose['act']): Pose {
  // Full pose first, then ONE blend towards a plain stand (legs and lift scaled once by k, not k²).
  return {
    ...p,
    act: (c, fx) => {
      p.act?.(c, mute && fx.mute ? fx.mute : fx)
      fadeLimbs(c, 1 - k)
      c.shadow.position.y -= 0.15 * p.seat * (1 - k)
      extra?.(c, fx)
    },
  }
}
