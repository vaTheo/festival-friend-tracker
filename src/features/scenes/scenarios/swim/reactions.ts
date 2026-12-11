// La baignade, clicks (spike scenarios/swim.ts): on land a friend pushes you in (alone: you slip), in
// the water you dive and spit at the nearest friend, in the air you belly flop, a rider tips off.
// Splashed friends shake their heads. Each reaction starts from the pose the earlier ones give at its
// click; a pose is the latest reaction running for that person over the one below it, down to the
// act. The recursion is bounded: at most CLICK_LIMIT recent clicks, and each step looks only at
// earlier reactions.
import { clamp, lerp, lerpAngle, smoothstep, yawTo, type Spot } from '@/domain/motion'
import { current, type Group } from './change'
import { CHEST, DIVE_Y } from './layout'
import { flight, mix, mouth, P, travelAct, type Pose } from './pose'

/** Most recent clicks that still count: older ones cannot matter any more under a burst of clicks. */
export const CLICK_LIMIT = 6
/** Clicks older than this cannot matter any more (longest reaction 3.4 s plus a chain). */
const CLICK_MEMORY_S = 9

/** A click on cast index `index` (-1: nobody in this cast) at scene time `time`. */
export interface IndexedClick {
  index: number
  time: number
}

type Kind = 'push' | 'slip' | 'dive' | 'flop' | 'fallback' | 'drop' | 'shake' | 'pusher'

export interface Reaction {
  who: number
  t0: number
  dur: number
  kind: Kind
  from: Pose
  spot: Spot
  /** Flop: when the underlying flight reaches the water. */
  land: number
  /** Pusher / shake: who to face. */
  towards: Spot
}

/** Ease towards the underlying pose at the end of a reaction (the last part blends, never jumps). */
function settle(from: Pose, under: Pose, w: number): Pose {
  if (w >= 1) return under
  const p = mix(from, under, smoothstep(0, 1, w))
  const gap = Math.hypot(under.x - from.x, under.z - from.z)
  if (w < 0.85) {
    p.act = under.y > from.y + 0.3 ? 'climb' : gap > 0.25 ? travelAct(p.y) : 'tread'
    p.u = w * gap * 9
    p.spray = null
    p.splash = from.splash
    if (gap > 0.25) p.yaw = lerpAngle(from.yaw, yawTo(from, under, 0.3), smoothstep(0, 0.3, w))
  }
  return p
}

/** Chest-deep, facing `yaw`, spitting a fountain towards `side`. */
function spitting(at: Spot, t: number, side: number, extra: Partial<Pose> = {}, yaw = 0): Pose {
  const p = P(at.x, at.z, CHEST + 0.03 * Math.sin(t * 2.6), yaw, 'spit', 0, extra)
  const m = mouth(p)
  p.spray = { kind: 'fountain', x: m.x, y: m.y, z: m.z, x2: side, y2: 0, z2: 0, u: 0 }
  return p
}

/** Pushed or slipped in: windmills (or slips) on the edge, falls, spits, settles back into the act. */
function fallIn(r: Reaction, t: number, under: Pose): Pose {
  const tau = t - r.t0
  const { from: f, spot: W } = r
  const facing = yawTo(f, W, 0.35)
  if (tau < 0.55) {
    const k = tau / 0.55
    return P(lerp(f.x, W.x, 0.12 * k), lerp(f.z, W.z, 0.12 * k), f.y, lerpAngle(f.yaw, facing, smoothstep(0, 0.4, k)), r.kind === 'slip' ? 'slip' : 'windmill', k, { wet: false })
  }
  const start = { x: lerp(f.x, W.x, 0.12), z: lerp(f.z, W.z, 0.12) }
  if (tau < 1.15) return flight(start, W, (tau - 0.55) / 0.6, f.y, CHEST, 0.3, r.kind === 'slip' ? 'fallback' : 'fall', facing)
  const splash = { t0: r.t0 + 1.15, x: W.x, z: W.z, size: 1.5 }
  if (tau < 2.3) return spitting(W, t, W.x < 0 ? 1 : -1, { splash }, lerpAngle(facing, 0, smoothstep(1.15, 1.5, tau)))
  return settle(P(W.x, W.z, CHEST, 0, 'tread', 0, { splash }), under, (tau - 2.3) / 1.1)
}

/** Dives head first, glides under (the top of the head showing), comes up at W and spits at a friend. */
function dive(r: Reaction, t: number, under: Pose): Pose {
  const tau = t - r.t0
  const { from: f, spot: W } = r
  // Tips sideways, the way it will come up: a dive towards the camera pokes out under the stage edge.
  const side = yawTo(f, W, 0.15)
  const s0 = { t0: r.t0, x: f.x, z: f.z, size: 1.1 }
  if (tau < 0.35) return P(f.x, f.z, lerp(f.y, DIVE_Y, tau / 0.35), lerpAngle(f.yaw, side, tau / 0.35), 'dive', tau / 0.35, { splash: s0, lie: f.lie * (1 - tau / 0.35), wet: true })
  if (tau < 0.95) {
    const k = (tau - 0.35) / 0.6
    const x = lerp(f.x, W.x, k)
    const z = lerp(f.z, W.z, k)
    return P(x, z, DIVE_Y, side, 'dive', 1, { splash: s0, ring: { x: x + Math.sin(side) * 0.85, z: z + Math.cos(side) * 0.85, r: 0.2 } })
  }
  const s1 = { t0: r.t0 + 0.95, x: W.x, z: W.z, size: 0.8 }
  if (tau < 1.3) return P(W.x, W.z, lerp(DIVE_Y, CHEST, (tau - 0.95) / 0.35), lerpAngle(side, 0, (tau - 0.95) / 0.35), 'dive', 1 - (tau - 0.95) / 0.35, { splash: s1 })
  if (tau < 2.0) return spitting(W, t, r.towards.x > W.x ? 1 : -1, { splash: s1 })
  return settle(P(W.x, W.z, CHEST, 0, 'tread'), under, (tau - 2.0) / 0.6)
}

/** Belly flop: lands flat ON the water (a flat body under it would poke out under the stage), then rights itself. */
function flop(r: Reaction, t: number, u: Pose): Pose {
  if (t < r.land) return { ...u, y: Math.max(u.y, 0.05), act: 'flop', u: 0, spray: null }
  const splash = { t0: r.land, x: r.spot.x, z: r.spot.z, size: 2.0 }
  if (t < r.land + 0.3) {
    const k = (t - r.land) / 0.3
    return { ...u, y: lerp(0.05, u.y, k), act: 'flop', u: k, spray: null, splash, air: false, wet: false }
  }
  const p = { ...u, splash }
  if (t < r.land + 0.8 && !u.air && u.act !== 'hidden') {
    p.act = 'spit'
    const m = mouth(p)
    p.spray = { kind: 'fountain', x: m.x, y: m.y, z: m.z, x2: 1, y2: 0, z2: 0, u: 0 }
  }
  return p
}

/** Reaction `k` of `list` at t, over the pose the earlier reactions give (bounded: only reactions before k). */
function react(g: Group, list: readonly Reaction[], k: number, t: number): Pose {
  const r = list[k]
  const under = poseAt(g, r.who, t, list, k)
  switch (r.kind) {
    case 'push':
    case 'slip':
      return fallIn(r, t, under)
    case 'dive':
      return dive(r, t, under)
    case 'flop':
      return flop(r, t, under)
    case 'fallback':
    case 'drop': {
      const tau = t - r.t0
      const W = r.spot
      const splash = { t0: r.t0 + 0.6, x: W.x, z: W.z, size: 1.3 }
      if (tau < 0.6) return flight(r.from, W, tau / 0.6, r.from.y, CHEST, 0.25, 'fallback', r.from.yaw)
      if (tau < 1.6) return spitting(W, t, -1, { splash })
      return settle(P(W.x, W.z, CHEST, 0, 'tread', 0, { splash }), under, (tau - 1.6) / 1.0)
    }
    case 'pusher':
      if (under.air || under.act === 'hidden' || under.lie > 0.1) return under
      return { ...under, act: 'push', u: (t - r.t0) / r.dur, yaw: yawTo(under, r.towards, 0.35), spray: null }
    default: {
      // shake: drops fly off the head of a friend who got splashed.
      if (under.air || under.act === 'hidden' || under.lie > 0.3 || g.n < 2) return under
      const m = mouth(under)
      return { ...under, act: 'shake', yaw: lerpAngle(under.yaw, 0, 0.5), spray: { kind: 'shake', x: m.x, y: m.y + 0.15, z: m.z, x2: 0, y2: 0, z2: 0, u: 0 } }
    }
  }
}

/** Person i at t: the latest reaction among the first `upto` running for i, else the act and change. */
export function poseAt(g: Group, i: number, t: number, list: readonly Reaction[], upto: number): Pose {
  for (let k = upto - 1; k >= 0; k--) {
    const r = list[k]
    if (r.who === i && r.t0 <= t && t < r.t0 + r.dur) return react(g, list, k, t)
  }
  return current(g, i, t)
}

/** Everybody but i at t, as the reactions so far give them. */
function others(g: Group, i: number, t: number, list: readonly Reaction[], upto: number): { j: number; p: Pose }[] {
  const found: { j: number; p: Pose }[] = []
  for (let j = 0; j < g.n; j++) if (j !== i) found.push({ j, p: poseAt(g, j, t, list, upto) })
  return found
}

/** Reactions from the clicks (oldest first) up to `time`, each from the pose the earlier ones give at its click. */
export function reactionsAt(g: Group, clicks: readonly IndexedClick[], time: number): Reaction[] {
  const list: Reaction[] = []
  const recent = clicks.filter((c) => c.index >= 0 && c.index < g.n && c.time <= time && time - c.time < CLICK_MEMORY_S).slice(-CLICK_LIMIT)
  for (const c of recent) {
    const from = poseAt(g, c.index, c.time, list, list.length)
    if (from.act === 'hidden') continue
    const r: Reaction = { who: c.index, t0: c.time, dur: 0, kind: 'push', from, spot: from, land: 0, towards: from }
    if (from.air) list.push(flopOf(g, r, list))
    else if (from.act === 'ride') list.push({ ...r, kind: 'fallback', dur: 2.6, spot: { x: from.x - 0.25, z: Math.max(0.05, from.z - 0.42) } })
    else if (from.wet || from.lie > 0.3) diveOf(g, r, list)
    else pushOf(g, r, list)
  }
  return list
}

/** Belly flop: find when the flight below reaches the water. */
function flopOf(g: Group, r: Reaction, list: readonly Reaction[]): Reaction {
  for (let k = 1; k <= 30; k++) {
    const p = poseAt(g, r.who, r.t0 + k * 0.05, list, list.length)
    if (!p.air) return { ...r, kind: 'flop', land: r.t0 + k * 0.05, spot: p, dur: k * 0.05 + 0.8 }
  }
  return { ...r, kind: 'flop', land: r.t0 + 0.3, dur: 1.1 }
}

/** In the water: dives, comes up next to a friend and spits at it (that friend shakes its head); none near: spits ahead. */
function diveOf(g: Group, r: Reaction, list: Reaction[]) {
  const { L, bounds } = g
  const from = r.from
  const dx = (from.x < L.ring.x ? 1 : -1) * 0.9 * L.k
  let W = { x: clamp(from.x + dx, bounds.left + 0.3, bounds.right - 0.3), z: from.z }
  const ts = r.t0 + 1.0
  const friend = others(g, r.who, ts, list, list.length)
    .filter((o) => !o.p.air && o.p.act !== 'hidden' && o.p.act !== 'ride' && Math.abs(o.p.x - W.x) < 1.3 && Math.abs(o.p.z - W.z) < 1.2)
    .sort((a, b) => Math.abs(a.p.x - W.x) - Math.abs(b.p.x - W.x))[0]
  // Never comes up inside the friend: stops a head's width short of it.
  if (friend && Math.abs(friend.p.x - W.x) < 0.65) W = { x: friend.p.x - Math.sign(dx) * 0.65, z: W.z }
  list.push({ ...r, kind: 'dive', dur: 2.6, spot: W, towards: friend ? friend.p : { x: W.x + dx, z: W.z } })
  if (friend) list.push({ ...r, who: friend.j, t0: ts + 0.1, kind: 'shake', dur: 1.0, from: friend.p, towards: W })
  if (from.act !== 'carry') return
  // The one on its shoulders drops in.
  for (const o of others(g, r.who, r.t0, list, list.length - (friend ? 2 : 1))) {
    if (o.p.act === 'ride' && Math.abs(o.p.x - from.x) < 0.4) list.push({ ...r, who: o.j, from: o.p, kind: 'drop', dur: 2.6, spot: { x: o.p.x + 0.55, z: o.p.z - 0.3 } })
  }
}

/** On land: the nearest friend on dry land pushes (alone: a slip); the nearest two in the splash shake. */
function pushOf(g: Group, r: Reaction, list: Reaction[]) {
  const { L } = g
  const from = r.from
  const onDeck = from.y > 0.1
  const W = onDeck ? { x: from.x + L.normal.x * 0.6, z: from.z + L.normal.z * 0.6 } : from.z < -0.3 ? { x: from.x, z: 0.2 } : { x: from.x, z: Math.max(0.15, from.z + 0.45) }
  list.push({ ...r, kind: g.n === 1 ? 'slip' : 'push', dur: 3.4, spot: W })
  const near = (p: Pose) => Math.hypot(p.x - from.x, p.z - from.z)
  const pusher = others(g, r.who, r.t0, list, list.length - 1)
    .filter((o) => !o.p.wet && !o.p.air && near(o.p) < 1.4)
    .sort((a, b) => near(a.p) - near(b.p))[0]
  if (pusher) list.push({ ...r, who: pusher.j, kind: 'pusher', dur: 0.7, from: pusher.p, towards: from })
  const ts = r.t0 + 1.15
  const splashed = others(g, r.who, ts, list, list.length)
    .filter((o) => !o.p.air && o.p.act !== 'hidden' && Math.abs(o.p.x - W.x) + Math.abs(o.p.z - W.z) * 0.5 < 1.9)
    .sort((a, b) => Math.abs(a.p.x - W.x) - Math.abs(b.p.x - W.x))
    .slice(0, 2)
  for (const o of splashed) list.push({ ...r, who: o.j, t0: ts, kind: 'shake', dur: 1.2, from: o.p, towards: W })
}
