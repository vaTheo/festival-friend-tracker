// Le festival vivant, the director (spike scenarios/living-festival.ts): three 8.5 s acts per group
// size in a seeded order, walked transitions between them, and the settling after a cast change
// (a newcomer comes in by the nearest way, the others regroup and wave; a lone first arrival walks
// in with its backpack). Pure: a pose is a function of (cast ids, change, time). A chained change
// is replayed inside the old group, so a second change starts from where people really were.
import { clamp, seg, wrap, type Spot } from '@/domain/motion'
import type { Rng } from '@/domain/seed'
import type { PeopleChange } from '@/domain/scene-people'
import { camSide } from '@/features/scenes/engine/scenario'
import { duoActs, soloActs } from './acts-small'
import { crowdActs, groupActs } from './acts-group'
import { pathLength, wayOut, type Marks } from './layout'
import { bump, pathAt, stand, walking, walkPath, yawAt, type Act, type Pose } from './pose'

/** Length of one act (after the walk to its spot). */
export const ACT = 8.5
/** Walking and running speeds (world units / s). */
export const WALK_V = 2.2
const RUN_V = 3.4
/** A leaver gets up from its pose, then waves on the spot, before walking off (inside FAREWELL_S). */
export const LEAVE_UP_S = 0.35
export const LEAVE_WAVE_S = 0.45
/** The lone first arrival walks in slowly with its backpack, then takes this long to drop it. */
const ARRIVAL_V = 1.8
const DROP_S = 1.4

export interface Director {
  base(i: number, t: number): Pose
  /** Name and local time of the act playing at t (null while settling or walking). */
  phase(t: number): { name: string; tau: number } | null
  /** Time the lone arrival drops its backpack (null: no backpack in this build). */
  dropTime: number | null
  /** The group before the change (its own chained change replayed), null without a change. */
  old: Director | null
}

type Where = { act: Act; tau: number } | { from: (i: number) => Spot; to: Act; u: number } | null

/** The settling after a change: until `end` the pose comes from `pose`, then the act from `origin`. */
interface Settle {
  end: number
  origin: (i: number) => Spot
  pose: (i: number, t: number) => Pose
  dropTime: number | null
  old: Director | null
}

function actsFor(L: Marks, n: number, pick: Rng): Act[] {
  const late = n >= 3 ? Math.floor(n / 3 + pick() * (n / 3)) : 0
  const solo = n >= 3 ? Math.floor(pick() * n) : 0
  const acts = n === 1 ? soloActs(L) : n === 2 ? duoActs(L) : n <= 5 ? groupActs(L, n, solo) : crowdActs(L, n, late)
  return acts.map((act) => keptOnStage(L, act))
}

/** Feet kept on stage: on the smallest stages (a 90 px phone day) a pass or a lift spot reaches past the edge. */
function keptOnStage(L: Marks, act: Act): Act {
  return {
    name: act.name,
    at(i, tau) {
      const p = act.at(i, tau)
      return { ...p, x: clamp(p.x, L.left, L.right) }
    },
  }
}

/** Seconds to walk the whole group from `from` to `to` (the farthest walker), 0 when nobody moves. */
function walkTime(n: number, from: (i: number) => Spot, to: (i: number) => Spot): number {
  let d = 0
  for (let i = 0; i < n; i++) d = Math.max(d, Math.hypot(from(i).x - to(i).x, from(i).z - to(i).z))
  return d < 0.05 ? 0 : clamp(d / WALK_V, 1.0, 3.4)
}

/** The lone first arrival: walks in by the nearest way with its backpack, shrugs it off, stretches. */
function arrival(L: Marks, ta: number): Settle {
  const home = { x: L.lawn.x, z: L.lawn.z }
  // The nearest way in: from the side, or (wide stage) out from behind the cliff. Never pops up mid-stage.
  const route = wayOut(L, home).reverse()
  const travel = pathLength(route) / ARRIVAL_V
  const end = ta + travel + DROP_S
  return {
    end,
    origin: () => home,
    dropTime: ta + travel + DROP_S * 0.35,
    old: null,
    pose(_i, t) {
      if (t < ta + travel) return walkPath(route, (t - ta) / travel, false, (_c, fx) => (fx.pack.worn = true))
      const u = seg(ta + travel, end, t)
      // Shrugs the backpack off (it drops beside), then a big relieved stretch.
      return stand(home.x, home.z, 0, (c, fx) => {
        if (u < 0.35) {
          fx.pack.worn = true
          c.lean(0.35 * bump(0, 0.35, u)).armsOut(0.4)
        } else {
          fx.pack.ground = backpackSpot(L)
          c.armsUp(1).hop(seg(0.45, 0.85, u), 0.2)
        }
      })
    },
  }
}

/** Where the dropped backpack lies: beside the lawn spot. */
export const backpackSpot = (L: Marks): Spot => ({ x: L.lawn.x + 0.42, z: L.lawn.z - 0.05 })

/** A change of a group: everyone walks from the old scene at the change to the first act's places. */
function regroup(ids: readonly string[], change: PeopleChange, L: Marks, first: Act, seed: (label: string) => Rng): Settle {
  const old = makeDirector(change.previous, change.chained, L, seed)
  const prevIndex = ids.map((id) => change.previous.indexOf(id))
  const leftIdx = change.previous.flatMap((id, j) => (ids.includes(id) ? [] : [j]))
  const tc = change.at
  const fromPose = prevIndex.map((p) => (p >= 0 ? old.base(p, tc) : null))
  const target = ids.map((_, i) => first.at(i, 0))
  const isNew = prevIndex.map((p) => p < 0)
  // A newcomer comes in by the nearest way (side, or from behind the cliff); the others walk straight.
  const route = ids.map((_, i): Spot[] => (isNew[i] ? wayOut(L, target[i]).reverse() : [fromPose[i] ?? target[i], target[i]]))
  // The others wave at the one who leaves while it waves, then close the gap.
  const leaveDelay = leftIdx.length > 0 ? LEAVE_UP_S + LEAVE_WAVE_S : 0
  const leftX = leftIdx.length > 0 ? old.base(leftIdx[0], tc).x : 0
  const travel = route.map((r, i) => {
    const d = pathLength(r)
    return d < 0.05 ? 0 : isNew[i] ? Math.max(1.2, d / RUN_V) : Math.max(0.8, d / WALK_V)
  })
  const start = tc + leaveDelay
  const end = start + Math.max(0, ...travel) + 0.7
  const newcomers = ids.flatMap((_, i) => (isNew[i] ? [i] : []))
  return {
    end,
    origin: (i) => target[i],
    dropTime: null,
    old,
    pose(i, t) {
      // Getting up from what the old group was doing (seated, lifted) is blended over 0.4 s.
      const fp = fromPose[i]
      const rise = seg(tc, tc + 0.4, t)
      const y = fp ? fp.y * (1 - rise) : 0
      const seat = fp ? fp.seat * (1 - rise) : 0
      const from = route[i][0]
      if (t < start) {
        const yaw = yawAt(from.x, from.z, leftX, from.z, 0.35)
        return { ...stand(from.x, from.z, yaw, (c) => (t > tc + 0.2 ? c.wave(t, camSide(yaw)) : undefined)), y, seat }
      }
      const r = t - start
      if (r < travel[i]) return { ...walkPath(route[i], r / travel[i], isNew[i]), y, seat }
      // Arrived: turn to a newcomer still on its way and wave; newcomers wave back.
      const coming = newcomers.find((j) => j !== i && r < travel[j])
      if (coming !== undefined) {
        const w = pathAt(route[coming], r / travel[coming])
        const yaw = yawAt(target[i].x, target[i].z, w.x, w.z, 0.35)
        return stand(target[i].x, target[i].z, yaw, (c) => c.wave(t, camSide(yaw)).bounce(t, 1, 0.5))
      }
      return stand(target[i].x, target[i].z, 0, (c) => (isNew[i] ? c.wave(t, 'R').hop(wrap(t / 0.7, 1), 0.2) : c.clap(t)))
    },
  }
}

/** A director's timeline: the settling, then the first act, then walks and acts in a cycle of three. */
interface Plan {
  acts: Act[]
  /** Seeded offset of the first act in `acts`. */
  off: number
  /** Walk before act k (k >= 1, periodic in 3). */
  W: number[]
  cycle: number
  settle: Settle | null
  /** End of the settling (0 without one). */
  T0: number
  /** Walk from the settling's places to the first act. */
  w0: number
}

/** Act k of the plan's order (periodic in 3). */
const actOf = (plan: Plan, k: number): Act => plan.acts[(plan.off + k) % 3]

/** What plays at t: an act and its local time, a walk between two acts, or null while settling. */
function whereAt(plan: Plan, t: number): Where {
  const { settle, T0, w0, W, cycle } = plan
  const first = actOf(plan, 0)
  if (settle && t < T0) return null
  let u = Math.max(0, t - T0)
  if (u < w0 && settle) return { from: settle.origin, to: first, u: u / w0 }
  u -= w0
  if (u < ACT) return { act: first, tau: u }
  u = wrap(u - ACT, cycle)
  for (let k = 1; k <= 3; k++) {
    const wk = W[k % 3]
    const prev = actOf(plan, k - 1)
    if (u < wk) return { from: (i) => prev.at(i, ACT), to: actOf(plan, k), u: u / wk }
    u -= wk
    if (u < ACT) return { act: actOf(plan, k), tau: u }
    u -= ACT
  }
  return { act: first, tau: ACT }
}

/**
 * The director for the cast `ids`: acts in a seeded order, walked transitions, and the settling
 * after `change` (or the lone first arrival). Pure.
 */
export function makeDirector(ids: readonly string[], change: PeopleChange | null, L: Marks, seed: (label: string) => Rng): Director {
  const n = ids.length
  const pick = seed(`acts:${n}`)
  const acts = actsFor(L, n, pick)
  const off = Math.floor(pick() * 3)
  const order = (k: number) => acts[(off + k) % 3]
  const W = [0, 1, 2].map((k) => walkTime(n, (i) => order(k + 2).at(i, ACT), (i) => order(k).at(i, 0)))
  const first = order(0)
  const settle = n === 1 && (change === null || change.previous.length === 0) ? arrival(L, change ? change.at : 0) : change ? regroup(ids, change, L, first, seed) : null
  const plan: Plan = {
    acts,
    off,
    W,
    cycle: W.reduce((s, w) => s + w + ACT, 0),
    settle,
    T0: settle?.end ?? 0,
    w0: settle ? walkTime(n, settle.origin, (i) => first.at(i, 0)) : 0,
  }
  return {
    base(i, t) {
      const w = whereAt(plan, t)
      if (w === null) return settle ? settle.pose(i, t) : first.at(i, 0)
      if ('act' in w) return w.act.at(i, w.tau)
      return walking(w.from(i), w.to.at(i, 0), w.u)
    },
    phase(t) {
      const w = whereAt(plan, t)
      return w && 'act' in w ? { name: w.act.name, tau: w.tau } : null
    },
    dropTime: settle?.dropTime ?? null,
    old: settle?.old ?? null,
  }
}
