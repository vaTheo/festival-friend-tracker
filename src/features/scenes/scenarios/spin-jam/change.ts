// Le spin jam, a people change (spike scenarios/spin-jam.ts): the group walks from where the old act
// had each one at the change (newcomers from the nearest side) to the start of the new act, which
// then restarts. Those who walk right pass slightly in front, those who walk left slightly behind;
// whoever was up in the pyramid or a lift comes down first. A change made while an earlier one still
// runs starts from that earlier walk (`change.chained`), so nobody teleports.
import { angleTo, clamp, easeInOut, lerp, smoothstep, type Spot } from '@/domain/motion'
import { peopleDiff, type PeopleChange, type PeopleDiff } from '@/domain/scene-people'
import { STRIDE } from '@/features/scenes/engine/kit'
import { camSide, type Bounds, type Character } from '@/features/scenes/engine/scenario'
import { actor, emptyFrame, type Actor, type Frame, type Gear } from './act-kit'
import { makeAct, type Act } from './acts'

/** Seconds a character takes to come down from its old pose (pyramid, lift) after a change. */
export const SETTLE_S = 0.4
/**
 * Seconds the others wave back at a leaver before walking to their new places: a beat longer than the
 * leaver's own wave (kit GOODBYE_WAVE_S, 0.7), so they still wave as it turns to walk off.
 */
const WAVE_BACK_S = 0.8
/** Walking speed to the new places (world units per second). */
const WALK_SPEED = 2.4
/** Off-stage margin newcomers walk in from. */
const ENTRY_MARGIN = 0.6
/** Shortest walk (s): a step of a few centimetres took one frame, its lane swerve a jump. */
const MIN_WALK_S = 0.5
/** Sideways swerve of the two lanes (world units), at most the walk's own length. */
const LANE = 0.45

/** Where the cast is at any time: the act, wrapped by the walk of the running people change. */
export interface Motion {
  act: Act
  change: PeopleChange | null
  diff: PeopleDiff
  /** The old group's motion (its own walk when chained); null: nobody before or no change. */
  old: Motion | null
  /** The old group's frame at the change (its own walk included when chained); null: nobody before. */
  oldFrame: Frame | null
  from: Spot[]
  to: Spot[]
  walkS: number[]
  pause: number
  /** Scene time the new act starts at (0 without a change). */
  tStart: number
  /** Per leaver (in `diff.left` order): where it stood at the change. */
  leaverFrom: Spot[]
}

/** The motion of `ids` (at least one person) after `change`. */
export function motionOf(ids: readonly string[], change: PeopleChange | null, b: Bounds): Motion {
  const n = ids.length
  const diff = peopleDiff(ids, change)
  const old = change && change.previous.length > 0 ? motionOf(change.previous, change.chained, b) : null
  const oldFrame = old && change ? frameAt(old, change.at, 0) : null
  const act = makeAct(n, b)
  const half = b.width / 2
  const to = ids.map((_, i) => act.start(i))
  const from = to.map((t, i): Spot => {
    const was = oldFrame?.actors[diff.previousIndex[i]]
    return was ? { x: was.x, z: was.z } : { x: t.x < 0 ? -half - ENTRY_MARGIN : half + ENTRY_MARGIN, z: t.z }
  })
  const leaverFrom = diff.leftIndex.map((k): Spot => {
    const a = oldFrame?.actors[k]
    return a ? { x: a.x, z: a.z } : { x: 0, z: 0.3 }
  })
  const pause = diff.left.length > 0 ? WAVE_BACK_S : 0
  const walkS = from.map((f, i) => Math.max(MIN_WALK_S, Math.hypot(to[i].x - f.x, to[i].z - f.z) / WALK_SPEED))
  const tStart = change ? change.at + pause + Math.max(1.0, ...walkS) + 0.4 : 0
  return { act, change, diff, old, oldFrame, from, to, walkS, pause, tStart, leaverFrom }
}

/** The frame at scene time `time`; `offset` is the act clock shift of early collapses (clicks). */
export function frameAt(M: Motion, time: number, offset: number): Frame {
  return time < M.tStart ? transition(M, time) : M.act.frame(time - M.tStart + offset)
}

function walkPos(M: Motion, i: number, e: number): Spot & { u: number } {
  const u = clamp((e - M.pause) / M.walkS[i])
  const k = easeInOut(u)
  const { from, to } = M
  const b = M.act.L.b
  // Two lanes: who walks right passes in front, who walks left behind (never through each other),
  // kept on the stage's rows (the front lane went past the front edge).
  const d = Math.hypot(to[i].x - from[i].x, to[i].z - from[i].z)
  const lane = Math.sign(to[i].x - from[i].x) * Math.min(LANE, d) * Math.sin(Math.PI * k)
  return { x: lerp(from[i].x, to[i].x, k), z: clamp(lerp(from[i].z, to[i].z, k) + lane, b.back, b.front), u }
}

/** The walk of the change: wave back at a leaver, walk to the new places, wave at a newcomer. */
function transition(M: Motion, time: number): Frame {
  const e = Math.max(0, time - (M.change?.at ?? 0))
  const f = emptyFrame()
  const newcomer = M.diff.newcomers[0]
  const gone = M.leaverFrom[0]
  for (let i = 0; i < M.to.length; i++) {
    const p = walkPos(M, i, e)
    const d = Math.hypot(M.to[i].x - M.from[i].x, M.to[i].z - M.from[i].z)
    if (e < M.pause && gone) f.actors[i] = waver(p, gone, time, i)
    else if (p.u > 0 && p.u < 1 && d > 0.05) {
      const yaw = angleTo(M.from[i].x, M.from[i].z, M.to[i].x, M.to[i].z) * 0.8
      const phase = easeInOut(p.u) * d * STRIDE
      f.actors[i] = actor(p.x, p.z, yaw, (c) => c.walk(phase, 1))
    } else if (newcomer !== undefined && i !== newcomer) f.actors[i] = waver(p, walkPos(M, newcomer, e), time, i)
    else f.actors[i] = actor(p.x, p.z, 0, (c) => c.wave(time * 1.3 + i, 'R').bounce(time, 1, 0.6))
  }
  return f
}

/** Waves at `at` (a leaver at its old place, or the newcomer walking in), turned towards it. */
function waver(p: Spot, at: Spot, time: number, i: number): Actor {
  const yaw = angleTo(p.x, p.z, at.x, at.z) * 0.6
  return actor(p.x, p.z, yaw, (c) => c.wave(time * 1.3 + i, camSide(yaw)))
}

// ---------------------------------------------------------------- height of a pose

/** Root height and tilt of an actor's pose (pyramid, lying, lifted): where a change starts from. */
export interface Lift {
  y: number
  rx: number
  rz: number
}

const GROUND: Lift = { y: 0, rx: 0, rz: 0 }

/** rest() leaves limb scales alone: the acro base stretches its legs. */
export function unstretch(c: Character): Character {
  c.legL.scale.set(1, 1, 1)
  c.legR.scale.set(1, 1, 1)
  return c
}

/** Places `c` for actor `a` and runs its pose (no gear shown: the caller applies it). */
export function poseActor(c: Character, a: Actor, gear: Gear = { poi: null, hoop: null }): void {
  unstretch(c).place(a.x, a.z).face(a.yaw)
  c.root.position.y += a.y
  a.pose?.(c, gear)
  // Acro and pyramid members hold each other up: a hand item is set aside (007 FR-011).
  if (a.struct) c.busyHands()
}

/** Poses `c` as `a` to read its height and tilt, then rests it again. */
export function liftOf(c: Character, a: Actor | undefined): Lift {
  if (!a) return GROUND
  c.rest()
  poseActor(c, a)
  const lift = { y: c.root.position.y, rx: c.root.rotation.x, rz: c.root.rotation.z }
  unstretch(c.rest())
  return lift
}

/**
 * Up in the air (pyramid, lift, slackline), lying (pile, acro base) or sitting (bonked): a click there
 * must not stand it up on the ground (rest() would pop it down), so it wriggles in its pose instead.
 */
export function offFeet(c: Character, a: Actor): boolean {
  const l = liftOf(c, a)
  return l.y > 0.4 || l.y < -0.12 || Math.abs(l.rx) > 0.6 || Math.abs(l.rz) > 0.6
}

/** Comes down from `l` over SETTLE_S after a change (`e`: seconds since the change). */
export function settle(c: Character, l: Lift, e: number): void {
  const k = 1 - smoothstep(0, SETTLE_S, e)
  if (k <= 0) return
  c.root.position.y += Math.max(0, l.y) * k
  c.root.rotation.x += l.rx * k
  c.root.rotation.z += l.rz * k
}
