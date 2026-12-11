// La récré, where things stand (spike scenarios/games.ts): the play area of the meadow, the lake in
// front, the mushroom stools of chat perché on its back edge, the soleil caller's tree and the kite,
// all read from the stage bounds; plus the small pure helpers every game shares. No three.js.
import { clamp, lerp, wrap, type Spot } from '@/domain/motion'
import type { Bounds, Side } from '@/features/scenes/engine/scenario'

/** Back and front rows of the play area (the lake starts just in front of it). */
export const Z_BACK = -0.85
export const Z_FRONT = 0.68
/** Half-width of the play area: at most 4, at least this on the smallest phone stage. */
const MIN_HALF = 0.6
/** Room for "1, 2, 3, soleil": a narrower play area plays limbo only. */
const SOLEIL_HALF = 3

export interface Layout {
  mid: number
  hw: number
  x0: number
  x1: number
  /** Wide stage: soleil is played `shift` to the left of the middle, limbo `shift` to the right. */
  shift: number
  /** Whole play area (the middle kept clear of decor): x0 - shift .. x1 + shift. */
  px0: number
  px1: number
  /** Room for soleil and limbo (else limbo only, and the decor of a small stage). */
  roomy: boolean
  half: number
  bank: number
  lake: { x0: number; x1: number; z0: number; z1: number }
  jettyX: number
  shrooms: number[]
  shroomZ: number
  /** Height of a mushroom cap top: a character standing on it keeps its head under the bars. */
  perch: number
  /** The tree the soleil caller counts against (back row, behind the caller). */
  callTree: Spot
  kite: { post: Spot; x: number; y: number; z: number }
  bounds: Bounds
}

export function layout(b: Bounds): Layout {
  const mid = (b.left + b.right) / 2
  const usable = b.right - b.left
  const hw = clamp(usable / 2 - 0.15, MIN_HALF, 4)
  const half = b.width / 2
  const x0 = mid - hw
  const x1 = mid + hw
  const roomy = hw >= SOLEIL_HALF
  const shift = b.widthClass === 'wide' && roomy ? clamp(usable / 2 - hw - 3, 0, 5) : 0
  const px0 = x0 - shift
  const px1 = x1 + shift
  const bank = 1.02
  const count = Math.max(2, Math.round((px1 - px0 - 0.7) / 2.6) + 1)
  const inset = Math.min(0.35, hw / 3)
  const shrooms = Array.from({ length: count }, (_, i) => lerp(px0 + inset, px1 - inset, i / (count - 1)))
  const shroomZ = -1.08
  const kz = -1.42
  const postX = roomy ? px0 - 2.3 : x1 - 0.25
  // On a small stage the kite stays over the right edge, not over the heads in the middle.
  const kiteX = roomy ? postX + 1.4 : postX - 0.3
  return {
    mid,
    hw,
    x0,
    x1,
    shift,
    px0,
    px1,
    roomy,
    half,
    bank,
    lake: { x0: -half + 0.05, x1: half - 0.05, z0: bank + 0.12, z1: b.near + 0.3 },
    jettyX: roomy ? Math.min(px1 + 1.4, half - 0.7) : x1 - 0.35,
    shrooms,
    shroomZ,
    perch: clamp(b.ceiling(shroomZ) - b.characterHeight - 0.14, 0.24, 0.4),
    callTree: { x: x1 - shift - 0.15, z: -1.32 },
    kite: { post: { x: postX, z: -1.15 }, x: kiteX, y: b.ceiling(kz) - 0.45, z: kz },
    bounds: b,
  }
}

export type Game = 'none' | 'bubbles' | 'frisbee' | 'tag' | 'soleil' | 'limbo'

/** The game of `n` friends: soleil (then limbo) needs a roomy play area. */
export function gameOf(L: Layout, n: number): Game {
  if (n <= 0) return 'none'
  if (n === 1) return 'bubbles'
  if (n === 2) return 'frisbee'
  if (n <= 5) return 'tag'
  return L.roomy ? 'soleil' : 'limbo'
}

/** The arm on the camera side for a body turned by `yaw`. */
export const camSide = (yaw: number): Side => (yaw > 0 ? 'L' : 'R')
/** The other hand. */
export const otherSide = (side: Side): Side => (side === 'L' ? 'R' : 'L')
/** Stable pseudo-random 0..1 from a number (per-loop choices). */
export const hash = (x: number) => wrap(Math.sin(x * 127.1 + 311.7) * 43758.5453, 1)
/** The same layout with the play zone moved by dx (wide stage: each game at its own end). */
export const shiftL = (L: Layout, dx: number): Layout => (dx ? { ...L, mid: L.mid + dx, x0: L.x0 + dx, x1: L.x1 + dx } : L)

/** Pushes xs apart to at least `gap` (order kept), inside lo..hi when there is room. */
export function spreadX(xs: readonly number[], lo: number, hi: number, gap: number): number[] {
  const order = xs.map((x, j) => ({ x: clamp(x, lo, hi), j })).sort((a, b) => a.x - b.x)
  for (let q = 1; q < order.length; q++) order[q].x = Math.max(order[q].x, order[q - 1].x + gap)
  const over = order.length ? order[order.length - 1].x - hi : 0
  if (over > 0) for (const o of order) o.x -= over
  for (let q = order.length - 2; q >= 0; q--) order[q].x = Math.min(order[q].x, order[q + 1].x - gap)
  const out = xs.slice()
  for (const o of order) out[o.j] = Math.max(o.x, lo)
  return out
}

/** Ground spot just in front of mushroom m (where one jumps up from). */
export const shroomFoot = (L: Layout, m: number): Spot => ({ x: L.shrooms[m], z: L.shroomZ + 0.24 })
