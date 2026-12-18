// Le festival vivant, clicks (spike scenarios/living-festival.ts): with friends, the clicked one
// points at its nearest free friend, they meet, twirl under a heart and walk back; alone, a cartwheel.
// The latest click wins: a click on someone already in a reaction cuts it and starts FROM WHERE
// THEY ARE (no snap); whoever else was in the cut reaction walks back. Clicks are kept across a cast
// change: one older than the change plays with the group of then. Pure: (clicks, time) -> poses.
import { clamp, easeInOut, lerp, seg, TAU, wrap, type Spot, type TimedClick } from '@/domain/motion'
import { STRIDE } from '@/features/scenes/engine/kit'
import { camSide } from '@/features/scenes/engine/scenario'
import type { Director } from './director'
import { handsBusy } from './hands'
import { ell, type Marks } from './layout'
import { bump, HALF, partly, stand, walking, yawAt, type Pose } from './pose'

/** Click reactions: twirl of a pair, cartwheel alone. */
const PAIR_S = 4.2
const SOLO_S = 3.9
/** A friend cut out of a reaction by a newer click walks back in this time. */
const BACK_S = 1.3
/** Half-width of the twirl's ellipse (world). */
const TWIRL_RX = 0.42

type ReactionKind = 'solo' | 'pair' | 'back'

export interface Reaction {
  kind: ReactionKind
  a: number
  b: number
  t: number
  dur: number
  /** Start poses of participants taken out of an earlier reaction (latest click wins, no snap). */
  from: Map<number, Pose>
}

/** What a click needs to know about the last cast change (clicks are kept across changes). */
export interface ClickWorld {
  /** Scene time of the change (-Infinity without one). */
  tc: number
  /** Group size before the change. */
  prevN: number
  /** True for a cast index who joined at the change (not there for an older click). */
  isNew: readonly boolean[]
}

interface Ctx {
  director: Director
  L: Marks
  out: Reaction[]
}

/** The reaction holding cast index `j` at `t` (the latest one), or null. */
function holding(out: readonly Reaction[], j: number, t: number): Reaction | null {
  for (let k = out.length - 1; k >= 0; k--) {
    const r = out[k]
    if ((r.a === j || r.b === j) && t >= r.t && t < r.t + r.dur) return r
  }
  return null
}

function poseAt(x: Ctx, j: number, t: number): Pose {
  const r = holding(x.out, j, t)
  return r ? reactionPose(j, r, t, x.director, x.L) : x.director.base(j, t)
}

/** Partner of a click on `q`: the nearest friend who is free, else the nearest one at all; -1 alone. */
function partnerOf(x: Ctx, q: number, time: number, n: number, before: boolean, world: ClickWorld): number {
  let best = -1
  let bestD = Infinity
  let bestFree = false
  const me = poseAt(x, q, time)
  for (let j = 0; j < n; j++) {
    if (j === q || (before && world.isNew[j])) continue
    const free = holding(x.out, j, time) === null
    const p = poseAt(x, j, time)
    const d = Math.hypot(p.x - me.x, (p.z - me.z) * 1.5)
    if ((free && !bestFree) || (free === bestFree && d < bestD)) {
      bestD = d
      best = j
      bestFree = free
    }
  }
  return best
}

/** The reactions of `clicks` (oldest first) up to `time`; `ids` turns person ids into cast indices. */
export function reactions(clicks: readonly TimedClick[], ids: readonly string[], time: number, director: Director, L: Marks, world: ClickWorld): Reaction[] {
  const x: Ctx = { director, L, out: [] }
  const n = ids.length
  for (const click of clicks) {
    if (click.time > time) break
    const q = ids.indexOf(click.id)
    if (q < 0) continue
    const before = click.time < world.tc
    if (before && world.isNew[q]) continue
    const nAt = before ? world.prevN : n
    const best = nAt > 1 ? partnerOf(x, q, click.time, n, before, world) : -1
    const from = new Map<number, Pose>()
    const cut: Reaction[] = []
    for (const j of [q, best]) {
      const r = j >= 0 ? holding(x.out, j, click.time) : null
      if (!r) continue
      from.set(j, reactionPose(j, r, click.time, director, L))
      if (!cut.includes(r)) cut.push(r)
    }
    for (const r of cut) {
      for (const j of [r.a, r.b]) {
        if (j >= 0 && j !== q && j !== best) x.out.push({ kind: 'back', a: j, b: -1, t: click.time, dur: BACK_S, from: new Map([[j, reactionPose(j, r, click.time, director, L)]]) })
      }
      r.dur = click.time - r.t
    }
    if (best < 0) x.out.push({ kind: 'solo', a: q, b: -1, t: click.time, dur: SOLO_S, from })
    else x.out.push({ kind: 'pair', a: q, b: best, t: click.time, dur: PAIR_S, from })
  }
  return x.out
}

/** The reaction acting on cast index `i` at `time` (the latest one), or null. */
export function activeReaction(rs: readonly Reaction[], i: number, time: number): Reaction | null {
  for (let k = rs.length - 1; k >= 0; k--) {
    const r = rs[k]
    if ((r.a === i || r.b === i) && time < r.t + r.dur) return r
  }
  return null
}

/** Alone: cartwheel towards the side with room, "ta-da", dizzy, walk back. */
function cartwheel(q: number, start: Pose, s: number, t: number, director: Director, L: Marks): Pose {
  const dir = start.x > (L.left + L.right) / 2 ? -1 : 1
  // Towards the middle; on the smallest stages it stops at the edge.
  const end = { x: clamp(start.x + dir * 1.5, L.left, L.right), z: start.z }
  const travel = end.x - start.x
  if (s < 0.3) return partly(start, 1 - seg(0, 0.3, s), true, (c) => c.squash(0.2))
  if (s < 1.5) {
    const k = easeInOut(seg(0.3, 1.5, s))
    const a = -dir * TAU * k
    const h = 0.62
    // The wheel's swing (h sin a) is clamped too: on a 90 px stage it would carry the feet off the edge.
    const wheel = stand(clamp(start.x + travel * k + h * Math.sin(a), L.left, L.right), start.z, 0, (c) => {
      c.root.rotation.z = a
      c.armsUp(1)
      c.legL.rotation.z = -0.6
      c.legR.rotation.z = 0.6
    })
    return { ...wheel, y: h - h * Math.cos(a) }
  }
  if (s < 2.1)
    return stand(end.x, end.z, 0, (c, fx) => {
      c.armsUp(1).squash(0.1 * bump(1.5, 1.8, s))
      fx.markOver(c, 'heart')
    })
  if (s < 2.9)
    return stand(end.x - dir * 0.2 * seg(2.1, 2.9, s), end.z, Math.sin(s * 7) * 0.6, (c, fx) => {
      c.root.rotation.z = Math.sin(s * 9) * 0.18
      c.tilt(Math.sin(s * 6) * 0.4)
      c.armsOut(0.6)
      fx.markOver(c, '?')
    })
  const back = director.base(q, t)
  if (s < SOLO_S - 0.4) return walking({ x: end.x - dir * 0.2, z: end.z }, back, seg(2.9, SOLO_S - 0.4, s))
  return partly(back, seg(SOLO_S - 0.4, SOLO_S, s), false)
}

/** A pair: point ("!") or tilt, meet, twirl one and a half turns under a heart, walk back. */
function twirl(q: number, r: Reaction, start: Pose, s: number, t: number, director: Director, L: Marks): Pose {
  const other = q === r.a ? r.b : r.a
  const o0 = r.from.get(other) ?? director.base(other, r.t)
  // The twirl's ellipse stays on stage.
  const m = { x: clamp((start.x + o0.x) / 2, L.left + TWIRL_RX, L.right - TWIRL_RX), z: clamp((start.z + o0.z) / 2, -0.7, 0.5) }
  const sideSign = start.x <= o0.x ? -1 : 1
  const meet = { x: m.x + sideSign * TWIRL_RX, z: m.z }
  const clicked = q === r.a
  if (s < 0.5) {
    const getUp = seg(0, 0.5, s)
    const yaw = yawAt(start.x, start.z, o0.x, o0.z, 0.3)
    const p = partly(start, 1 - getUp, true, (c, fx) => {
      if (clicked) {
        c.reach(camSide(yaw), 1)
        fx.markOver(c, '!')
      } else c.tilt(0.3)
    })
    return { ...p, yaw: lerp(start.yaw, yaw, getUp), y: p.y + (start.y > 0.2 ? 0.3 * Math.sin(Math.PI * getUp) : 0) }
  }
  if (s < 1.3) return walking(start, meet, seg(0.5, 1.3, s), false, (c) => (clicked ? c.reach(camSide(c.root.rotation.y), 0.8) : undefined))
  const a0 = sideSign < 0 ? -HALF : HALF
  const tw = TAU * 1.5 * easeInOut(seg(1.3, 3.1, s))
  if (s < 3.1) {
    const p = ring(m, a0 + tw)
    return stand(p.x, p.z, yawAt(p.x, p.z, m.x, m.z, 0.2), (c, fx) => {
      handsBusy(c.reach('L', 0.85).reach('R', 0.85), 'twirl').lean(-0.35).walk(tw * 0.42 * STRIDE, 0.6).hop(wrap((s - 1.3) / 0.6, 1), 0.15)
      if (clicked && s > 2.0) fx.mark('heart', m.x, 1.9, m.z)
    })
  }
  const back = director.base(q, t)
  if (s < PAIR_S - 0.45) return walking(ring(m, a0 + TAU * 1.5), back, seg(3.1, PAIR_S - 0.45, s))
  return partly(back, seg(PAIR_S - 0.45, PAIR_S, s), false)
}

/** The twirl's small ellipse round the meeting point. */
const ring = (m: Spot, angle: number) => ell(m.x, m.z, TWIRL_RX, 0.25, angle)

/** Pose of cast index q inside reaction r at time t (pure, from the director at the click's time). */
export function reactionPose(q: number, r: Reaction, t: number, director: Director, L: Marks): Pose {
  const s = t - r.t
  const start = r.from.get(q) ?? director.base(q, r.t)
  if (r.kind === 'back') {
    // Cut out of a reaction by a newer click: settle, then walk back to the act.
    const back = director.base(q, t)
    if (s < 0.3) return partly(start, 1 - seg(0, 0.3, s), true)
    if (s < BACK_S - 0.3) return walking(start, back, seg(0.3, BACK_S - 0.3, s))
    return partly(back, seg(BACK_S - 0.3, BACK_S, s), false)
  }
  if (r.kind === 'solo') return cartwheel(q, start, s, t, director, L)
  return twirl(q, r, start, s, t, director, L)
}
