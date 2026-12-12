// Le festival vivant, where things stand (spike scenarios/living-festival.ts): the village's
// landmarks read from the stage bounds, and the ways in and out (a stage side, or the path behind
// the cliff). Pure numbers, no three.js: the decor, the acts and the director place themselves here.
import { clamp, type Spot } from '@/domain/motion'
import { onStage, type AmbianceSpots, type Bounds } from '@/features/scenes/engine/scenario'

/** Half-width (world) of the spike's one-day stage: a narrower stage squeezes the narrow layout. */
const NARROW_HALF = 2.68
/** The village stays compact: spots within this half-width even on a seven-day stage. */
const VILLAGE_MAX_H = 4.5

export interface Marks {
  narrow: boolean
  half: number
  /** Half-width of the village (its spots stay within ±h). */
  h: number
  speakers: Spot
  lawn: Spot
  fire: Spot
  chai: Spot
  stack: Spot
  stall: Spot
  cliff: Spot
  /** The path home: from the gate (back of the village) past the pool to behind the cliff, where the rock hides a character. */
  gate: Spot
  hide: Spot
  /** The dog trots to and fro along the back of the village, behind the play zone. */
  dog: { x0: number; x1: number; z: number }
  left: number
  right: number
}

/** Every landmark of the village, from bounds only: shared by backdrop, accents, acts and director. */
export function landmarks(b: Bounds): Marks {
  const narrow = b.widthClass === 'narrow'
  const half = b.width / 2
  // A one-day stage keeps two spots (speakers and lawn left, fire and chai right), squeezed below 170 px.
  const k = narrow ? Math.min(1, half / NARROW_HALF) : 1
  const h = narrow ? 1.3 * k : Math.min((b.right - b.left - 2.6) / 2, VILLAGE_MAX_H)
  const speakers = narrow ? { x: -0.55 * k, z: -0.2 } : { x: -h + 0.35, z: -0.35 }
  const lawn = narrow ? { x: -0.4 * k, z: 0.15 } : { x: -h * 0.12, z: 0.15 }
  const fire = narrow ? { x: 0.95 * k, z: -0.2 } : { x: h * 0.45, z: -0.3 }
  const chai = narrow ? { x: 1.1 * k, z: -0.55 } : { x: h - 0.15, z: -0.5 }
  const cliffX = narrow ? -0.2 * k : (speakers.x + lawn.x) / 2 - 0.2
  return {
    narrow,
    half,
    h,
    speakers,
    lawn,
    fire,
    chai,
    stack: narrow ? { x: -1.95 * k, z: -1.5 } : { x: speakers.x - 0.7, z: -1.45 },
    stall: narrow ? { x: 1.75 * k, z: -1.3 } : { x: chai.x + 0.15, z: -1.25 },
    cliff: { x: cliffX, z: -2.05 },
    gate: { x: cliffX + 0.5, z: -1.0 },
    hide: { x: cliffX + 0.5, z: -2.5 },
    dog: narrow ? { x0: -1.5 * k, x1: 1.4 * k, z: -0.92 } : { x0: lawn.x - 1.4, x1: fire.x + 1.2, z: -0.92 },
    left: b.left,
    right: b.right,
  }
}

/** x kept a little inside the stage's feet range. */
export const clampX = (L: Marks, x: number) => clamp(x, L.left + 0.3, L.right - 0.3)

/** Places on a wide flat ellipse (angle 0 is the front). */
export const ell = (cx: number, cz: number, rx: number, rz: number, a: number): Spot => ({ x: cx + Math.sin(a) * rx, z: cz + Math.cos(a) * rz })

/** Length of a path of spots. */
export const pathLength = (pts: readonly Spot[]) => pts.slice(1).reduce((d, p, k) => d + Math.hypot(p.x - pts[k].x, p.z - pts[k].z), 0)

/** Off-stage margin past the visible edge where newcomers start and leavers end. */
const EXIT_MARGIN = 0.6

/**
 * The shorter way from `from` out of the festival: off the nearest side of the stage, or through the
 * gate and behind the cliff (on a wide stage the side is far). Reversed, it is the way in.
 */
export function wayOut(L: Marks, from: Spot): Spot[] {
  const side = (from.x < (L.left + L.right) / 2 ? -1 : 1) * (L.half + EXIT_MARGIN)
  const bySide = [from, { x: side, z: from.z }]
  const byCliff = [from, L.gate, L.hide]
  return pathLength(byCliff) < pathLength(bySide) ? byCliff : bySide
}

/** Before / after (engine/ambiances.ts): tents on the front strip of the village, the pile on the lawn. */
export function ambianceSpots(b: Bounds): AmbianceSpots {
  const L = landmarks(b)
  const hw = L.narrow ? L.half : L.h + 0.6
  return onStage(b, { x0: -hw, x1: hw, back: 0.25, front: 0.8 }, { x: L.lawn.x, z: 0.5 })
}
