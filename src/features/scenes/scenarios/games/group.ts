// La récré, six friends and more (spike scenarios/games.ts): "1, 2, 3, soleil" (the caller counts
// against the tree at the back, the others sneak in from the left in staggered rows and freeze in
// silly poses; a wobbler is sent back; the leader taps the caller), then limbo under a white pole
// held by two (the second round lower, one falls flat), joined by a walk; roles change every loop.
// Without room for soleil, limbo only. On a wide stage soleil is at the left end, limbo at the right.
import { clamp, easeInOut, lerp, wrap, yawTo, type Spot } from '@/domain/motion'
import type { Rng } from '@/domain/seed'
import { camSide, type Character } from '@/features/scenes/engine/scenario'
import { flop, kick, statue, travel, type Act, type Frame, type Plan, type Pose } from './acts'
import { shiftL, type Layout } from './layout'

/** Soleil: rounds, the counting part of a round, a round, the final tap. */
const ROUNDS = 4
const CALL = 2.0
const ROUND = 4.1
const FINAL = 2.6
const SOLEIL_S = ROUNDS * ROUND + FINAL
/** Limbo: seconds between two passes, one pass, the pass of the one who falls. */
const SL = 1.05
const PD = 2.9
const PD_FALL = 3.8

interface Big {
  L: Layout
  n: number
  base: number[]
  walkS: number
  // soleil
  m: number
  rowsN: number
  zs: number[]
  caller: Spot
  startX: number[]
  /** wob[r]: the sneaker slot spotted moving in round r (-1: none). */
  wob: number[]
  /** B[r][j]: x of sneaker slot j after round r. */
  B: number[][]
  leader: number
  kinds: number[]
  // limbo
  pw: number
  lane: number
  waits: Spot[]
  faller: number
  roundL: [number, number]
  limboS: number
  entry: Spot
  exit: Spot
  phases: number[]
  cycle: number
}

/** 6+ people: "1, 2, 3, soleil" along x, then limbo under a pole held by two (limbo only without room). */
export function groupPlan(L: Layout, n: number, rng: Rng): Plan {
  const base = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[base[i], base[j]] = [base[j], base[i]]
  }
  // Wide stage: soleil at the left end, limbo at the right end; the walk between crosses the stage.
  const LS = shiftL(L, -L.shift)
  const LL = shiftL(L, L.shift)
  // ---- soleil
  const m = n - 1
  const rowsN = m <= 6 ? 2 : 3
  const zs = rowsN === 2 ? [-0.5, 0.45] : [-0.75, -0.15, 0.5]
  // The caller counts with its back to everyone, against the tree at the back.
  const caller: Spot = { x: L.callTree.x, z: -0.92 }
  const startX = Array.from({ length: m }, (_, j) => LS.x0 + 0.25 + j * Math.min(0.7, (LS.hw * 2 - 1.6) / Math.max(1, m)))
  const goal = caller.x - 0.75
  // Staggered rows are only ~5 px apart on screen: the gap along x is what keeps heads apart.
  const GAP = clamp((goal - startX[0]) / Math.max(1, m - 1), 0.36, 0.78)
  // Wobblers of rounds 1 and 2 go back to the start.
  const wob = [-1, Math.floor(rng() * m), -1, -1]
  wob[2] = (wob[1] + 1 + Math.floor(rng() * (m - 1))) % m
  const B: number[][] = []
  for (let r = 0; r < ROUNDS; r++) {
    const row: number[] = []
    for (let j = 0; j < m; j++) {
      const prev = r === 0 ? startX[j] : B[r - 1][j]
      if (r > 0 && wob[r - 1] === j) {
        row.push(startX[j])
        continue
      }
      const left = goal - (j % rowsN) * 0.2 - prev
      row.push(prev + Math.max(0, left / (ROUNDS - r)) * (0.55 + 0.6 * rng()))
    }
    // Staggered: any two sneakers keep GAP apart in x.
    const order = row.map((x, j) => ({ x, j })).sort((a, b) => b.x - a.x)
    for (let q = 1; q < order.length; q++) order[q].x = Math.min(order[q].x, order[q - 1].x - GAP)
    const lack = startX[0] - order[order.length - 1].x
    if (lack > 0) for (const o of order) o.x = Math.min(o.x + lack, goal)
    for (let q = order.length - 2; q >= 0; q--) order[q].x = Math.max(order[q].x, order[q + 1].x + GAP)
    for (const o of order) row[o.j] = o.x
    B.push(row)
  }
  const leader = B[ROUNDS - 1].reduce((best, x, j) => (x > B[ROUNDS - 1][best] ? j : best), 0)
  const kinds = Array.from({ length: m }, () => Math.floor(rng() * 4))
  // ---- limbo
  const pw = L.roomy ? 1.3 : Math.min(0.9, L.hw * 0.45)
  const dm = n - 2
  const lane = LL.mid
  const faller = Math.floor(rng() * dm)
  const roundL: [number, number] = [0.6 + (dm - 1) * SL + PD + 0.3, 0.6 + (dm - 1) * SL + PD_FALL + 0.3]
  const limboS = roundL[0] + roundL[1]
  const walkS = 1.8 + L.shift / 3.2
  const phases = L.roomy ? [SOLEIL_S, walkS, limboS, walkS] : [limboS, walkS]
  const G: Big = {
    L,
    n,
    base,
    walkS,
    m,
    rowsN,
    zs,
    caller,
    startX,
    wob,
    B,
    leader,
    kinds,
    pw,
    lane,
    waits: queue(LL, lane, pw, dm),
    faller,
    roundL,
    limboS,
    entry: { x: lane, z: -0.95 },
    exit: { x: lane, z: 0.62 },
    phases,
    cycle: phases.reduce((a, b) => a + b, 0),
  }
  return { frame: (time) => groupFrame(G, time) }
}

/** Queues at both sides of the limbo holders (staggered rows); only when that is full, behind the lane. */
function queue(LL: Layout, lane: number, pw: number, dm: number): Spot[] {
  const out: Spot[] = []
  const rows = [
    { z: -0.75, gap: pw + 0.5, cost: 0 },
    { z: 0.45, gap: pw + 0.5, cost: 0.3 },
    { z: -0.15, gap: pw + 0.5, cost: 0.6 },
    { z: -0.95, gap: 0.45, cost: 20 },
  ]
  for (let spacing = 0.8; out.length < dm && spacing > 0.3; spacing -= 0.06) {
    out.length = 0
    const cands: (Spot & { d: number })[] = []
    rows.forEach((row, ri) => {
      const off = ri % 2 ? spacing / 2 : 0
      for (let x = row.gap + off; lane + x <= LL.x1 + 0.05; x += spacing) {
        if (row.cost > 10 && x > pw + 0.3) break
        cands.push({ x: lane + x, z: row.z, d: x + row.cost }, { x: lane - x, z: row.z, d: x + row.cost + 0.01 })
      }
    })
    cands.sort((a, b) => a.d - b.d)
    for (const c of cands.slice(0, dm)) out.push({ x: c.x, z: c.z })
  }
  return out
}

/** Roles of loop `loop`: rl[0] is the caller (and a limbo dancer), rl[1] and rl[2] hold the pole. */
const roles = (G: Big, loop: number) => G.base.map((_, k) => G.base[(k + loop * 3) % G.n])

function groupFrame(G: Big, time: number): Frame {
  const loop = Math.floor(time / G.cycle)
  const s = time - loop * G.cycle
  const rl = roles(G, loop)
  const next = roles(G, loop + 1)
  if (!G.L.roomy) {
    if (s < G.limboS) return limbo(G, rl, s, time)
    return walk(G, limbo(G, rl, G.limboS - 0.001, time).acts, limbo(G, next, 0, time).acts, (s - G.limboS) / G.walkS, time)
  }
  if (s < SOLEIL_S) return soleil(G, rl, s, time)
  if (s < SOLEIL_S + G.walkS) return walk(G, soleil(G, rl, SOLEIL_S - 0.001, time).acts, limbo(G, rl, 0, time).acts, (s - SOLEIL_S) / G.walkS, time)
  const sl = s - SOLEIL_S - G.walkS
  if (sl < G.limboS) return limbo(G, rl, sl, time)
  return walk(G, limbo(G, rl, G.limboS - 0.001, time).acts, soleil(G, next, 0, time).acts, (sl - G.limboS) / G.walkS, time)
}

/** From the end of one game to the start of the next. */
function walk(G: Big, from: Act[], to: Act[], u: number, time: number): Frame {
  return {
    acts: from.map((a, i) => {
      const t = travel(a, to[i], u, time, G.L.shift > 0)
      return t.moving ? t : { ...to[i], x: t.x, z: t.z }
    }),
    marks: [],
  }
}

// ---------------------------------------------------------------- 1, 2, 3, soleil

function soleil(G: Big, rl: number[], s: number, time: number): Frame {
  const C = rl[0]
  const sneak = rl.slice(1)
  const acts: Act[] = new Array(G.n)
  const marks: Frame['marks'] = []
  const { caller } = G
  if (s < ROUNDS * ROUND) {
    const r = Math.floor(s / ROUND)
    const q = s - r * ROUND
    // Back to the camera while counting (face against the tree), a jump round to face the sneakers.
    const away = Math.PI - 0.2
    const back = -0.75
    const cy = q < CALL ? away : q < CALL + 0.3 ? lerp(away, back, (q - CALL) / 0.3) : q < ROUND - 0.3 ? back : lerp(back, -Math.PI - 0.2, (q - (ROUND - 0.3)) / 0.3)
    const spotted = G.wob[r]
    acts[C] = { ...caller, yaw: cy, pose: (c) => callerPose(c, q, spotted >= 0, cy, time) }
    if (spotted < 0 && q > CALL + 0.3 && q < CALL + 1.2) marks.push({ kind: '?', i: C })
    for (let j = 0; j < G.m; j++) {
      const i = sneak[j]
      const z = G.zs[j % G.rowsN]
      const a = r === 0 ? G.startX[j] : G.B[r - 1][j]
      const b = G.B[r][j]
      if (q < CALL) {
        const x = lerp(a, b, easeInOut(q / CALL))
        acts[i] = b < a - 0.01 ? { x, z, yaw: -1.2, moving: true, pose: (c) => c.walk(time * 8, 0.6).lean(0.3).tilt(0.3) } : { x, z, yaw: 1.15, moving: true, pose: (c) => c.walk(time * 8, 0.55).lean(0.4).armsOut(0.35) }
      } else {
        const wobbly = j === spotted
        const kind = G.kinds[j] + r
        acts[i] = { x: b, z, yaw: 0.9, pose: (c) => frozen(c, kind, wobbly && q > CALL + 0.2, time) }
        if (wobbly && q > 2.55 && q < ROUND - 0.2) marks.push({ kind: '!', i })
      }
    }
    return { acts, marks }
  }
  // Final: the leader runs up and taps the caller, who jumps; everybody cheers.
  const f = s - ROUNDS * ROUND
  acts[C] = {
    ...caller,
    yaw: f < 0.8 ? Math.PI - 0.2 : -0.9,
    pose: (c) => {
      if (f > 0.8 && f < 1.4) c.hop((f - 0.8) / 0.6, 0.45).armsOut(1)
      else if (f >= 1.4) c.wave(time, 'L').bounce(time, 2, 1)
    },
  }
  if (f > 0.8 && f < 1.5) marks.push({ kind: '!', i: C })
  for (let j = 0; j < G.m; j++) {
    const i = sneak[j]
    const z = G.zs[j % G.rowsN]
    const b = G.B[ROUNDS - 1][j]
    if (j === G.leader) {
      const a = travel({ x: b, z }, { x: caller.x - 0.45, z: caller.z + 0.12 }, f / 0.7, time)
      acts[i] = a.moving ? a : { x: a.x, z: a.z, yaw: 1.2, pose: (c) => (f < 1.0 ? c.reach('L', 1) : c.armsUp(1).bounce(time, 2, 1)) }
    } else {
      acts[i] = { x: b, z, yaw: 0.5, pose: (c) => (f > 0.9 ? c.hop(wrap((f - 0.9) * 1.6 + j * 0.3, 1), 0.3).armsUp(1) : c.armsOut(0.5)) }
    }
  }
  return { acts, marks }
}

/** The caller: hands over its eyes while counting, a jump round, then points at a wobbler (or looks puzzled). */
function callerPose(c: Character, q: number, spotted: boolean, yaw: number, time: number) {
  if (q < CALL) {
    c.armL.rotation.x = -2.3
    c.armR.rotation.x = -2.3
    c.armL.rotation.z = 0.35
    c.armR.rotation.z = -0.35
    c.lean(0.25)
    c.head.rotation.x = 0.25 * Math.sin(time * 6)
    // Both hands over the eyes: a hand item is set aside while counting (007 FR-011).
    c.busyHands()
  } else if (q < CALL + 0.3) c.hop((q - CALL) / 0.3, 0.3).armsOut(1)
  else if (spotted && q > 2.6 && q < ROUND - 0.3) c.reach(camSide(yaw), 1).lean(0.25)
  else if (q < ROUND - 0.3) c.armsOut(0.6 + 0.2 * Math.sin(time * 4))
  else c.hop((q - (ROUND - 0.3)) / 0.3, 0.2)
}

/** A sneaker frozen in a silly statue; the wobbler sways. */
function frozen(c: Character, kind: number, wobbling: boolean, time: number) {
  statue(c, kind)
  if (wobbling) {
    c.root.rotation.z = 0.22 * Math.sin(time * 13)
    c.tilt(0.5 * Math.sin(time * 9))
  }
}

// ---------------------------------------------------------------- limbo

/** Leaning far back under the pole (`dip` 1: the lower pole). */
function under(dip: number, time: number): Pose {
  return (c) => {
    c.lean(-0.75 - 0.3 * dip)
    c.root.position.y -= 0.08 * dip
    kick(c, time, 9, 0.25)
    c.armsOut(0.7)
    c.head.rotation.x = -0.4
  }
}

/** Dancer j's pass under the pole, p s into it (`falls`: the one who falls flat in the second round). */
function pass(G: Big, w: Spot, face: number, p: number, lower: number, falls: boolean, time: number, marks: Frame['marks'], i: number): Act {
  const { entry, exit, lane } = G
  if (p < 0.6) {
    const a = travel(w, entry, p / 0.6, time, false)
    return a.moving ? a : { ...a, yaw: 1.2 }
  }
  if (!falls) {
    if (p < 1.8) return { x: lane, z: lerp(entry.z, exit.z, (p - 0.6) / 1.2), yaw: 1.25, pose: under(lower, time) }
    if (p < 2.2) return { ...exit, yaw: 0, pose: (c) => c.hop((p - 1.8) / 0.4, 0.35).armsUp(1) }
    const a = travel(exit, w, (p - 2.2) / 0.7, time, false)
    return a.moving ? a : { ...a, yaw: face }
  }
  const zf = lerp(entry.z, exit.z, 0.35)
  if (p < 1.0) return { x: lane, z: lerp(entry.z, zf, (p - 0.6) / 0.4), yaw: 1.25, pose: under(1, time) }
  if (p < 2.6) {
    if (p > 1.0 && p < 1.8) marks.push({ kind: '!', i })
    return {
      x: lane,
      z: zf,
      yaw: 1.25,
      pose: (c) => {
        flop(c, p < 2.3 ? (p - 1.0) / 0.25 : 1 - (p - 2.3) / 0.3)
        if (p > 1.3 && p < 2.3) kick(c, time, 11, 0.5)
      },
    }
  }
  if (p < 3.0) return travel({ x: lane, z: zf }, exit, (p - 2.6) / 0.4, time, false)
  if (p < 3.1) return { ...exit, yaw: 0, pose: (c) => c.wave(time, 'R') }
  const a = travel(exit, w, (p - 3.1) / 0.7, time, false)
  return a.moving ? a : { ...a, yaw: face }
}

/** True while the faller of the second round lies on the ground (the holders laugh). */
function fallen(G: Big, round: number, rs: number): boolean {
  if (round !== 1) return false
  const p = rs - (0.6 + G.faller * SL)
  return p >= 1.0 && p < 2.6
}

function limbo(G: Big, rl: number[], s: number, time: number): Frame {
  const h1 = rl[1]
  const h2 = rl[2]
  const dancers = [rl[0], ...rl.slice(3)]
  const round = s < G.roundL[0] ? 0 : 1
  const rs = round === 0 ? s : s - G.roundL[0]
  const acts: Act[] = new Array(G.n)
  const marks: Frame['marks'] = []
  dancers.forEach((i, j) => {
    const w = G.waits[j] ?? { x: G.lane, z: -0.85 }
    const p = rs - (0.6 + j * SL)
    const falls = round === 1 && j === G.faller
    const face = yawTo(w, { x: G.lane, z: 0 }, 0.3)
    if (p < 0 || p >= (falls ? PD_FALL : PD)) acts[i] = { ...w, yaw: face, pose: (c) => c.clap(time + j * 0.13, 1.5).bounce(time + j * 0.2, 1, 0.5) }
    else acts[i] = pass(G, w, face, p, round, falls, time, marks, i)
  })
  // Pole height: arms forward, lowered for the second round.
  const reachAmt = lerp(1, 0.55, round === 0 ? 0 : clamp(rs / 0.5))
  const laugh = fallen(G, round, rs)
  ;[h1, h2].forEach((i, k) => {
    const x = G.lane + (k === 0 ? -G.pw : G.pw)
    const y = yawTo({ x, z: 0 }, { x: G.lane, z: 0 }, 0.4)
    acts[i] = {
      x,
      z: 0,
      yaw: y,
      pose: (c) => {
        c.reach(camSide(y), reachAmt)
        if (laugh) c.bounce(time, 2.2, 1).tilt(0.35)
      },
    }
  })
  return { acts, marks, pole: { a: { i: h1, side: camSide(acts[h1].yaw) }, b: { i: h2, side: camSide(acts[h2].yaw) } } }
}
