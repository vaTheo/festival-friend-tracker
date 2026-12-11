// Le camp, where things stand (spike scenarios/camp.ts): landmarks of the camp by the river read
// from the stage bounds, and the spots every act walks to (tent doors, fire seats, the chat rows, the
// search and the group hug). Pure numbers, no three.js: the acts and the decor place themselves here.
import { clamp, lerp, type Spot } from '@/domain/motion'
import { onStage, type AmbianceSpots, type Bounds } from '@/features/scenes/engine/scenario'

/**
 * World width under which the wide camp cannot fit (hammock 5 units left of the middle, the hiding
 * tree and the laundry line 6 right): a short "medium" stage (the phone card) gets the narrow camp.
 */
const WIDE_LAYOUT_MIN_WIDTH = 13
/** Half-width the narrow camp was drawn for (the spike's one-day cell): smaller stages shrink it. */
const NARROW_HALF = 2.65

/** Fire cushions (offsets from the fire): two at the sides, three at the back, none straight behind the flame. */
const SEAT_OFFSETS = [
  [-2.2, 0.1],
  [2.2, 0.1],
  [-1.3, -0.45],
  [1.3, -0.45],
  [0.62, -0.8],
] as const
/** Which cushions n people (3..5) use: three sit as a triangle, four leave the back one free. */
const SEAT_ORDER: Record<number, readonly number[]> = { 3: [0, 1, 4], 4: [0, 1, 2, 3], 5: [0, 1, 2, 3, 4] }

export interface Hammock extends Spot {
  len: number
}

export interface Marks {
  narrow: boolean
  /** Wide class: the outer camp (vans, stalls, tents) and its flowers beyond the play zone. */
  outer: boolean
  cx: number
  half: number
  /** Narrow camp shrink on stages smaller than the spike's one-day cell (1 elsewhere). */
  k: number
  fire: Spot
  /** Half-width of the cushion ring round the fire. */
  rx: number
  seats: Spot[]
  hammock: Hammock
  tentScale: number
  wrongTent: Spot
  rightTent: Spot
  /** Where the lost friend hides: behind a big tree at the edge, or behind the nearest tent (narrow). */
  hide: Spot & { tree: boolean }
  lost: Spot
  hug: Spot
  van: Spot | null
  hook: Spot
  laundry: { x0: number; x1: number; z: number }
  teapot: Spot
  cat: Spot
  duck: { x0: number; x1: number; z: number }
  start: Spot
  /** z of our river bank: water from here to the bottom edge. */
  bank: number
  left: number
  right: number
}

export function landmarks(b: Bounds): Marks {
  const narrow = b.widthClass === 'narrow' || b.width < WIDE_LAYOUT_MIN_WIDTH
  const cx = (b.left + b.right) / 2
  const half = b.width / 2
  const k = narrow ? Math.min(1, half / NARROW_HALF) : 1
  const fire = narrow ? { x: cx + 0.45 * k, z: -0.1 } : { x: cx + 1.0, z: -0.2 }
  const rx = narrow ? 1.3 * k : 2.0
  const hammock = narrow ? { x: cx - 1.15 * k, z: -0.75, len: 0.95 * k } : { x: cx - 4.3, z: -0.6, len: 1.5 }
  const tentScale = narrow ? 1.5 * Math.max(0.7, k) : 1.9
  const wrongTent = narrow ? { x: cx - 0.3 * k, z: -1.35 } : { x: cx - 1.3, z: -1.25 }
  const rightTent = narrow ? { x: cx + 1.4 * k, z: -1.4 } : { x: cx - 2.9, z: -1.25 }
  const hide = narrow ? { x: rightTent.x, z: rightTent.z, tree: false } : { x: cx + 5.4, z: -0.3, tree: true }
  return {
    narrow,
    outer: !narrow && b.widthClass === 'wide',
    cx,
    half,
    k,
    fire,
    rx,
    seats: SEAT_OFFSETS.map(([x, z]) => ({ x: fire.x + (x * rx) / 2, z: fire.z + z })),
    hammock,
    tentScale,
    wrongTent,
    rightTent,
    hide,
    lost: narrow ? { x: rightTent.x - 0.25 * k, z: rightTent.z - 0.5 } : { x: hide.x - 0.05, z: hide.z - 0.45 },
    hug: narrow ? { x: cx + 0.15 * k, z: -0.05 } : { x: hide.x - 1.9, z: 0.1 },
    van: narrow ? null : { x: cx + 3.7, z: -1.5 },
    hook: narrow ? { x: cx - 0.6 * k, z: -0.95 } : { x: cx + 4.75, z: -0.95 },
    laundry: narrow ? { x0: b.left - 0.2, x1: b.left + 0.8 * k, z: -1.8 } : { x0: cx + 4.9, x1: cx + 6.3, z: -1.25 },
    teapot: { x: fire.x + 0.45, z: fire.z + 0.4 },
    // The camp cat sits under the hammock (the lone friend pets it before the nap).
    cat: { x: hammock.x - (narrow ? 0.22 : 0.4), z: hammock.z + 0.12 },
    duck: narrow ? { x0: cx - 1.6 * k, x1: cx + 1.4 * k, z: 2.0 } : { x0: cx - 5.5, x1: cx + 2.5, z: 2.0 },
    start: { x: fire.x - 0.3, z: fire.z + 0.75 },
    bank: 1.1,
    left: b.left,
    right: b.right,
  }
}

export function clampSpot(L: Marks, s: Spot): Spot {
  return { x: clamp(s.x, L.left + 0.3, L.right - 0.3), z: s.z }
}

/** Nobody stands in the fire: a spot closer than 0.8 is pushed out along its own direction. */
export function clearOfFire(L: Marks, s: Spot): Spot {
  const dx = s.x - L.fire.x
  const dz = s.z - L.fire.z
  const d = Math.hypot(dx, dz)
  if (d >= 0.8) return s
  if (d < 1e-3) return { x: L.fire.x + 0.8, z: s.z }
  return { x: L.fire.x + (dx / d) * 0.8, z: L.fire.z + (dz / d) * 0.8 }
}

/** Fire cushion of person `i` among `n` (3..5) at the fire. */
export const seatOf = (L: Marks, n: number, i: number): Spot => L.seats[(SEAT_ORDER[n] ?? SEAT_ORDER[5])[i]]

/** Where a character stands to peek into a tent (its door faces the camera). */
export const tentDoor = (L: Marks, tent: Spot): Spot => ({ x: tent.x, z: tent.z + 0.36 * L.tentScale + 0.3 })

/** The duo's spots: seats, the pour, the clink, the hammock (one lies, the other sits on its feet). */
export function duoSpots(L: Marks) {
  const S0 = L.seats[0]
  const S1 = L.seats[1]
  const H = L.hammock
  const k = L.k
  return {
    S0,
    S1,
    front: { x: L.fire.x, z: L.fire.z + 0.8 },
    pour: { x: S0.x + 1.0 * k, z: S0.z + 0.12 },
    clink: { x: S0.x + 0.5 * k, z: S0.z + 0.14 },
    hug: { x: S0.x + 0.4 * k, z: S0.z + 0.1 },
    hf0: { x: H.x - 0.25 * k, z: H.z + 0.45 },
    hf1: { x: H.x + 0.4 * k, z: H.z + 0.45 },
    hl0: { x: H.x + 0.4 * k, z: H.z },
    // The second one sits on the end of the hammock, right on the lying friend's feet.
    hl1: { x: H.x + 0.5 * k, z: H.z + 0.1 },
    out1: { x: H.x + 0.95 * k, z: H.z + 0.62 },
  }
}
export type DuoSpots = ReturnType<typeof duoSpots>

/** The poker's way round the fire from its seat (on its own side). */
export function fireSpots(L: Marks, seat: Spot) {
  const side = seat.x >= L.fire.x - 1e-3 ? 1 : -1
  return {
    side,
    via: { x: L.fire.x + side * L.rx * 0.8, z: L.fire.z + 0.3 },
    poke: { x: L.fire.x + side * 0.55 * L.k, z: L.fire.z + 0.32 },
    back: { x: L.fire.x + side * 0.95 * L.k, z: L.fire.z + 0.75 },
  }
}

/** Narrow stage: slot k of n over the whole width, zig-zag over 3 depths (neighbours never share one: every head shows). */
export function zigzag(L: Marks, n: number, k: number): Spot {
  const x0 = L.left + 0.25
  const span = L.right - L.left - 0.5
  return { x: n <= 1 ? L.cx : x0 + (k * span) / (n - 1), z: [0.5, -0.2, -0.85][k % 3] }
}

/** The chat beside the fire: two rows (narrow: the zig-zag). */
export function formation(L: Marks, n: number, i: number): Spot {
  if (L.narrow) return zigzag(L, n, i)
  const per = Math.ceil(n / 2)
  const row = i % 2
  const col = Math.floor(i / 2)
  const sp = Math.min(0.9, 5.6 / per)
  // Beside the fire, not over it.
  const centre = L.fire.x - 2.3
  return clampSpot(L, { x: centre + (col - (per - 1) / 2) * sp + (row === 1 ? sp * 0.5 : 0) - sp * 0.2, z: row === 0 ? 0.35 : -0.75 })
}

/** Search spot of searcher `i`: three groups (by the hammock, the tents, the far side of the fire). */
export function searchSpot(L: Marks, i: number): Spot {
  const g = i % 3
  const r = Math.floor(i / 3)
  if (L.narrow) {
    const k = L.k
    const spots = [
      { x: L.left + 0.35 + r * 0.42 * k, z: 0.55 - (r % 2) * 0.5 },
      { x: L.cx - 0.75 * k + r * 0.45 * k, z: -0.55 - (r % 2) * 0.3 },
      { x: L.right - 0.4 - r * 0.42 * k, z: 0.6 - (r % 2) * 0.45 },
    ]
    return clampSpot(L, spots[g])
  }
  const spots = [
    { x: L.hammock.x + 0.9 + r * 0.6, z: 0.4 - (r % 2) * 0.55 },
    { x: L.wrongTent.x + 0.1 + r * 0.6, z: -0.35 - (r % 2) * 0.3 },
    { x: L.fire.x + 1.8 + r * 0.6, z: 0.6 - (r % 2) * 0.5 },
  ]
  return clampSpot(L, spots[g])
}

/** Place of person `i` in the group hug round the lost friend (the last of `n`). */
export function hugSpot(L: Marks, n: number, i: number): Spot {
  const C = L.hug
  if (L.narrow) {
    // The lost friend takes the middle slot, the others fill the rest of the zig-zag.
    const mid = Math.floor((n - 1) / 2)
    const k = i === n - 1 ? mid : i < mid ? i : i + 1
    const z = zigzag(L, n, k)
    return { x: lerp(z.x, C.x, 0.2), z: z.z }
  }
  const side = i % 2 ? 1 : -1
  const rank = Math.floor(i / 2) + 1
  return clampSpot(L, { x: C.x + side * rank * 0.44, z: C.z + (rank % 2 ? -0.3 : 0.2) })
}

/** Before / after (engine/ambiances.ts): tents on the strip between the fire and the river, the pile by the fire. */
export function ambianceSpots(b: Bounds): AmbianceSpots {
  const L = landmarks(b)
  const hw = L.narrow ? L.half : 4.5
  return onStage(b, { x0: L.cx - hw, x1: L.cx + hw, back: 0.3, front: 0.85 }, { x: L.fire.x, z: 0.6 })
}
