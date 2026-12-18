// Where the shared before/after acts stand: the tents in pairs on the scene's ground
// and the sleep pile that keeps every face seen. Pure layout, no Three.js.
import { clamp, lerp, type Spot } from '@/domain/motion'
import type { AmbianceSpots, Bounds } from './scenario'

// Tents (scale of the scenery dome tent) and campers: two per tent, one at each side.
export const TENT_SCALE = 0.95
const TENT_GAP = 1.7
export const PAIR_DX = 0.55
export const PERSON_DZ = 0.2
// The pile: spoons. Everyone lies the same way, pressed together, each one a little behind and
// towards the heads, so the faces make a staircase (the camera barely tilts: depth alone hides a
// face). Friends who do not fit lie with their head on the front one's legs, or doze sitting behind.
// Sizes are in bodies (character heights).
/** Head centre from a lying sleeper's body middle, and from its feet. */
const HEAD_FROM_MID = 0.24
const HEAD_REACH = 0.74
/** Step between two spoons' heads: a face width and a little air. */
const SPOON_STEP = 0.47
/** Depth between two spoons, and the most the whole row may take. */
const SPOON_DZ = 0.06
const SPOON_DEPTH = 0.45
/** A sleeper on the front one's legs: its slot's head that far past the front face, lying flat. Its
 * head end is raised by this pitch (radians) about its feet, which stay on the ground: its head lands
 * on the front one's lap (thighs and hips). A lift of the whole body left its legs in the air (owner). */
const ON_LEGS_REACH = 0.42
const ON_LEGS_PITCH = 0.56
/** A sitter's middle stays this far past an on-legs face, towards the heads' side. */
const ON_LEGS_CLEAR = 0.62
/** Sitters doze behind the spoons, these far apart (widest that fits first) and this far back; a sitter's head top over its seat. */
const SIT_STEPS = [0.6, 0.5, 0.4]
const SIT_BACK = 0.25
/** The sitters' row sits this far from the spoons' middles towards their feet: the feet, not the faces, stay on the ground strip. */
const SIT_TOWARDS_FEET = 0.25
export const SIT_TOP = 0.9
export const LYING_TOP = 0.37
const FACE_OUT = 0.3

export type Ground = AmbianceSpots['ground']

/** A sleeper's place in the pile: body middle (x, z) lying flat, head end raised by `pitch`, head side (-1 left); a sitter turns towards `dir`. */
export interface PileSlot extends Spot {
  pitch: number
  dir: -1 | 1
  sit: boolean
}

/** Tent spots on `ground`, two campers each: up to three staggered rows, at most TENT_GAP apart. */
export function tentSpots(ground: Ground, count: number): Spot[] {
  const lo = Math.min(ground.x0 + PAIR_DX, (ground.x0 + ground.x1) / 2)
  const span = Math.max(0, ground.x1 - PAIR_DX - lo)
  const depth = ground.front - ground.back - PERSON_DZ
  const fit = Math.floor(span / TENT_GAP) + 1
  const rows = clamp(Math.ceil(count / fit), 1, depth >= 0.8 ? 3 : depth >= 0.35 ? 2 : 1)
  const back = ground.back
  const front = Math.max(back, ground.front - PERSON_DZ)
  return Array.from({ length: count }, (_, k) => {
    const row = k % rows
    const inRow = Math.ceil((count - row) / rows)
    const j = Math.floor(k / rows)
    const gap = inRow > 1 ? Math.min(TENT_GAP, span / (inRow - 1 + (rows > 1 ? 0.5 : 0))) : 0
    const stagger = rows > 1 && row % 2 === 1 ? gap / 2 : 0
    const width = (inRow - 1) * gap + (rows > 1 ? gap / 2 : 0)
    const x = lo + (span - width) / 2 + j * gap + stagger
    return { x, z: rows > 1 ? lerp(back, front, row / (rows - 1)) : (back + front) / 2 }
  })
}

/**
 * The sleep pile of `n` around `pile` on `ground`, under `room` (height free above the ground), heads
 * towards `head`: spoons on the ground, one lying on the front one's legs, sitters behind.
 * Every face stays seen and everyone rests on the ground or on someone (the owner asked for it).
 */
export function pileSlots(ground: Ground, pile: Spot, n: number, body = 1.4, room = Infinity, half = Infinity, head: -1 | 1 = -1): PileSlot[] {
  const found = fittedPile(ground, pile, n, body, room, half, head)
  if (found) return found
  // Nothing keeps everyone seen (a small stage): a third doze sitting behind (their faces stay above),
  // the rest as spoons, all squeezed onto the stage; faces overlap (owner: fine there).
  const depth = Math.max(0, ground.front - ground.back)
  const sitters = n >= 3 && SIT_TOP * body <= room ? Math.ceil(n / 3) : 0
  const shape = pileShape(n - sitters, 0, sitters, body, clamp(pile.z + depth / 4, ground.back, ground.front), depth, head, ground, SIT_STEPS[SIT_STEPS.length - 1])
  return squeezed(shape, feasible(shape, ground, half, body), ground, half, body, pile.x)
}

/** The pile of `n` that keeps every face seen and everyone resting on something, or null when none fits. */
function fittedPile(ground: Ground, pile: Spot, n: number, body: number, room: number, half: number, head: -1 | 1): PileSlot[] | null {
  const depth = Math.max(0, ground.front - ground.back)
  const front = clamp(pile.z + depth / 4, ground.back, ground.front)
  const wanted = n >= 3 ? Math.ceil(n / 4) : 0
  const sitRoom = SIT_TOP * body <= room
  // Sitters: the wanted share first, more if the spoons are full, fewer as a last resort.
  const sitterCounts = [...Array.from({ length: n - wanted + 1 }, (_, k) => wanted + k), ...Array.from({ length: wanted }, (_, k) => wanted - 1 - k)]
  for (const sitters of sitRoom ? sitterCounts : [0]) {
    const lying = n - sitters
    // One friend at most lies on the front one's legs: a second would lie past its feet, on nothing.
    for (const onLegs of lying > 2 ? [1, 0] : [0]) {
      // Sitters spread out when the stage allows (room for hats between them), closer on small stages.
      for (const step of SIT_STEPS) {
        const shape = pileShape(lying - onLegs, onLegs, sitters, body, front, depth, head, ground, step)
        const span = feasible(shape, ground, half, body)
        if (span.lo <= span.hi) return placed(shape, clamp(pile.x, span.lo, span.hi))
      }
    }
  }
  return null
}

interface Interval {
  lo: number
  hi: number
}

const placed = (slots: PileSlot[], cx: number) => slots.map((s) => ({ ...s, x: s.x + cx }))

/**
 * Slots around x = 0 (the front face): `spoons` lying, `onLegs` (0 or 1) lying on the front one's legs, `sitters`
 * dozing behind the spoons.
 */
function pileShape(spoons: number, onLegs: number, sitters: number, body: number, at: number, depth: number, head: -1 | 1, ground: Ground, sitStep: number): PileSlot[] {
  const slots: PileSlot[] = []
  // With sitters, the spoons leave SIT_BACK of the ground's depth for their row (never inside a body).
  const spoonDepth = clamp(depth - (sitters > 0 ? SIT_BACK * body : 0), 0, SPOON_DEPTH * body)
  const dz = spoons > 1 ? Math.min(SPOON_DZ * body, spoonDepth / (spoons - 1)) : 0
  // The whole pile (spoons, then the sitters' row) stays on the ground strip in depth.
  const deep = (spoons - 1) * dz + (sitters > 0 ? SIT_BACK * body : 0)
  const front = clamp(at, Math.min(ground.front, ground.back + deep), ground.front)
  const back = ground.back
  for (let k = 0; k < spoons; k++) {
    const face = head * k * SPOON_STEP * body
    slots.push({ x: face - head * HEAD_FROM_MID * body, z: front - k * dz, pitch: 0, dir: head, sit: false })
  }
  // On the legs: a head past the front face on the feet side, lying the same way, feet on the ground,
  // head end raised onto the front one's lap.
  if (onLegs > 0) {
    const face = -head * ON_LEGS_REACH * body
    slots.push({ x: face - head * HEAD_FROM_MID * body, z: front, pitch: ON_LEGS_PITCH, dir: head, sit: false })
  }
  // Sitters behind the lying bodies (on the ground strip; their faces show above the pile), turned a
  // little in turn.
  const rowZ = Math.max(back, front - (spoons - 1) * dz - SIT_BACK * body)
  const middle = spoons > 0 ? slots.slice(0, spoons).reduce((sum, t) => sum + t.x, 0) / spoons - head * SIT_TOWARDS_FEET * body : 0
  // Never behind the ones lying on the legs: their raised faces would hide a sitter's. The row moves
  // to the heads' side of the nearest one's face (ON_LEGS_CLEAR past it).
  const step = sitStep * body
  let start = middle - ((sitters - 1) / 2) * step
  if (onLegs > 0) {
    const clear = -head * (ON_LEGS_REACH - ON_LEGS_CLEAR) * body
    start = head === 1 ? Math.max(start, clear) : Math.min(start, clear - (sitters - 1) * step)
  }
  for (let k = 0; k < sitters; k++) slots.push({ x: start + k * step, z: rowZ, pitch: 0, dir: k % 2 === 0 ? 1 : -1, sit: true })
  return slots
}

/** The pile middles that keep every foot on `ground` and every head within `half` of the stage middle and near `ground`. */
function feasible(slots: readonly PileSlot[], ground: Ground, half: number, body: number): Interval {
  let lo = -Infinity
  let hi = Infinity
  for (const s of slots) {
    const feet = s.sit ? s.x : s.x - (s.dir * body) / 2
    const face = s.sit ? s.x : feet + s.dir * HEAD_REACH * body
    // Faces may pass the clear strip by FACE_OUT only: further, the scene's decor would hide them.
    lo = Math.max(lo, ground.x0 - feet, -half - face, ground.x0 - FACE_OUT * body - face)
    hi = Math.min(hi, ground.x1 - feet, half - face, ground.x1 + FACE_OUT * body - face)
  }
  return { lo, hi }
}

/** The fallback: the pile squeezed closer until it fits the stage (faces overlap: owner OK there), never one spot twice. */
function squeezed(slots: PileSlot[], span: Interval, ground: Ground, half: number, body: number, at: number): PileSlot[] {
  if (span.lo <= span.hi) return placed(slots, clamp(at, span.lo, span.hi))
  // Down to 2 % of the spacing: still never one spot twice (each step keeps them apart).
  for (let k = 0.9; k > 0.02; k *= 0.8) {
    const tight = slots.map((s) => ({ ...s, x: slots[0].x + (s.x - slots[0].x) * k }))
    const sp = feasible(tight, ground, half, body)
    if (sp.lo <= sp.hi) return placed(tight, clamp(at, sp.lo, sp.hi))
  }
  return placed(slots, (span.lo + span.hi) / 2)
}

/** The scene's ground inside the feet range, widened (still on stage) to hold one sleeper lying across. */
export function roomy(g: Ground, b: Bounds, body: number): Ground {
  const need = Math.min(body + 0.1, b.right - b.left)
  const x0 = Math.max(g.x0, b.left)
  const x1 = Math.min(g.x1, b.right)
  if (x1 - x0 >= need) return { ...g, x0, x1 }
  const lo = clamp((x0 + x1) / 2 - need / 2, b.left, b.right - need)
  return { ...g, x0: lo, x1: lo + need }
}
