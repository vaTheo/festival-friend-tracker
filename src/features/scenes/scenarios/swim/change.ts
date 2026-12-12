// La baignade, a people change walked, never teleported (spike scenarios/swim.ts): newcomers walk in
// on the bank or wade in from the nearest side, the others turn and wave, then move calmly to their
// new places; a leaver waves, then walks, wades or ducks under the waterfall. A change during a
// running one (`change.chained`) is a group whose "before" is itself still changing: nothing is cut.
import { clamp, lerp, lerpAngle, smoothstep, yawTo, type Spot } from '@/domain/motion'
import { FAREWELL_S, peopleDiff, type PeopleChange, type PeopleDiff } from '@/domain/scene-people'
import { SIDE_MARGIN } from '@/features/scenes/engine/bounds'
import type { Bounds } from '@/features/scenes/engine/scenario'
import { actOf, base } from './acts'
import { CHEST, DECK, deckAt, type Layout } from './layout'
import { mix, P, travelAct, type Pose } from './pose'

const GREET_S = 1.6
/** A leaver waves on the spot this long before walking off. */
const BYE_WAVE_S = 0.7
const SETTLE_S = 1.8
/** A leaver at the waterfall ducks under the foam this long, down to a root height that sinks the whole head. */
const DUCK_S = 0.45
const DUCK_Y = -1.75
/** Newcomers start this far past the side edge. */
const OFFSTAGE = 0.6
/** Leavers walk or wade to this far past the side edge. */
const EXIT = 0.8

/** `pad` past the visible side edge nearer to `x`; middle and edges both from the bounds (off-centre safe). */
function offEdge(b: Bounds, x: number, pad: number): number {
  return x < (b.left + b.right) / 2 ? b.left - SIDE_MARGIN - pad : b.right + SIDE_MARGIN + pad
}

/** A swimmer waving bobs up out of the water (else the hand stays inside the big head's outline); 0 on land. */
const waveLift = (y: number) => 0.24 * clamp((-0.2 - y) / 0.3)

interface Arrival {
  start: Pose
  dur: number
}

/** The cast at one build: its act, its running change and the group before it (null without change). */
export interface Group {
  L: Layout
  bounds: Bounds
  n: number
  change: PeopleChange | null
  diff: PeopleDiff
  old: Group | null
  arrivals: (Arrival | null)[]
  greetUntil: number
}

export function group(L: Layout, bounds: Bounds, ids: readonly string[], change: PeopleChange | null): Group {
  const diff = peopleDiff(ids, change)
  // The cast before a change is the cast its chained change led to.
  const old = change ? group(L, bounds, change.previous, change.chained) : null
  const g: Group = { L, bounds, n: ids.length, change, diff, old, arrivals: [], greetUntil: diff.at }
  g.arrivals = ids.map((_, i) => (change && diff.previousIndex[i] < 0 ? arrival(g, i, change.at) : null))
  g.greetUntil = diff.at + Math.max(GREET_S, ...g.arrivals.map((a) => (a ? Math.min(a.dur, 3) : 0)))
  return g
}

/** Newcomer: from off stage on the nearest side, on the bank or in the water, to its base place. */
function arrival(g: Group, i: number, at: number): Arrival {
  const probe = base(g.L, g.n, i, at + 2.4)
  const x = offEdge(g.bounds, probe.x, OFFSTAGE)
  const start = probe.wet || probe.air ? P(x, clamp(probe.z, 0.1, 1.4), CHEST, 0, 'wade') : P(x, -0.7, 0, 0, 'walk')
  return { start, dur: clamp(Math.abs(probe.x - start.x) / 2.6, 1.6, 6) }
}

/** Where the group looks during a change: at the newcomer, or at the one leaving. */
function focus(g: Group, t: number): Spot | null {
  const k = g.diff.newcomers[0]
  if (k !== undefined) return current(g, k, t)
  if (g.diff.leftIndex.length > 0) return ghostPose(g, g.diff.leftIndex[0], t)
  return null
}

/** Person i of the group at t, the people change included (no click). */
export function current(g: Group, i: number, t: number): Pose {
  const { L, n, change, diff, old } = g
  const target = base(L, n, i, t)
  if (!change || !old) return target
  const ct = change.at
  const j = diff.previousIndex[i]
  const arrive = g.arrivals[i]
  // Before the change (a kept click's time): where the OLD group had this person; a newcomer is still off stage.
  if (t < ct) return j >= 0 ? current(old, j, t) : (arrive?.start ?? target)
  if (arrive) {
    const u = (t - ct) / arrive.dur
    if (u >= 1) return target
    const p = mix(arrive.start, target, u)
    if (u < 0.9) Object.assign(p, { act: travelAct(p.y), u: (t - ct) * 9, yaw: yawTo(arrive.start, target, 0.25), spray: null, splash: null, lie: 0 })
    return p
  }
  // Same act, same size and a settled old group: nobody moves; else a calm blend from the old places.
  const same = actOf(old.n) === actOf(n) && old.n === n && !old.change
  const greeting = diff.newcomers.length > 0 || diff.left.length > 0
  const from = ct + (greeting ? GREET_S - 0.4 : 0.3)
  const w = same ? 1 : smoothstep(from, from + SETTLE_S, t)
  let p = w >= 1 ? target : blend(current(old, j, t), target, w, t - ct)
  // Turn and wave at the newcomer / the one leaving: weight ramps in and out (no snap of facing or height).
  const gw = greeting ? smoothstep(ct, ct + 0.3, t) * (1 - smoothstep(g.greetUntil - 0.3, g.greetUntil, t)) : 0
  if (gw > 0 && p.act !== 'hidden') {
    const k = diff.newcomers[0]
    const a = k !== undefined ? g.arrivals[k] : null
    const at = a ? mix(a.start, base(L, n, k, t), clamp((t - ct) / a.dur)) : focus(g, t)
    if (at) {
      p = { ...p, yaw: lerpAngle(p.yaw, yawTo(p, at, 0.35), gw), y: p.y + waveLift(p.y) * gw }
      if (gw > 0.5 && !p.air && p.lie < 0.1 && p.act !== 'climb') p = { ...p, act: 'wave', spray: null }
    }
  }
  return p
}

/** From the old place to the new one; a long way is walked or waded, not slid. */
function blend(old: Pose, target: Pose, w: number, since: number): Pose {
  if (w <= 0) return old
  const p = mix(old, target, w)
  const gap = Math.hypot(target.x - old.x, target.z - old.z)
  if (gap > 0.3 && !old.air && !target.air && w < 0.9) Object.assign(p, { act: travelAct(p.y), u: since * 9, yaw: yawTo(p, target, 0.25), spray: null, lie: 0 })
  return p
}

/**
 * The person who left `h`'s cast as `id` (any change of the chain), or hidden when none. Not posed
 * before `change.at`: the stage only makes and draws leavers from the change on.
 */
export function leaverPose(g: Group, id: string, t: number): Pose {
  for (let h: Group | null = g; h?.change; h = h.old) {
    if (h.change.left.includes(id)) return ghostPose(h, h.change.previous.indexOf(id), t)
  }
  return P(0, 0, DUCK_Y, 0, 'hidden')
}

/**
 * Leaving person j of the old cast: waves where the old group had it, turned to the group, then walks
 * (deck: back along it to the bank first) or wades off to the nearest side waving; a swimmer nearer
 * the waterfall than the edge ducks under its foam instead. Off stage within FAREWELL_S. Swimmers
 * stay chest-deep, which the kit's goodbye() cannot do (it walks on the ground at y = 0).
 */
function ghostPose(g: Group, j: number, t: number): Pose {
  const { L, bounds, change, old } = g
  const ct = change?.at ?? 0
  const s = old ? current(old, j, ct) : base(L, 1, 0, ct)
  // A rider or someone in the air at the change slides into the water first.
  const y0 = s.air || s.act === 'hidden' || s.act === 'ride' ? CHEST : s.y
  const wet = y0 < -0.25
  const onDeck = !wet && y0 > 0.1
  const mid = (bounds.left + bounds.right) / 2
  const edge = offEdge(bounds, s.x, EXIT)
  const behindFall = wet && !L.one && Math.abs(s.x - L.fall.x) + 0.6 < Math.abs(edge - s.x)
  const sink = behindFall ? DUCK_S : 0
  const path: Spot[] = behindFall
    ? [s, L.shower, { x: L.fall.x, z: L.fall.z + 0.05 }]
    : wet
      ? [s, { x: edge, z: clamp(s.z, 0.1, 1.4) }]
      : onDeck
        ? [s, deckAt(L, 0.04), { x: edge, z: -0.75 }]
        : [s, { x: edge, z: -0.75 }]
  const legs = path.slice(1).map((q, k) => Math.hypot(q.x - path[k].x, q.z - path[k].z))
  const dist = legs.reduce((x, y) => x + y, 0)
  const walk = Math.min(FAREWELL_S - 0.1 - BYE_WAVE_S - sink, Math.max(0.6, dist / 3.2))
  const tau = t - ct
  if (tau < BYE_WAVE_S) {
    const y = lerp(s.y, y0, clamp(tau / 0.3))
    const lift = 1.6 * waveLift(y) * smoothstep(0, 0.2, tau) * (1 - smoothstep(BYE_WAVE_S - 0.2, BYE_WAVE_S, tau))
    const p = P(s.x, s.z, y + lift, lerpAngle(s.yaw, yawTo(s, { x: mid, z: s.z }, 0.55), clamp(tau / 0.3)), 'wave', 0)
    p.lie = s.lie * (1 - clamp(tau / 0.3))
    p.wet = wet
    return p
  }
  if (tau < BYE_WAVE_S + walk) {
    const k = (tau - BYE_WAVE_S) / walk
    let d = k * dist
    let leg = 0
    while (leg < legs.length - 1 && d > legs[leg]) d -= legs[leg++]
    const a = path[leg]
    const b = path[leg + 1]
    const kk = d / Math.max(legs[leg], 1e-6)
    const fast = dist / walk > 4.2
    // Off the deck: steps down to the bank once past the bank end.
    const y = wet ? lerp(y0, CHEST, clamp(k * 4)) : onDeck ? (leg === 0 ? DECK : lerp(DECK, 0, clamp(kk * 6))) : lerp(y0, 0, clamp(k * 4))
    const act = k < 0.6 && !fast ? (wet ? 'byewade' : 'byewalk') : wet ? (fast ? 'swim' : 'wade') : fast ? 'run' : 'walk'
    return P(lerp(a.x, b.x, kk), lerp(a.z, b.z, kk), y, yawTo(a, b, 0.25), act, k * dist * 9)
  }
  const end = path[path.length - 1]
  const ds = tau - BYE_WAVE_S - walk
  if (ds < sink) {
    // Ducks under the falling water, arms up, with a splash; hidden only once the head is under the lake.
    const k = ds / sink
    return P(end.x, end.z, lerp(CHEST, DUCK_Y, smoothstep(0, 1, k)), lerpAngle(yawTo(path[path.length - 2], end, 0.25), 0, k), 'dive', 0.3 * k, { splash: { t0: ct + BYE_WAVE_S + walk, x: end.x, z: end.z + 0.1, size: 1.2 } })
  }
  return P(end.x, end.z, DUCK_Y, 0, 'hidden')
}
