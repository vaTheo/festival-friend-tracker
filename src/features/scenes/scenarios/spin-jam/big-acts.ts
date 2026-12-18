// Le spin jam, six and more (spike scenarios/spin-jam/acts.ts): a 3-2-1 shoulder-stand pyramid (the
// first six) that wobbles and collapses softly into a pile, one of the others catching the top one;
// the rest spot from both sides, then everyone stands up and bows. Then a big hoop goes down a
// hand-holding line without breaking it; the last one throws it up and spins it. Narrow: rows.
import { angleTo, clamp, easeInOut, lerp, smoothstep, TAU, wrap, type Spot } from '@/domain/motion'
import type { Character } from '@/features/scenes/engine/scenario'
import { S } from '@/features/scenes/engine/scenery'
import { actor, bowPose, laugh, LEVEL, type Frame, type Gear, type Phase } from './act-kit'
import { centre, type Landmarks } from './layout'

/** Seconds per person of the hoop chain. */
const HOOP_STEP_S = 0.9
/** Pyramid depth: it stands at the front, where there is the most height under the bars. */
const PZ = 0.5
/** When the bow starts (pyramid phase time). */
const BOW_S = 9.7
/** Most rows of the hand-holding line (beyond, the people stand closer instead). */
const MAX_ROWS = 3

interface Big {
  L: Landmarks
  n: number
  gap: number
  perRow: number
  /** Index of the spotter who catches the top one (-1: six people, nobody to catch). */
  catcher: number
  /** Place of person i in the line (bow and hoop chain). */
  slot: readonly number[]
  /** Person at each place of the line. */
  at: readonly number[]
}

const level = (i: number) => (i < 3 ? 0 : i < 5 ? 1 : 2)
const slotX = (i: number) => (i < 3 ? (i - 1) * 0.58 : i < 5 ? (i === 3 ? -0.29 : 0.29) : 0)

function spotterSpot(L: Landmarks, m: number, cx: number): Spot {
  const side = m % 2 ? 1 : -1
  const rank = Math.floor(m / 2)
  const x = side * (L.narrow ? 1.15 + rank * 0.38 : 1.65 + rank * 0.8)
  const z = L.narrow ? 0.35 - (rank % 3) * 0.45 : 0.25 - (rank % 2) * 0.45
  return { x: cx + x, z }
}

/** Where each one stands before climbing (builders) or spotting (the others). */
function groundSpot(L: Landmarks, i: number, k: number): Spot {
  const cx = centre(L, k)
  if (i >= 6) return spotterSpot(L, i - 6, cx)
  if (i < 3) return { x: cx + slotX(i), z: PZ }
  if (i < 5) return { x: cx + slotX(i) * 1.6, z: PZ - 0.55 }
  return { x: cx + 1.05, z: PZ - 0.25 }
}

/**
 * Line places in the order people stand on the ground, left to right: past twelve, a spotter far on
 * the left was given the right end of the line and dashed across the stage to the bow.
 */
function lineOrder(L: Landmarks, n: number): number[] {
  const x = Array.from({ length: n }, (_, i) => groundSpot(L, i, 0).x)
  return x.map((_, i) => i).sort((a, b) => x[a] - x[b] || a - b)
}

/** The line of the bow and the hoop chain, folded into rows on narrow stages (odd rows reversed). */
function lineSpot(B: Big, i: number, k: number): Spot {
  const { n, perRow, gap } = B
  const s = B.slot[i]
  const row = Math.floor(s / perRow)
  const inRow = Math.min(perRow, n - row * perRow)
  const j = s - row * perRow
  const jj = row % 2 ? inRow - 1 - j : j
  return { x: centre(B.L, k) + (jj - (inRow - 1) / 2) * gap + (row % 2) * gap * 0.5, z: 0.6 - row * 0.55 }
}

interface PyramidClock {
  l: number
  wobble: number
  collapse: number
  standUp: number
  bow: boolean
}

function pyramid(B: Big, f: Frame, l: number, k: number, start: number): void {
  const t: PyramidClock = {
    l,
    wobble: smoothstep(4.4, 6.2, l),
    collapse: easeInOut(clamp((l - 6.2) / 1.2)),
    standUp: easeInOut(clamp((l - 8.6) / 1.0)),
    bow: l > BOW_S - 0.1,
  }
  for (let i = 0; i < B.n; i++) {
    if (i >= 6) spotter(B, f, i, k, t)
    else builder(B, f, i, k, t)
  }
  if (l > 7.2 && l < 8.6) f.marks.push({ kind: '!', i: 5 })
  if (B.catcher >= 0 && l > 7.0 && l < 8.6) f.marks.push({ kind: 'heart', i: B.catcher })
  if (l > 0.4 && l < 5.9) f.warp = start + 5.9
}

/** Spotters cheer, reach in during the wobble; the first one runs in and catches the top one. */
function spotter(B: Big, f: Frame, i: number, k: number, t: PyramidClock): void {
  const { l, standUp, bow } = t
  const cx = centre(B.L, k)
  const G0 = groundSpot(B.L, i, k)
  const Lb = lineSpot(B, i, k)
  const isCatcher = i === B.catcher
  const rush = isCatcher ? smoothstep(5.8, 6.6, l) * (1 - standUp) : smoothstep(5.0, 6.2, l) * (1 - smoothstep(6.6, 7.4, l)) * 0.4
  const x = lerp(lerp(G0.x, cx - 1.5, rush), Lb.x, standUp)
  const z = lerp(lerp(G0.z, PZ + 0.2, rush), Lb.z, standUp)
  f.actors[i] = actor(x, z, bow || standUp > 0 ? 0 : angleTo(G0.x, G0.z, cx, PZ) * 0.5, (c) => {
    if (bow) return bowPose(c, l, BOW_S)
    if (isCatcher && l > 6.6 && l < 8.8) return void c.reach('L', 0.9).reach('R', 0.9).squash(0.12).lean(-0.15)
    if (l < 3.2) c.bounce(l + i * 0.3, 1, 0.6)
    else if (l < 4.4) c.armsUp(0.9).bounce(l + i * 0.3, 1.6, 1.2)
    else if (l < 6.6) c.reach('L', 0.8).reach('R', 0.8).lean(0.25)
    else laugh(c, l + i * 0.2)
  })
}

/**
 * Builders: standing spot, climb, on the pyramid, flat pile, stand, bow. In the pile the bottom row
 * lies where it was, the middle two slide off to the sides and the top one flies into the catcher's
 * arms (or flops on its back in front of the pile).
 */
function builder(B: Big, f: Frame, i: number, k: number, t: PyramidClock): void {
  const { l, wobble, collapse, standUp } = t
  const cx = centre(B.L, k)
  const G0 = groundSpot(B.L, i, k)
  const Lb = lineSpot(B, i, k)
  const lv = level(i)
  const climbStart = lv === 0 ? 0 : lv === 1 ? 0.8 : 2.0
  const climb = easeInOut(clamp((l - climbStart) / (lv === 0 ? 0.8 : 1.2)))
  const topCaught = lv === 2 && B.catcher >= 0
  const pileX = lv === 0 ? cx + (i - 1) * 0.75 - 0.35 : lv === 1 ? cx + Math.sign(slotX(i)) * 0.45 - 0.35 : topCaught ? cx - 1.5 : cx - 0.2
  const pileY = lv === 2 ? (topCaught ? 0.62 : 0.45) : lv === 1 ? 0.24 : 0
  const pileZ = lv === 2 ? (topCaught ? PZ + 0.32 : PZ + 0.1) : lv === 1 ? PZ + 0.05 : PZ
  const sway = Math.sin(l * 6.5 + lv) * wobble * (0.05 + lv * 0.08)
  let x = lerp(lerp(G0.x, cx + slotX(i), climb) + sway, pileX, collapse)
  let y = lerp(lerp(0, lv * LEVEL, climb) + Math.sin(Math.PI * climb) * (lv ? 0.35 : 0), pileY, collapse)
  let z = lerp(lerp(G0.z, PZ - lv * 0.12, climb), pileZ, collapse)
  if (collapse > 0 && collapse < 1) y += Math.sin(Math.PI * collapse) * (lv === 2 ? 0.3 : lv === 1 ? 0.2 : 0)
  x = lerp(x, Lb.x, standUp)
  y = lerp(y, 0, standUp)
  z = lerp(z, Lb.z, standUp)
  // Flat ones lie along x (sideways) so they read as bodies, not as heads at the stage edge.
  const flatYaw = topCaught ? (-Math.PI / 2) * 0.9 : lv === 1 ? (slotX(i) > 0 ? -1 : 1) * (Math.PI / 2) * 0.85 : (Math.PI / 2) * 0.85
  const pose = { lv, i, y, climb, sway, wobble, flat: collapse * (1 - standUp), up: climb * (1 - collapse) * (1 - standUp), pitch: lerp((lv === 2 ? -Math.PI / 2 : Math.PI / 2) * collapse, 0, standUp) }
  f.actors[i] = actor(x, z, flatYaw * collapse * (1 - standUp), (c) => (t.bow ? bowPose(c, l, BOW_S) : builderPose(c, l, pose)), { struct: l < 6.2 && climb > 0 })
}

interface BuilderPose {
  lv: number
  i: number
  y: number
  climb: number
  sway: number
  wobble: number
  flat: number
  up: number
  pitch: number
}

/** Shoulder stand: everyone upright, each level on the shoulders of the one below and a little behind. */
function builderPose(c: Character, l: number, p: BuilderPose): void {
  const tada = p.lv === 2 ? smoothstep(3.2, 3.8, l) : 0
  c.root.position.y += p.y + 0.14 * p.flat * S
  c.root.rotation.x = p.pitch
  c.shadow.visible = p.flat < 0.5 && p.y < 0.1
  if (p.flat > 0.3) {
    c.armsUp(p.flat)
    if (p.flat > 0.9) {
      c.legL.rotation.x += Math.sin(l * 6 + p.i) * 0.35
      c.legR.rotation.x -= Math.sin(l * 6 + p.i) * 0.35
    }
  } else if (p.up > 0) {
    c.root.rotation.z = p.sway * 1.4
    if (p.climb < 1 && p.lv > 0) c.armsUp(0.7)
    else if (p.lv === 0) c.armsOut(0.55)
    else if (p.lv === 1) c.armsOut(0.95 + Math.sin(l * 6) * 0.15 * p.wobble)
    else if (tada > 0) {
      c.armsUp(tada)
      if (p.wobble > 0.2) c.wave(l, 'L').wave(l + 0.4, 'R')
    } else c.armsOut(0.8)
  }
  if (p.climb === 0) c.bounce(l + p.i * 0.2, 1, 0.5)
}

/** The hoop goes down the hand-holding chain; each one ducks through it in turn, the last one spins it. */
function hoopChain(B: Big, f: Frame, l: number, k: number): void {
  const { n } = B
  const j = Math.floor(l / HOOP_STEP_S)
  const u = l / HOOP_STEP_S - j
  const done = l >= n * HOOP_STEP_S
  // The line's places in order (the hoop goes down them), not the people's.
  const line = B.at.map((i) => lineSpot(B, i, k))
  for (let i = 0; i < n; i++) {
    const s = line[B.slot[i]]
    const inside = !done && B.slot[i] === j
    f.actors[i] = actor(s.x, s.z, 0, (c, g) => chainPose(c, g, B, l, i, inside, u, done))
  }
  if (!done) {
    const s = line[j]
    const a = joint(B, line, j)
    const b = joint(B, line, j + 1)
    if (u < 0.3) f.hoop = { x: lerp(a.x, s.x, u / 0.3), y: lerp(0.7, 1.45, u / 0.3), z: lerp(a.z, s.z, u / 0.3) }
    else if (u < 0.8) f.hoop = { x: s.x, y: lerp(1.45, 0.3, (u - 0.3) / 0.5), z: s.z }
    else f.hoop = { x: lerp(s.x, b.x, (u - 0.8) / 0.2), y: lerp(0.3, 0.7, (u - 0.8) / 0.2), z: lerp(s.z, b.z, (u - 0.8) / 0.2) }
  } else if (l - n * HOOP_STEP_S < 0.4) {
    const e = (l - n * HOOP_STEP_S) / 0.4
    const s = line[n - 1]
    f.hoop = { x: s.x, y: lerp(0.7, 1.9, Math.sin(Math.PI * e)), z: s.z }
  }
  if (done && l - n * HOOP_STEP_S > 0.5) f.marks.push({ kind: 'heart', i: B.at[n - 1] })
}

/** The held hands between line places a-1 and a (the line's ends: just outside them). */
function joint(B: Big, spots: readonly Spot[], a: number): Spot {
  const p = spots[Math.max(0, a - 1)]
  const q = spots[Math.min(B.n - 1, a)]
  if (a <= 0) return { x: q.x - B.gap * 0.6, z: q.z }
  if (a >= B.n) return { x: p.x + B.gap * 0.6, z: p.z }
  return { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }
}

function chainPose(c: Character, g: Gear, B: Big, l: number, i: number, inside: boolean, u: number, done: boolean): void {
  if (done) {
    const e = l - B.n * HOOP_STEP_S
    if (B.slot[i] === B.n - 1 && e > 0.4) {
      c.armsUp(0.8)
      g.hoop = { angle: e * TAU * 2, drop: 0 }
      g.solo = true
      return
    }
    c.armsUp(0.95).hop(wrap(e / 0.7, 1), 0.25)
    return
  }
  // Hand in hand down the line: a hand item is set aside until the hoop has passed everyone.
  c.armsOut(B.L.narrow ? 0.5 : 0.8).busyHands()
  if (inside) {
    c.squash(u > 0.25 && u < 0.85 ? 0.14 : 0).lean(u < 0.5 ? 0.4 : 0.1)
    c.body.rotation.z = Math.sin(u * TAU * 2) * 0.25
    if (u > 0.82) c.legR.rotation.x = -0.8 * Math.sin((Math.PI * (u - 0.82)) / 0.18)
  } else c.bounce(l + i * 0.15, 0.8, 0.35)
}

export function bigAct(n: number, L: Landmarks): Phase[] {
  const w = L.b.right - L.b.left
  const wanted = L.narrow ? 0.92 : 0.98
  // Rows when the stage is too narrow; past MAX_ROWS rows the line packs closer (beyond 12 people).
  const perRow = Math.max(2, Math.floor(w / wanted), Math.ceil(n / MAX_ROWS))
  const gap = Math.min(wanted, w / Math.max(1, perRow - 0.5))
  const at = lineOrder(L, n)
  const slot: number[] = []
  at.forEach((i, s) => (slot[i] = s))
  const B: Big = { L, n, gap, perRow, catcher: n > 6 ? 6 : -1, slot, at }
  return [
    // The pyramid phase ends with everyone standing in the line (the bow).
    { lead: L.wide ? 2.0 : 1.5, dur: 12.0, spot: (i, k) => groundSpot(B.L, i, k), end: (i, k) => lineSpot(B, i, k), play: (f, l, k, start) => pyramid(B, f, l, k, start) },
    { lead: L.wide ? 2.0 : 1.5, dur: n * HOOP_STEP_S + 2.6, spot: (i, k) => lineSpot(B, i, k), play: (f, l, k) => hoopChain(B, f, l, k) },
  ]
}
