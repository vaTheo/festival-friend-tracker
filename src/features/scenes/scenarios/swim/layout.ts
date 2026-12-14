// La baignade, where things stand (spike scenarios/swim/layout.ts): ONE pure function of the stage
// bounds shared by the backdrop, the accents and the characters (jetty, ladder, landing spot,
// waterfall, duck lane, synchro ring). No three.js.
import type { Spot } from '@/domain/motion'
import { onStage, type AmbianceSpots, type Bounds } from '@/features/scenes/engine/scenario'

/** Deck top of the jetty, chest-deep root height, floating-on-the-back root height (world y). */
export const DECK = 0.22
export const CHEST = -0.6
export const FLOAT_Y = 0.04
/** Jetty yaw: local +z (bank -> lake) points right and a little towards the camera. */
export const TURN = 1.25
/** Where the ladder stands along the jetty (0 = bank end, 1 = tip). */
export const LADDER = 0.35
/**
 * Root height of a swimmer tipped head first (dive, 1.2 rad): the head reaches the surface while the
 * submerged body stays shallow enough to be hidden by the still lagoon.
 */
export const DIVE_Y = CHEST + 0.15

/** World width under which the lake takes its one-day layout: the week jetty starts 3.8 left of the middle. */
const WEEK_LAYOUT_MIN_WIDTH = 10
/** Feet span of the prototype's one-day stage; a narrower stage squeezes the one-day lake's x. */
const ONE_DAY_SPAN = 4.12

export interface Layout {
  /** One-day lake (narrow stages and the phone card): a short jetty, every along-x distance × `k`. */
  one: boolean
  k: number
  /** Below 1 on stages narrower than the prototype's one day: the one-day lake's x are scaled by it. */
  squeeze: number
  length: number
  /** Along the jetty (bank -> lake) and its front side (towards the camera). */
  dir: Spot
  normal: Spot
  /** Bank end and tip of the jetty. */
  root: Spot
  tip: Spot
  ladderDeck: Spot
  ladderWater: Spot
  /** Where a jump off the tip lands. */
  land: Spot
  fall: { x: number; z: number; width: number }
  /** Under the waterfall, chest-deep, just in front of the falling water. */
  shower: Spot
  ring: { x: number; z: number; rx: number; rz: number }
  duck: { x0: number; x1: number; z: number }
}

/** Spot at `s` along the jetty (0 = bank end, 1 = tip). */
export function deckAt(L: Pick<Layout, 'root' | 'dir' | 'length'>, s: number): Spot {
  return { x: L.root.x + L.dir.x * L.length * s, z: L.root.z + L.dir.z * L.length * s }
}

export function layout(b: Bounds): Layout {
  const one = b.widthClass === 'narrow' || b.width < WEEK_LAYOUT_MIN_WIDTH
  const squeeze = one ? Math.min(1, (b.right - b.left) / ONE_DAY_SPAN) : 1
  // k scales every along-x distance of the acts (1 day is ~4 units wide).
  const k = one ? 0.6 * squeeze : 1
  const length = one ? 1.5 * squeeze : 2.7
  const dir = { x: Math.sin(TURN), z: Math.cos(TURN) }
  const normal = { x: -dir.z, z: dir.x }
  const root = { x: (one ? -0.35 * squeeze : -1.2) - dir.x * length, z: -0.5 }
  const tip = deckAt({ root, dir, length }, 1)
  const ladderDeck = deckAt({ root, dir, length }, LADDER)
  const ladderWater = { x: ladderDeck.x + normal.x * 0.45, z: ladderDeck.z + normal.z * 0.45 }
  const land = { x: tip.x + (one ? 1.15 * squeeze : 1.7), z: tip.z + (one ? 0.3 : 0.35) }
  // Close to the landing spot (not at the far edge of a week): the swimmers go and shower under it.
  const fall = { x: one ? b.right - 0.2 : Math.min(b.right - 0.9, land.x + 3.6), z: -0.35, width: one ? 0.5 : 0.8 }
  const ring = { x: one ? 0 : 0.8, z: 0.7, rx: Math.max(0.2, Math.min(4, (b.right - b.left) / 2 - 0.5)), rz: 0.6 }
  // Week: right of the waterfall, at least 1.5 long (a 2-day stage has little room there).
  const duckEnd = Math.min(b.right - 1.4, fall.x + 4)
  const duck = one ? { x0: -0.5 * squeeze, x1: 1.0 * squeeze, z: 2.25 } : { x0: Math.min(fall.x + 0.7, duckEnd - 1.5), x1: duckEnd, z: 2.15 }
  return { one, k, squeeze, length, dir, normal, root, tip, ladderDeck, ladderWater, land, fall, shower: { x: fall.x, z: fall.z + 0.4 }, ring, duck }
}

/**
 * Before / after (engine/ambiances.ts): tents and the pile on the bank behind the lagoon, right of the
 * jetty's foot; the pile stays short of the waterfall's cliff (same depth: it would hide faces, 013).
 */
export function ambianceSpots(b: Bounds): AmbianceSpots {
  const L = layout(b)
  const x0 = Math.min(L.root.x + (L.one ? 0.6 : 1), b.right - 1.5)
  const spots = onStage(b, { x0, x1: Math.min(x0 + 9, b.right), back: -1, front: -0.5 }, { x: x0 + 2, z: -0.75 })
  // The cliff stands fall.width + 1 wide around the fall, stones 0.3 round; a face may pass the pile's
  // strip by 0.3 body (engine FACE_OUT) and is 0.22 body round.
  const cliff = L.fall.x - (L.fall.width + 1) / 2 - 0.3 - CLIFF_ROOM * b.characterHeight
  // The pile may start nearer the jetty's foot than the tents (it lies low, the jetty is in front of it).
  const p0 = Math.max(b.left, Math.min(x0, L.root.x + PILE_FROM_ROOT))
  const x1 = Math.max(p0 + 1.5, Math.min(spots.ground.x1, cliff))
  return { ...spots, pile: { ...spots.pile, x: Math.min(spots.pile.x, (p0 + x1) / 2) }, pileGround: { ...spots.ground, x0: p0, x1 } }
}

/** Ground (in character heights) kept between the pile's strip and the waterfall's cliff: FACE_OUT plus a head's radius. */
const CLIFF_ROOM = 0.55
/** The pile's strip starts this far right of the jetty's foot (the tents' strip starts further). */
const PILE_FROM_ROOT = 0.3
