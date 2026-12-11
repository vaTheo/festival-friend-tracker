// La parade, the fabric dragon (spike scenarios/parade/dragon.ts), 3 people and more: ONE pure path
// P(s), each carrier at s = sHead - i x spacing. 3-5: a long flat stadium loop over the stage; the
// dragon snakes along it (travelling wave in pole height, small z weave) and turns round at the ends;
// once a lap it stops at a market stall on the back straight, dips its head into it and munches a
// fruit. 6+: the loop is sized from n so the head is just behind the tail (it chases it) and drifts
// slowly; every lap the head runs, the dragon stretches, the head bites its own tail, holds it a
// moment, then lets go and the tail runs off. Narrow 6+: a zigzag in place that bunches up. A click:
// that carrier trips, the back half stops (gap grows) then runs to catch up; its front link drops.
import { bump, clamp, easeInOut, smoothstep, TAU, timeline } from '@/domain/motion'
import type { Bounds } from '@/features/scenes/engine/scenario'
import { centreX, halfUsable, isNarrow, turnSoft, type IndexedClick, type Place } from './common'
import { stallXs } from './decor'

export const SPEED = 0.9
const GAP_STOP = 0.9
const GAP_BACK = 1.4
const CLICK_D = GAP_STOP + GAP_BACK
/** Chase timeline: chase, the head runs and the dragon stretches, the bite, letting go. */
const CHASE = [8.5, 2.0, 1.3, 1.6] as const
const CHASE_V = [SPEED, 1.5, 0, 0.35] as const
/** Zigzag (1 day, 6+) timeline: sway, bunch up, bunched, spread out. */
const ZIG = [8.5, 1.6, 1.6, 2.0] as const
/** Snack stop of the 3-5 loop: seconds stopped (with SLOW to brake and to start again). */
export const SNACK = 3.0
const SLOW = 0.5
const EASE_V = 0.4

export interface Loop {
  chase: boolean
  r: number
  a: number
  zc: number
  spacing: number
  perim: number
  weave: number
  drift: number
  /** 1 day, 6+: no room for a loop with every head visible: a zigzag in place (front / back rows). */
  zig: number
  /** Chase: spacing factor at which the head reaches its tail. */
  bite: number
  /** 3-5: arc lengths along the loop where the head stops at a stall (on the back straight), in order. */
  snacks: number[]
}

/** x (from the centre) of the market stall nearest `x`, kept on the back straight of half-length `a`. */
function stallNear(b: Bounds, a: number, x: number): number {
  const cx = centreX(b)
  const best = stallXs(b).reduce((near, s) => (Math.abs(s - cx - x) < Math.abs(near - cx - x) ? s : near), Infinity)
  return clamp(best - cx, -a + 0.2, a - 0.2)
}

export function dragonLoop(b: Bounds, n: number): Loop {
  const half = halfUsable(b)
  if (n < 6) {
    const r = 0.55
    // The 90 px phone cell has no room for the spike's 0.5 floor: the loop shrinks to a ring.
    const a = Math.max(0.05, Math.min(half - r - 0.35, isNarrow(b) ? 1.8 - r : 99))
    const perim = 4 * a + TAU * r
    // Stops at the stalls nearest a/2 and -a/2 on the back straight (x = a - d there); one when narrow.
    const xs = a < 2 ? [stallNear(b, a, 0)] : [stallNear(b, a, a / 2), stallNear(b, a, -a / 2)]
    return { chase: false, r, a, zc: -0.1, spacing: Math.min(1.0, perim / (n + 0.5)), perim, weave: 0.2, drift: 0, zig: 0, bite: 1, snacks: xs.map((x) => a + Math.PI * r + (a - x)) }
  }
  // Perimeter = (n + g) spacings: the head is one (even n) or 1.5 (odd n) spacing behind the tail, and
  // the back straight's carriers fall between the front ones (half a spacing, a quarter for odd n), so
  // every head shows above the front row (depth is squashed 4x).
  const g = n % 2 === 0 ? 1 : 1.5
  // Beyond 12 the loop grows with the count (1.25 apart) as long as the stage has room; then they close up.
  const roomy = ((n + g) * 1.25 - TAU * 0.85) / 4 + 0.85
  const maxRx = isNarrow(b) ? 1.8 : Math.min(half - 0.3, Math.max(4.2, roomy))
  const spacing = Math.min(1.25, (4 * (maxRx - 0.85) + TAU * 0.85) / (n + g))
  const perim = (n + g) * spacing
  const r = Math.min(0.85, perim / TAU)
  const a = Math.max(0, (perim - TAU * r) / 4)
  // Head tip 0.75 behind the tail tip along the path: the snout and the tail cone overlap (the bite).
  const bite = (perim - 0.75) / ((n - 1) * spacing)
  return { chase: true, r, a, zc: -0.1, spacing, perim, weave: 0, drift: Math.max(0, half - a - r - 0.35), zig: isNarrow(b) ? half - 0.45 : 0, bite, snacks: [] }
}

// Speed changes are eased over EASE_V s: a step's distance is CHASE x CHASE_V + EASE_V x (v_prev - v) / 2;
// over a whole lap those extras cancel out, so laps stay whole and s is continuous.
const vPrev = (i: number) => CHASE_V[(i + CHASE.length - 1) % CHASE.length]
const stepS = (i: number) => CHASE[i] * CHASE_V[i] + (EASE_V * (vPrev(i) - CHASE_V[i])) / 2
const CHASE_LAP = CHASE.reduce((lap, _, i) => lap + stepS(i), 0)

/** Walking clock of the 3-5 loop: real time minus the snack stops, braking and starting smoothly. */
function snackClock(loop: Loop, t: number): { w: number; snack: number } {
  const lapWalk = loop.perim / SPEED
  const lost = SNACK - SLOW
  const lapT = lapWalk + loop.snacks.length * lost
  // Walking time of each stop in a lap (the head starts at s = 1.5), and its real start time.
  const w0 = ((((loop.snacks[0] - 1.5) % loop.perim) + loop.perim) % loop.perim) / SPEED
  const ws = loop.snacks.map((f) => w0 + ((((f - loop.snacks[0]) % loop.perim) + loop.perim) % loop.perim) / SPEED)
  const k = Math.floor((t - w0) / lapT)
  const tau = t - w0 - k * lapT
  let i = ws.length - 1
  while (i > 0 && ws[i] - w0 + i * lost > tau) i--
  const x = tau - (ws[i] - w0 + i * lost)
  let warp: number
  if (x >= SNACK) warp = SLOW + (x - SNACK)
  else if (x < SLOW) warp = x - (x * x) / (2 * SLOW)
  else if (x < SNACK - SLOW) warp = SLOW / 2
  else {
    const y = x - (SNACK - SLOW)
    warp = SLOW / 2 + (y * y) / (2 * SLOW)
  }
  return { w: ws[i] + k * lapWalk + warp, snack: x < SNACK ? x : -1 }
}

/**
 * Head progress at time t; `knot` (0..1) = how far the lap's event is (the zigzag's bunching, or the
 * chase's stretch to the bite); `squeeze` = spacing factor; `snack` = seconds into a 3-5 snack stop (-1).
 */
export function headAt(loop: Loop, t: number): { s: number; knot: number; squeeze: number; step: number; u: number; snack: number } {
  if (!loop.chase) {
    const c = snackClock(loop, t)
    return { s: SPEED * c.w + 1.5, knot: 0, squeeze: 1, step: 0, u: 0, snack: c.snack }
  }
  if (loop.zig > 0) {
    const tl = timeline(t, ZIG)
    const knot = tl.index === 0 ? 0 : tl.index === 1 ? easeInOut(tl.u) : tl.index === 2 ? 1 : 1 - easeInOut(tl.u)
    return { s: 0, knot, squeeze: 1, step: tl.index, u: tl.u, snack: -1 }
  }
  const tl = timeline(t, CHASE)
  let s = tl.loop * CHASE_LAP
  for (let i = 0; i < tl.index; i++) s += stepS(i)
  const v0 = vPrev(tl.index)
  const v1 = CHASE_V[tl.index]
  const x = tl.u * CHASE[tl.index]
  s += x < EASE_V ? v0 * x + ((v1 - v0) * x * x) / (2 * EASE_V) : (EASE_V * (v0 + v1)) / 2 + v1 * (x - EASE_V)
  const knot = tl.index === 0 ? 0 : tl.index === 1 ? easeInOut(tl.u) : tl.index === 2 ? 1 : 1 - easeInOut(tl.u)
  return { s, knot, squeeze: 1 + (loop.bite - 1) * knot, step: tl.index, u: tl.u, snack: -1 }
}

/** Gap of the back half after a click, tau seconds ago: stops dead, then runs to close it. */
export function gapAt(tau: number): number {
  if (tau <= 0 || tau >= CLICK_D) return 0
  if (tau < GAP_STOP) return SPEED * tau
  return SPEED * GAP_STOP * (1 - easeInOut((tau - GAP_STOP) / GAP_BACK))
}

/** Arc-length place on the stadium (front straight first, moving right). */
export function pathPoint(loop: Loop, s: number, t: number): { x: number; z: number } {
  const { a, r, zc, perim } = loop
  const f = ((s % perim) + perim) % perim
  let x: number
  let z: number
  // Start at the middle of the front straight.
  let d = f
  if (d < a) {
    x = d
    z = zc + r
  } else if ((d -= a) < Math.PI * r) {
    const th = d / r
    x = a + r * Math.sin(th)
    z = zc + r * Math.cos(th)
  } else if ((d -= Math.PI * r) < 2 * a) {
    x = a - d
    z = zc - r
  } else if ((d -= 2 * a) < Math.PI * r) {
    const th = d / r
    x = -a - r * Math.sin(th)
    z = zc - r * Math.cos(th)
  } else {
    d -= Math.PI * r
    x = -a + d
    z = zc + r
  }
  z += loop.weave * Math.sin((TAU * s) / 2.6)
  const cx = loop.drift > 0 ? loop.drift * Math.sin((0.3 / loop.drift) * t) : 0
  return { x: x + cx, z }
}

/** Per-carrier progress along the path, with click gaps (max over recent clicks in front). */
export function carrierS(loop: Loop, n: number, i: number, t: number, clicks: readonly IndexedClick[]): number {
  const h = headAt(loop, t)
  let gap = 0
  let pile = 0
  for (const c of clicks) {
    if (c.index >= n || c.time > t || c.index > i) continue
    const tau = t - c.time
    gap = Math.max(gap, gapAt(tau))
    if (c.index === 0) pile = Math.max(pile, 0.45 * bump(0, CLICK_D, tau))
  }
  if (loop.zig > 0) return 0.6 * t - i * 0.35 - gap
  return h.s - i * loop.spacing * h.squeeze * (1 - pile) - gap
}

export function carrierPlace(loop: Loop, b: Bounds, n: number, i: number, t: number, clicks: readonly IndexedClick[]): Place & { s: number } {
  const s = carrierS(loop, n, i, t, clicks)
  const k = loop.zig > 0 ? headAt(loop, t).knot : 0
  if (loop.zig > 0) {
    // Head at the right, tail at the left, rows alternating so every head shows; they sway in a wave,
    // the knot pulls them together, a click pushes the back half left (the gap) and back.
    const gap = 0.6 * t - i * 0.35 - s
    const x0 = loop.zig * (1 - (2 * i) / (n - 1)) * (1 - 0.3 * k)
    // The sway stays under the step between same-row neighbours, so a long zigzag never folds over.
    const sway = Math.min(0.1, (0.6 * loop.zig * 2) / (n - 1))
    const ph = 1.7 * t - i * 0.8
    return { x: centreX(b) + x0 + sway * Math.sin(ph) - gap * 0.35, z: (i % 2 === 0 ? 0.5 : -0.85) + 0.06 * Math.cos(ph), face: turnSoft(1, 0.1 * Math.cos(ph), 0.7), s }
  }
  const p = pathPoint(loop, s, t)
  // Facing: the way of the loop from a wide chord (smooth through the turns).
  const q = pathPoint(loop, s + 0.4, t)
  const o = pathPoint(loop, s - 0.3, t)
  return { x: p.x + centreX(b), z: p.z, face: turnSoft(q.x - o.x, q.z - o.z, 0.45), s }
}

/** Drop weight of the link in front of carrier i (0..1): the clicked carrier's front link falls and rises back. */
export function dropAt(n: number, i: number, t: number, clicks: readonly IndexedClick[]): number {
  let w = 0
  for (const c of clicks) {
    if (c.index !== i || c.index >= n || c.time > t) continue
    const tau = t - c.time
    w = Math.max(w, smoothstep(0, 0.25, tau) * (1 - smoothstep(CLICK_D - 0.45, CLICK_D, tau)))
  }
  return w
}

/** How much carrier i is tripping (0..1..0 over the stop; max over its clicks, so a second click never snaps). */
export function tripWeight(i: number, t: number, clicks: readonly IndexedClick[]): number {
  let w = 0
  for (const c of clicks) if (c.index === i && c.time <= t) w = Math.max(w, bump(0, GAP_STOP, t - c.time))
  return w
}

/** Trip progress of carrier i (0..1 over the stop), null when it is not tripping. */
export function tripAt(i: number, t: number, clicks: readonly IndexedClick[]): number | null {
  for (let k = clicks.length - 1; k >= 0; k--) {
    const c = clicks[k]
    if (c.index !== i || c.time > t) continue
    const u = (t - c.time) / GAP_STOP
    return u < 1 ? u : null
  }
  return null
}
