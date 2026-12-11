// Le cercle, where things stand (spike scenarios/dance-circle.ts): landmarks of the dancefloor read
// from the stage bounds, the hand-holding ring, the conga's figure of eight and the narrow group
// photo rows. Pure numbers, no three.js: every act and the decor place themselves from here.
import { angleTo, clamp, TAU, wrap, type Spot } from '@/domain/motion'
import { onStage, type AmbianceSpots, type Bounds } from '@/features/scenes/engine/scenario'

/**
 * World width under which the booth layout cannot fit (speakers and booth take 2.4 on the left):
 * a tall "medium" stage (the phone card) is laid out as a narrow one.
 */
const BOOTH_LAYOUT_MIN_WIDTH = 7.5
/** Seconds per nod of the dog accent (the lone dancer head-bangs on the same beat). */
export const DOG_BEAT = 0.5
/** Smallest ring half-width that still reads as a circle of held hands; narrower stages use rows. */
const RING_MIN_RX = 0.9

export interface Marks {
  b: Bounds
  narrow: boolean
  /** Wide class: the conga runs a much longer figure of eight. */
  wide: boolean
  half: number
  /** Centre of the dance floor and the half-width a formation may use around it. */
  cx: number
  cz: number
  span: number
  speakers: Spot
  booth: Spot | null
  flag: Spot
  /** Light posts at the back: sources of the beams (with the booth roof). */
  lamps: Spot[]
  canopy: number[]
  /** The dog that nods to the beat (an accent; the lone dancer goes to dance with it). */
  dog: Spot
}

export function landmarks(b: Bounds): Marks {
  const narrow = b.widthClass === 'narrow' || b.width < BOOTH_LAYOUT_MIN_WIDTH
  const half = b.width / 2
  const speakers = { x: b.left + (narrow ? 0.05 : 0.45), z: -1.45 }
  const booth = narrow ? null : { x: speakers.x + 1.3, z: -1.6 }
  const cx = narrow ? (b.left + b.right) / 2 + 0.2 : (b.left + 2.5 + b.right) / 2
  const span = narrow ? Math.min(cx - b.left - 0.35, b.right - cx - 0.35) : Math.min(cx - b.left - 2.4, b.right - cx - 0.4)
  const lamps: Spot[] = []
  if (narrow) lamps.push({ x: b.left + 0.75, z: -1.75 }, { x: b.right - 0.55, z: -1.75 })
  else for (let x = (booth?.x ?? 0) + 2.6; x < b.right - 0.8; x += 5.2) lamps.push({ x, z: -1.75 })
  const canopy: number[] = []
  const step = narrow ? 2.2 : 2.6
  for (let x = -half + (narrow ? 0.5 : 0.9); x < half; x += step) canopy.push(x)
  // Wide: at the back edge of the floor, left of the middle (a short walk for the lone dancer); narrow: by the speakers.
  const dog = narrow ? { x: speakers.x + 0.5, z: -1.05 } : { x: cx - 2.9, z: -1.15 }
  const flag = { x: b.right - (narrow ? 0.15 : 0.45), z: -1.25 }
  return { b, narrow, wide: !narrow && b.widthClass === 'wide', half, cx, cz: -0.1, span, speakers, booth, flag, lamps, canopy, dog }
}

// ---------------------------------------------------------------- easing and facing

/** Turns a wanted yaw towards the camera without ever showing a full back (k > 1). */
export const soft = (yaw: number, k: number) => Math.atan2(Math.sin(yaw), Math.cos(yaw) + k)
/** Blend towards the camera, then clamp: never a back view. */
export const toward = (yaw: number, k = 0.3) => clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * (1 - k), -2.1, 2.1)
/** Smooth 0..1 with zero speed at both ends. */
export const smooth = (u: number) => clamp(u) - Math.sin(TAU * clamp(u)) / TAU

// ---------------------------------------------------------------- the ring

export const ringRx = (L: Marks, n: number) => Math.min(1.2 + 0.28 * (n - 3), L.span - 0.15)
export const ringRz = (n: number) => (n <= 4 ? 0.7 : 0.8)

/** True when a ring of `n` keeps hands apart enough to read as a circle (else: rows on a narrow stage). */
export const ringFits = (L: Marks, n: number) => ringRx(L, Math.max(n, 3)) >= RING_MIN_RX

export function ringSpot(L: Marks, n: number, i: number, rot: number): Spot {
  // Even counts: a quarter-step offset so nobody stands exactly behind someone when the ring rests.
  const th = Math.PI + (TAU * (i + (n % 2 ? 0 : 0.25))) / n + rot
  return { x: L.cx + Math.sin(th) * ringRx(L, n), z: L.cz + Math.cos(th) * ringRz(n) }
}

export const ringYaw = (L: Marks, p: Spot) => soft(angleTo(p.x, p.z, L.cx, L.cz), 1.6)

export function ring(L: Marks, n: number, rot: number): Spot[] {
  return Array.from({ length: n }, (_, i) => ringSpot(L, n, i, rot))
}

// ---------------------------------------------------------------- the conga's figure of eight

export interface Path {
  X: number
  Z: number
  cx: number
  cz: number
  length: number
  /** Arc length at each of SAMPLES + 1 parameter steps. */
  table: Float64Array
}

const SAMPLES = 240
/** Distance between two conga dancers along the path; packed closer when the line would overlap itself. */
const CONGA_GAP = 0.62

export function makePath(L: Marks, n: number): Path {
  // Wide stages: a longer figure of eight, so the line spends its time on long runs, not bunched in the turns.
  const X = Math.max(0.9, Math.min(L.span - 0.25, ringRx(L, Math.max(n, 3)) + (L.wide ? 6 : 1.8), L.wide ? 10 : 6))
  const Z = 0.62
  const table = new Float64Array(SAMPLES + 1)
  let px = 0
  let pz = 0
  for (let i = 0; i <= SAMPLES; i++) {
    const a = (TAU * i) / SAMPLES
    const x = X * Math.sin(a)
    const z = Z * Math.sin(2 * a)
    table[i] = i === 0 ? 0 : table[i - 1] + Math.hypot(x - px, z - pz)
    px = x
    pz = z
  }
  return { X, Z, cx: L.cx, cz: L.cz, length: table[SAMPLES], table }
}

export function pathAt(p: Path, s: number): Spot {
  const d = wrap(s, p.length)
  let i = 0
  while (i < SAMPLES - 1 && p.table[i + 1] < d) i++
  const u = (d - p.table[i]) / Math.max(1e-6, p.table[i + 1] - p.table[i])
  const a = (TAU * (i + u)) / SAMPLES
  return { x: p.cx + p.X * Math.sin(a), z: p.cz + p.Z * Math.sin(2 * a) }
}

/** Gap between conga dancers: the spike's 0.62, closer beyond 12 so the line never laps itself. */
export const congaGap = (p: Path, n: number) => Math.min(CONGA_GAP, (0.85 * p.length) / Math.max(1, n))

// ---------------------------------------------------------------- the narrow group photo

export interface Seat extends Spot {
  seated: boolean
}

/**
 * Narrow stage, many people: a "group photo" of two staggered rows. The front row SITS (its heads
 * drop ~7 px) and the back row stands half a spacing aside, so every face shows above the front
 * heads (three standing rows only showed the back row's hair). Beyond 12 the spacing just shrinks.
 */
export function rowSpots(L: Marks, n: number): Seat[] {
  const back = Math.ceil(n / 2)
  const front = n - back
  const x0 = L.b.left + 0.2
  const w = L.b.right - 0.2 - x0
  const mid = x0 + w / 2
  const even = back === front
  const step = Math.min(1.1, w / (back + (even ? 0.5 : 0)))
  return [...row(front, 0.55, mid + (even ? step / 4 : 0), step, true), ...row(back, -0.75, mid - (even ? step / 4 : 0), step, false)]
}

function row(count: number, z: number, mid: number, step: number, seated: boolean): Seat[] {
  return Array.from({ length: count }, (_, k) => ({ x: mid + (k - (count - 1) / 2) * step, z, seated }))
}

/** Before / after (engine/ambiances.ts): tents and the sleep pile on the dance floor, in front of the booth. */
export function ambianceSpots(b: Bounds): AmbianceSpots {
  const L = landmarks(b)
  const hw = Math.min(L.span + 0.3, 4.5)
  return onStage(b, { x0: L.cx - hw, x1: L.cx + hw, back: -0.85, front: 0.6 }, { x: L.cx, z: L.cz })
}
