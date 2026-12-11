// La récré, a click (spike scenarios/games.ts). In a group the clicked one hops under a "!" and is
// "it": the nearest friend flees and dodges, and is tagged after 3 s (a heart); the others jump on a
// free mushroom near them and taunt, or run to their side of the field in three rows and clap; then
// everyone walks back to the game. Alone: a "!", a look round under a "?", a tight tail chase, a
// shake, a flop on the back with legs kicking, then a wave. The frisbee drops and the limbo pole
// lies on the ground during the chase. Pure in (start frame, time since the click).
import { angleTo, clamp, easeInOut, lerp, mixSpot, seg, TAU, yawTo, type Spot } from '@/domain/motion'
import { camSide, type Character } from '@/features/scenes/engine/scenario'
import { flop, kick, perchAct, travel, type Act, type End, type Frame } from './acts'
import { shroomFoot, spreadX, type Layout } from './layout'

/** A click on cast index `index` at scene time `time`. */
export interface IndexedClick {
  index: number
  time: number
}

/** Seconds into a click: the hop, the tag, the end of the laugh, the end of the walk back. */
export const CLICK = { surprise: 0.35, tag: 3.0, laugh: 3.9, total: 5.1 }
/** Alone, the click reaction walks back to the game from here (after the flop). */
export const ALONE_BACK = 4.5
/** Depth rows of the friends who run away (they never heap). */
const FLEE_ROWS = [-0.6, 0.45, -0.1]

/** The reaction `s` s after a click on `k`, from the frame `start` at the click; `base` is the game now. */
export function clickFrame(L: Layout, k: number, start: Frame, s: number, base: Frame, time: number): Frame {
  const m = start.acts.length
  // Who stood on a mushroom starts from the ground in front of it.
  const S0 = start.acts.map((a) => ({ x: a.x, z: a.y ? a.z + 0.24 : a.z }))
  const marks: Frame['marks'] = []
  const { acts, ends } = m === 1 ? alone(L, S0[0], s, time, marks) : chase(L, k, S0, s, time, marks)
  // Who was on a mushroom when clicked jumps down first.
  for (let i = 0; i < m; i++) {
    const y0 = start.acts[i].y ?? 0
    if (y0 > 0 && s < 0.3) acts[i] = { x: start.acts[i].x, z: lerp(start.acts[i].z, S0[i].z, s / 0.3), yaw: 0, y: y0 * (1 - s / 0.3), pose: (c) => c.hop(s / 0.3, 0.2).armsOut(1) }
  }
  // Walk back to the game.
  const backFrom = m === 1 ? ALONE_BACK : CLICK.laugh
  if (s >= backFrom) {
    const u = (s - backFrom) / (CLICK.total - backFrom)
    for (let i = 0; i < m; i++) {
      const a = travel(ends[i], base.acts[i], u, time, false)
      acts[i] = a.moving ? a : { ...base.acts[i], x: a.x, z: a.z }
    }
  }
  // Props: the frisbee drops where it was, the pole lies on the ground; both come back at the end.
  const out: Frame = { acts, marks }
  const back = clamp((s - (CLICK.total - 0.35)) / 0.35)
  const sf = start.frisbee
  if (sf) {
    const g = groundUnder(sf.a, S0)
    out.frisbee = back > 0 && base.frisbee ? { a: g, b: { from: base.frisbee.a, to: base.frisbee.b, u: base.frisbee.u }, u: back, h: 0.1, spin: false } : { a: g, b: g, u: 0, h: 0, spin: false }
  }
  const sp = start.pole
  if (sp && base.pole) {
    const ga = groundUnder(sp.a, S0)
    const gb = groundUnder(sp.b, S0)
    out.pole = back > 0 ? { a: { from: ga, to: base.pole.a, u: back }, b: { from: gb, to: base.pole.b, u: back } } : { a: ga, b: gb }
  }
  return out
}

function groundUnder(e: End, spots: readonly Spot[]): End {
  if ('i' in e) return { p: [spots[e.i].x + 0.2, 0.03, spots[e.i].z + 0.3] }
  if ('p' in e) return { p: [e.p[0], 0.03, e.p[2]] }
  return groundUnder(e.u < 0.5 ? e.from : e.to, spots)
}

// ---------------------------------------------------------------- alone: "it" with nobody to chase

/** The tight double loop of the tail chase, at u (0..1). */
function tailLoop(cx: number, z: number, rx: number, u: number): Spot {
  return { x: cx + rx * Math.sin(u * TAU * 2), z: z + 0.3 * (1 - Math.cos(u * TAU * 2)) * 0.5 }
}

/** Alone: looks around, chases its own tail, gets dizzy and flops on its back, legs kicking; then waves. */
function alone(L: Layout, p: Spot, s: number, time: number, marks: Frame['marks']): { acts: Act[]; ends: Spot[] } {
  const rx = Math.min(0.55, Math.max(0, L.hw - 0.1))
  const cx = clamp(p.x, L.x0 + rx + 0.1, L.x1 - rx - 0.1)
  const end = tailLoop(cx, p.z, rx, 1)
  let act: Act
  if (s < CLICK.surprise) {
    act = { ...p, yaw: 0, pose: (c) => c.hop(s / CLICK.surprise, 0.35).armsUp(1) }
    marks.push({ kind: '!', i: 0 })
  } else if (s < 1.2) {
    const look = 0.6 * Math.sin((s - 0.35) * 9)
    act = {
      ...p,
      yaw: 1.5 * look,
      pose: (c) => {
        c.armsOut(0.5)
        c.head.rotation.y = look
      },
    }
    marks.push({ kind: '?', i: 0 })
  } else if (s < 1.5) act = travel(p, tailLoop(cx, p.z, rx, 0), (s - 1.2) / 0.3, time)
  else if (s < 2.9) {
    const u = (s - 1.5) / 1.4
    const a = tailLoop(cx, p.z, rx, u)
    const b = tailLoop(cx, p.z, rx, u + 0.02)
    const y = angleTo(a.x, a.z, b.x, b.z) * 0.8
    act = { ...a, yaw: y, moving: true, pose: (c) => c.walk(time * 20, 1).lean(0.35).reach(camSide(y), 1) }
  } else if (s < 3.15) {
    act = { ...end, yaw: 0, pose: (c) => c.tilt(0.3 * Math.sin(s * 30)).armsUp(1) }
    marks.push({ kind: '!', i: 0 })
  } else if (s < 4.3) {
    const u = seg(3.15, 3.4, s)
    act = { ...end, yaw: 1.45, pose: (c) => flat(c, s, u, time) }
    if (s > 3.4) marks.push({ kind: '?', i: 0 })
  } else act = { ...end, yaw: 0, pose: (c) => c.wave(time, 'R').bounce(time, 1.6, 0.8) }
  return { acts: [act], ends: [end] }
}

/** Alone, after the tail chase: flops on its back, kicks, gets up. */
function flat(c: Character, s: number, u: number, time: number) {
  flop(c, s < 4.05 ? u : 1 - (s - 4.05) / 0.25)
  if (s > 3.4 && s < 4.05) kick(c, time, 12, 0.5)
}

// ---------------------------------------------------------------- a group: chase, perches, runners

interface Chase {
  L: Layout
  k: number
  j: number
  S0: Spot[]
  F: Spot
  D: Spot
  off: number
  perch: number[]
  fleeTo: Map<number, Spot>
}

/** The fleeing friend: runs away, then dodges back across. */
function jPath(C: Chase, t: number): Spot {
  return t < 1.4 ? mixSpot(C.S0[C.j], C.F, easeInOut(seg(0.25, 1.4, t))) : mixSpot(C.F, C.D, easeInOut(seg(1.4, 2.8, t)))
}

/** "It": closes in on the fleeing friend, the tag lands at CLICK.tag. */
function kPath(C: Chase, t: number): Spot {
  const tj = jPath(C, t)
  const u = easeInOut(seg(CLICK.surprise, CLICK.tag, t))
  // The tag distance eases in as the dodge starts (the spike's step at 2 s made "it" jump).
  return { x: lerp(C.S0[C.k].x, tj.x + C.off * seg(1.7, 2.3, t) * u, u), z: lerp(C.S0[C.k].z, tj.z + 0.05, u) }
}

function pos(C: Chase, i: number, t: number): Spot {
  if (i === C.k) return kPath(C, t)
  if (i === C.j) return jPath(C, t)
  if (C.perch[i] >= 0) return t < 1.0 ? mixSpot(C.S0[i], shroomFoot(C.L, C.perch[i]), easeInOut(seg(0.25, 1.0, t))) : shroomFoot(C.L, C.perch[i])
  return mixSpot(C.S0[i], C.fleeTo.get(i) ?? C.S0[i], easeInOut(seg(0.25, 1.1, t)))
}

/** Side of "it" friend i runs to (a tie alternates). */
function away(S0: readonly Spot[], k: number, i: number): 1 | -1 {
  if (S0[i].x === S0[k].x) return i % 2 ? 1 : -1
  return S0[i].x > S0[k].x ? 1 : -1
}

/** The nearest friend flees and is chased along a fixed curve; the others perch on a free mushroom or flee. */
function planChase(L: Layout, k: number, S0: Spot[]): Chase {
  let j = -1
  let best = Infinity
  S0.forEach((p, i) => {
    const d = Math.hypot(p.x - S0[k].x, p.z - S0[k].z)
    if (i !== k && d < best) {
      best = d
      j = i
    }
  })
  const lo = L.x0 + Math.min(0.2, L.hw / 4)
  const hi = L.x1 - Math.min(0.2, L.hw / 4)
  const dirJ = away(S0, k, j)
  const F: Spot = { x: clamp(S0[j].x + dirJ * 2.0, lo, hi), z: S0[j].z }
  const D: Spot = { x: clamp(F.x - dirJ * 1.1, lo, hi), z: S0[j].z > 0 ? -0.55 : 0.45 }
  // Perches: nearest bystanders first, each takes a free mushroom within reach.
  const perch = new Array<number>(S0.length).fill(-1)
  const used = new Set<number>()
  const others = S0.map((_, i) => i).filter((i) => i !== k && i !== j)
  for (const i of others.slice().sort((a, b) => Math.abs(S0[a].x - S0[k].x) - Math.abs(S0[b].x - S0[k].x))) {
    const q = reachable(L, S0[i].x, used)
    if (q >= 0) {
      perch[i] = q
      used.add(q)
    }
  }
  // Runners: spread over their whole side of the field (away from "it"), in three depth rows.
  const fleeTo = new Map<number, Spot>()
  for (const side of [-1, 1]) {
    const group = others.filter((i) => perch[i] < 0 && away(S0, k, i) === side).sort((a, b) => S0[a].x - S0[b].x)
    if (!group.length) continue
    let from = side < 0 ? lo : S0[k].x + 1.3
    let to = side < 0 ? S0[k].x - 1.3 : hi
    if (to - from < 0.45 * group.length) {
      from = side < 0 ? lo : L.mid
      to = side < 0 ? L.mid : hi
    }
    const fx = spreadX(
      group.map((_, q) => lerp(from, to, (q + 0.5) / group.length)),
      lo,
      hi,
      0.4,
    )
    group.forEach((i, q) => fleeTo.set(i, { x: fx[q], z: FLEE_ROWS[q % 3] }))
  }
  return { L, k, j, S0, F, D, off: D.x > F.x ? -0.42 : 0.42, perch, fleeTo }
}

/** The nearest free mushroom within 2.4 of x (-1: none). */
function reachable(L: Layout, x: number, used: ReadonlySet<number>): number {
  let best = -1
  L.shrooms.forEach((sx, q) => {
    if (used.has(q) || Math.abs(sx - x) > 2.4) return
    if (best < 0 || Math.abs(sx - x) < Math.abs(L.shrooms[best] - x)) best = q
  })
  return best
}

function chase(L: Layout, k: number, S0: Spot[], s: number, time: number, marks: Frame['marks']): { acts: Act[]; ends: Spot[] } {
  const C = planChase(L, k, S0)
  const t = Math.min(s, CLICK.laugh)
  const kp = kPath(C, t)
  const jp = jPath(C, t)
  const acts = S0.map((_, i): Act => {
    if (C.perch[i] >= 0) return perchAct(L, C.perch[i], S0[i], t, 0.25, 1.0, CLICK.laugh, kp, time, i)
    const p = pos(C, i, t)
    const q = pos(C, i, t + 0.06)
    const moving = s < CLICK.tag && Math.hypot(q.x - p.x, q.z - p.z) > 0.01
    const vy = angleTo(p.x, p.z, q.x, q.z) * 0.8
    if (i === k) return it(p, jp, vy, moving, s, time)
    if (i === C.j) return tagged(p, kp, vy, moving, s, time)
    if (moving) return { ...p, yaw: vy, moving, pose: (c) => c.walk(time * 16, 1).lean(0.2).armsUp(0.4) }
    const y = yawTo(p, kp, 0.35)
    return { ...p, yaw: y, pose: (c) => c.clap(time + i * 0.1, 1.8).bounce(time, 1.6, 0.8) }
  })
  if (s < CLICK.tag) marks.push({ kind: '!', i: k })
  if (s >= CLICK.tag && s < CLICK.laugh) marks.push({ kind: 'heart', i: C.j })
  return { acts, ends: S0.map((_, i) => pos(C, i, CLICK.laugh)) }
}

/** The clicked one: hops, chases with an arm out, tags, then laughs and bounces. */
function it(p: Spot, jp: Spot, vy: number, moving: boolean, s: number, time: number): Act {
  if (s < CLICK.surprise) return { ...p, yaw: 0, pose: (c) => c.hop(s / CLICK.surprise, 0.3).armsUp(1) }
  if (s < CLICK.tag - 0.25) return { ...p, yaw: vy, moving, pose: (c) => c.walk(time * 18, 1).lean(0.3).reach(camSide(vy), 0.8) }
  const y = yawTo(p, jp, 0.3)
  return { ...p, yaw: y, pose: (c) => (s < CLICK.tag + 0.15 ? c.reach(camSide(y), 1) : c.bounce(time, 2.4, 1.2).armsUp(0.7 + 0.3 * Math.sin(time * 14))) }
}

/** The fleeing friend: runs looking back, squashes at the tag, then laughs. */
function tagged(p: Spot, kp: Spot, vy: number, moving: boolean, s: number, time: number): Act {
  if (moving) return { ...p, yaw: vy, moving, pose: (c) => c.walk(time * 18, 1).lean(0.3).armsUp(0.5).lookAt(kp.x, kp.z) }
  const y = yawTo(p, kp, 0.3)
  return { ...p, yaw: y, pose: (c) => (s >= CLICK.tag && s < CLICK.tag + 0.3 ? c.squash(0.25).armsOut(1) : c.bounce(time, 2.4, 1.2).armsUp(0.7 + 0.3 * Math.sin(time * 14 + 1))) }
}
