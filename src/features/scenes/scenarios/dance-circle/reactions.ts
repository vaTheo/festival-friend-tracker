// Le cercle, what wraps the act (spike scenarios/dance-circle.ts): a people change is walked, never
// teleported (newcomers walk in from the nearest side, the others close the gap and wave), and a
// click is a show-off solo at the front middle while the others clap (it goes on across a join or a
// leave). Every frame is a pure function of (plan, change, time, clicks); clicks carry person ids
// and become cast indices here, in the cast before the change for clicks older than it.
import { angleTo, clamp, lerp, mixSpot, type Spot, type TimedClick } from '@/domain/motion'
import { FAREWELL_S, peopleDiff, type PeopleChange } from '@/domain/scene-people'
import { GOODBYE_WAVE_S } from '@/features/scenes/engine/kit'
import { actOf, groupActors, plan, type Actor, type Plan, type Pose } from './acts'
import { smooth, soft } from './layout'

/** Leaver walking speed off stage (world units per second), as the kit's goodbye. */
const LEAVE_SPEED = 3.2
/** The soloist's run to the front (world units per second). */
const RUN_SPEED = 3.2
/** Newcomer walking speed (world units per second). */
const WALK_IN_SPEED = 2.8
/** Past the visible edge where newcomers start and leavers end (kit `goodbye` margin). */
const EXIT_MARGIN = 0.6

/** A click on cast index `index` (-1: nobody in this cast) at scene time `time`. */
export interface IndexedClick {
  index: number
  time: number
}

export function indexClicks(clicks: readonly TimedClick[], ids: readonly string[]): IndexedClick[] {
  return clicks.map((c) => ({ index: ids.indexOf(c.id), time: c.time }))
}

/** A person who left: waves at its place in the old scene, then walks off the nearest side (kit `goodbye`). */
export interface Leaver {
  id: string
  from: Spot
  side: -1 | 1
  /** Seconds from the change to off stage. */
  total: number
}

export interface ChangePlan {
  time: number
  end: number
  join: boolean
  /** The group before the change and, per current person, its index there (-1: newcomer). */
  old: Plan
  prevIndex: number[]
  /** Per current person: where it was (old scene at the change, clicks included), where it goes (act at `end`). */
  from: Spot[]
  to: Spot[]
  newcomer: boolean[]
  /** Per current person: sits at the end (group photo): the walk ends in a crouch, not a snap. */
  seat: boolean[]
  leavers: Leaver[]
}

const spotOf = (a: Spot): Spot => ({ x: a.x, z: a.z })

/**
 * The walk of a people change. `from` is the OLD scene at the change with the clicks made before it
 * (read in the old cast by person id), so a friend frozen clapping for a soloist walks from where it
 * really stood.
 */
export function changePlan(P: Plan, change: PeopleChange, ids: readonly string[], clicks: readonly TimedClick[]): ChangePlan {
  const { L } = P
  const time = change.at
  const diff = peopleDiff(ids, change)
  const old = plan(L, change.previous.length)
  const oldClicks = indexClicks(
    clicks.filter((c) => c.time < time),
    change.previous,
  )
  const before = scene(old, null, time, oldClicks, oldClicks.length, 0)
  const join = diff.newcomers.length > 0
  // First pass with a guessed end, to know how far newcomers walk.
  const guess = groupActors(P, time + 1.6)
  const walkIn = diff.newcomers.map((i) => Math.abs(guess[i].x - offstage(P, guess[i].x)) / WALK_IN_SPEED + 0.3)
  const leavers = diff.left.map((id, k): Leaver => {
    const was = before[diff.leftIndex[k]]
    const from = was ? spotOf(was) : { x: L.cx, z: L.cz }
    const side = from.x < (L.b.left + L.b.right) / 2 ? -1 : 1
    const exit = side * (L.b.width / 2 + EXIT_MARGIN)
    return { id, from, side, total: Math.min(FAREWELL_S - 0.1, GOODBYE_WAVE_S + Math.max(1, Math.abs(exit - from.x) / LEAVE_SPEED)) }
  })
  const end = time + (join ? Math.max(1.6, ...walkIn) : Math.max(2.0, ...leavers.map((l) => l.total)))
  const goal = groupActors(P, end)
  const to = goal.map(spotOf)
  const from = ids.map((_, i) => {
    const pi = diff.previousIndex[i]
    return pi >= 0 && before[pi] ? spotOf(before[pi]) : { x: offstage(P, to[i].x), z: to[i].z }
  })
  return { time, end, join, old, prevIndex: diff.previousIndex, from, to, newcomer: diff.previousIndex.map((p) => p < 0), seat: goal.map((a) => a.pose.k === 'seat'), leavers }
}

/** Just past the nearest side edge of the stage. */
function offstage(P: Plan, x: number): number {
  return x < P.L.cx ? -P.L.half - 0.5 : P.L.half + 0.5
}

/** Where a leaver is at `t` (same path and timing as the `goodbye` it is posed with). */
function leaverAt(C: ChangePlan, l: Leaver, t: number, width: number): Spot {
  const exit = { x: l.side * (width / 2 + EXIT_MARGIN), z: l.from.z }
  return mixSpot(l.from, exit, clamp((t - C.time - GOODBYE_WAVE_S) / Math.max(0.1, l.total - GOODBYE_WAVE_S)))
}

/** Sitting down at the end of the walk: crouch lower over its last part (the seated pose then follows). */
function walkPose(C: ChangePlan, i: number, u: number): Pose {
  return C.seat[i] && u > 0.7 ? { k: 'crouch', u: (u - 0.7) / 0.3 } : { k: 'walk' }
}

export function baseActors(P: Plan, C: ChangePlan | null, t: number): Actor[] {
  if (!C || t >= C.end) return groupActors(P, t)
  if (t < C.time) {
    // Before the change (start of a kept click): the old group, in the new order; newcomers still off stage.
    const old = groupActors(C.old, t)
    return C.prevIndex.map((pi, i) => (pi >= 0 && old[pi] ? old[pi] : { ...C.from[i], yaw: 0, pose: { k: 'stand' } }))
  }
  const d = t - C.time
  const span = C.end - C.time
  const firstNew = C.newcomer.indexOf(true)
  const newcomer = firstNew >= 0 ? mixSpot(C.from[firstNew], C.to[firstNew], d / span) : null
  const leaver = C.leavers.length > 0 ? leaverAt(C, C.leavers[0], t, P.L.b.width) : null
  return C.from.map((from, i): Actor => {
    if (C.newcomer[i]) return { ...mixSpot(from, C.to[i], d / span), yaw: 0, pose: walkPose(C, i, d / span), walking: true }
    // Join: the others walk to their new spots, then turn to the newcomer and wave.
    // Leave: the others wave back while it waves, close the gap by walking, then wave it off.
    const u = C.join ? smooth(clamp(d / 1.2)) : smooth(clamp((d - GOODBYE_WAVE_S) / 1.3))
    const p = mixSpot(from, C.to[i], u)
    const look = (C.join ? newcomer : leaver) ?? p
    const moving = u > 0 && u < 1
    if (moving) return { ...p, yaw: 0, pose: walkPose(C, i, u), walking: true }
    return { ...p, yaw: soft(angleTo(p.x, p.z, look.x, look.z), 1.1), pose: C.seat[i] && u >= 1 ? { k: 'seat', up: 0, clap: true } : { k: 'greet', look } }
  })
}

// ---------------------------------------------------------------- clicks: a show-off solo at the front

const SOLO_STEPS = [1.0, 0.75, 0.6]
/** Alone, after the ta-da: bows to nobody, looks round for the applause, shrugs. */
const ALONE_STEPS = [0.8, 1.1, 0.7]
/** Walk back into the act: at least BACK_S, longer when the act moved far meanwhile (a conga runs on). */
const BACK_S = 0.9
const BACK_MAX_S = 3
const BACK_SPEED = 3
/** Longest possible reaction (s): past it a click is over without working out its steps. */
const RUN_MAX_S = 1.4
const sum = (steps: readonly number[]) => steps.reduce((a, b) => a + b, 0)
const REACTION_MAX_S = RUN_MAX_S + sum(SOLO_STEPS) + sum(ALONE_STEPS) + BACK_MAX_S

/** `n`: the group size when the click was made (a kept click may be older than a people change). */
function middleOf(P: Plan, n: number, start: readonly Actor[], s: number): Spot {
  const { L } = P
  if (n === 1) return { x: clamp(start[s].x, L.cx - L.span + 0.4, L.cx + L.span - 0.4), z: 0.35 }
  if (actOf(L, n) === 'rows') return { x: L.cx, z: 0.78 }
  // Mean over the people on stage (a newcomer still off stage does not pull the middle away).
  const on = start.filter((p) => p.x > L.b.left - 0.3 && p.x < L.b.right + 0.3)
  const mean = on.reduce((a, p) => a + p.x, 0) / Math.max(1, on.length)
  // Front middle: the show-off is in front of everybody, and the others watching it face the camera.
  return { x: clamp(mean, L.cx - L.span + 0.6, L.cx + L.span - 0.6), z: 0.72 }
}

/** Index of the latest click among the first `count` that applies at `t`, -1 when none. */
function latestClick(P: Plan, t: number, clicks: readonly IndexedClick[], count: number): number {
  for (let j = count - 1; j >= 0; j--) if (clicks[j].time <= t && clicks[j].index >= 0 && clicks[j].index < P.n) return j
  return -1
}

/**
 * The cast at `t`: the act, wrapped by the change walk, wrapped by the latest click's reaction
 * (`clicks` oldest first, only the first `count` considered). Pure: a reaction starts from the
 * scene at its click, earlier clicks included.
 */
export function scene(P: Plan, C: ChangePlan | null, t: number, clicks: readonly IndexedClick[], count: number, depth: number): Actor[] {
  const k = latestClick(P, t, clicks, count)
  const base = baseActors(P, C, t)
  if (k < 0 || depth > 4) return base
  const click = clicks[k]
  const tau = t - click.time
  if (tau >= REACTION_MAX_S) return base
  const n = C && click.time < C.time ? C.old.n : P.n
  const start = scene(P, C, click.time, clicks, k, depth + 1)
  // A join or a leave during the reaction: the soloist goes on; the others do the change walk, then watch from their new places.
  const during = C && click.time < C.end && t >= C.time ? C : null
  const anchor = during ? baseActors(P, during, during.end) : null
  const s = click.index
  const M = middleOf(P, n, start, s)
  const run = clamp(Math.hypot(M.x - start[s].x, M.z - start[s].z) / RUN_SPEED, 0.45, RUN_MAX_S)
  const steps = n === 1 ? [run, ...SOLO_STEPS, ...ALONE_STEPS] : [run, ...SOLO_STEPS]
  const show = sum(steps)
  if (tau >= show) {
    const back = backDuration(baseActors(P, C, click.time + show), M, s, anchor ?? start)
    if (tau >= show + back) return base
    steps.push(back)
  } else steps.push(BACK_S)
  return reaction(M, steps, start, base, s, tau, during !== null && t < during.end, anchor)
}

/** Seconds to walk back: the farthest way home over BACK_SPEED, between BACK_S and BACK_MAX_S. */
function backDuration(home: readonly Actor[], M: Spot, s: number, from: readonly Actor[]): number {
  let far = 0
  home.forEach((h, i) => {
    const p = i === s ? M : from[i]
    far = Math.max(far, Math.hypot(h.x - p.x, h.z - p.z))
  })
  return clamp(far / BACK_SPEED, BACK_S, BACK_MAX_S)
}

/** The friend nearest the soloist at the click: tries the leap too and lands on its bum. */
function copycatOf(start: readonly Actor[], s: number): number {
  let copycat = -1
  let best = Infinity
  start.forEach((p, i) => {
    const d = Math.hypot(p.x - start[s].x, p.z - start[s].z)
    if (i !== s && d < best) {
      best = d
      copycat = i
    }
  })
  return copycat
}

/** The click solo at `tau` s after the click on `s`: `steps` are run, show (alone: bow, look, shrug) and walk back. */
function reaction(M: Spot, steps: readonly number[], start: readonly Actor[], base: Actor[], s: number, tau: number, changing: boolean, anchor: readonly Actor[] | null): Actor[] {
  let step = 0
  let r = tau
  while (step < steps.length - 1 && r >= steps[step]) r -= steps[step++]
  const u = Math.min(1, r / steps[step])
  const last = step === steps.length - 1
  const copycat = copycatOf(start, s)
  return start.map((q0, i) => {
    if (i === s) return soloist(M, start[s], base[s], step, u, last)
    if (changing) return base[i]
    const p = anchor ? anchor[i] : q0
    if (last) {
      const q = mixSpot(p, base[i], smooth(u))
      const moved = Math.hypot(base[i].x - p.x, base[i].z - p.z) > 0.08
      return moved ? { ...q, yaw: 0, pose: { k: 'walk' }, walking: true } : { ...base[i], ...q }
    }
    const watch = { x: step === 0 ? lerp(start[s].x, M.x, smooth(u)) : M.x, z: M.z }
    const yaw = soft(angleTo(p.x, p.z, watch.x, watch.z), 1.15)
    if (i === copycat && step === 2) return { x: p.x, z: p.z, yaw, pose: { k: 'copy', u, seated: p.pose.k === 'seat' } }
    if (i === copycat && step >= 3) return { x: p.x, z: p.z, yaw, pose: { k: 'fallen' }, mark: step === 3 ? '!' : undefined }
    if (p.pose.k === 'seat') return { x: p.x, z: p.z, yaw, pose: { k: 'seat', up: step === 3 ? 1 : 0, clap: step !== 3 } }
    return { x: p.x, z: p.z, yaw, pose: step === 3 ? { k: 'cheer' } : { k: 'clap', look: watch } }
  })
}

/** The clicked one: runs to M with a "!", spins, leaps, ta-da (alone: bow, look round, shrug), walks back. */
function soloist(M: Spot, start: Actor, base: Actor, step: number, u: number, last: boolean): Actor {
  if (step === 0) return { ...mixSpot(start, M, smooth(u)), yaw: 0, pose: { k: 'walk' }, walking: true, mark: u < 0.7 ? '!' : undefined }
  if (last) return { ...mixSpot(M, base, smooth(u)), yaw: 0, pose: { k: 'walk' }, walking: true }
  if (step === 1 || step === 2) {
    const su = step === 1 ? u * 0.6 : 0.6 + u * 0.4
    return { ...M, yaw: 0, pose: { k: 'solo', u: su, dizzy: false }, burst: step === 2 && u > 0.3 ? { x: M.x, y: 2.0, z: M.z } : undefined }
  }
  if (step === 3) return { ...M, yaw: 0, pose: { k: 'tada' }, burst: u < 0.5 ? { x: M.x, y: 1.75, z: M.z } : undefined }
  if (step === 4) return { ...M, yaw: 0, pose: { k: 'bow', u } }
  if (step === 5) return { ...M, yaw: 0, pose: { k: 'lookaround', u }, mark: '?' }
  return { ...M, yaw: 0, pose: { k: 'shrug', u } }
}
