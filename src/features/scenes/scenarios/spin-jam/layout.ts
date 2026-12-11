// Le spin jam, where things stand (spike scenarios/spin-jam/decor.ts landmarks): ONE pure function of
// the stage bounds shared by the backdrop, the accents and the acts. Density at the back and the
// edges, the middle ground clear for the act. Pure numbers, no three.js.
import { clamp } from '@/domain/motion'
import { onStage, type AmbianceSpots, type Bounds } from '@/features/scenes/engine/scenario'

/**
 * World width under which the full meadow (caravan at -5, slackline to 4.95, big top at 5.8) cannot
 * fit: a "medium" phone card or a short three-day stage is laid out as one day.
 */
const FULL_LAYOUT_MIN_WIDTH = 13
/** Station x of the travelling group on seven days, one per loop: middle, left, middle, right. */
const STATIONS = [0, -5, 0, 5]

export interface Landmarks {
  b: Bounds
  half: number
  narrow: boolean
  wide: boolean
  cliff: { x: number; z: number; width: number; height: number }
  fall: { x: number; z: number; width: number; top: number }
  pool: { x: number; z: number; rx: number; rz: number }
  mill: { x: number; z: number; hub: number; r: number }
  bunting: { x0: number; x1: number; y: number; z: number }
  slack: { x0: number; x1: number; y: number; z: number } | null
  caravan: { x: number; z: number } | null
  canopy: { x: number; z: number } | null
  bigTop: { x: number; z: number; scale: number } | null
  /** The dog's beat along the back of the play zone (accent). */
  dog: { x0: number; x1: number; z: number }
  /** Where the lone juggler fetches its poi and hoop (the open prop box at the back). */
  propCrate: { x: number; z: number }
}

export function landmarks(b: Bounds): Landmarks {
  const half = b.width / 2
  const narrow = b.widthClass === 'narrow' || b.width < FULL_LAYOUT_MIN_WIDTH
  const wide = !narrow && b.widthClass === 'wide'
  const fallX = -half + (narrow ? 0.55 : 0.85)
  // The dog trots behind the act, never past the side bushes.
  const dogEdge = half - 0.5
  const dog = narrow ? { x0: -1.3, x1: 1.1 } : wide ? { x0: -8.5, x1: 8.5 } : { x0: -2.2, x1: 2.3 }
  return {
    b,
    half,
    narrow,
    wide,
    cliff: { x: fallX, z: -2.05, width: narrow ? 1.0 : 1.5, height: narrow ? 1.5 : 1.75 },
    fall: { x: fallX, z: -1.74, width: narrow ? 0.38 : 0.46, top: narrow ? 1.4 : 1.62 },
    pool: { x: fallX + 0.05, z: -1.5, rx: narrow ? 0.45 : 0.62, rz: 0.32 },
    mill: { x: half - (narrow ? 0.6 : 1.15), z: -1.85, hub: narrow ? 1.25 : 1.4, r: narrow ? 0.42 : 0.55 },
    bunting: narrow ? { x0: -half + 1.05, x1: half - 1.15, y: 1.72, z: -1.3 } : { x0: -4.3, x1: 4.6, y: 1.85, z: -1.3 },
    slack: narrow ? null : { x0: 2.75, x1: 4.95, y: 0.42, z: -0.95 },
    caravan: narrow ? null : { x: -5.0, z: -1.55 },
    canopy: narrow ? null : { x: -2.7, z: -1.75 },
    // Smaller than the engine default: its stripes were louder than the shirts.
    bigTop: narrow ? null : { x: 5.8, z: -2.15, scale: 0.68 },
    dog: { x0: clamp(dog.x0, -dogEdge, dogEdge), x1: clamp(dog.x1, -dogEdge, dogEdge), z: narrow ? -1.05 : -1.15 },
    propCrate: narrow ? { x: half - 1.4, z: -1.45 } : { x: -1.3, z: -1.45 },
  }
}

/** Group centre for loop k: still on one and three days, travelling between stations on seven. */
export function centre(L: Landmarks, k: number): number {
  return L.wide ? STATIONS[((k % 4) + 4) % 4] : 0
}

/** Before / after (engine/ambiances.ts): tents and the pile in the middle ground, clear of the slackline and the caravan. */
export function ambianceSpots(b: Bounds): AmbianceSpots {
  const L = landmarks(b)
  const hw = L.narrow ? L.half : 2.6
  return onStage(b, { x0: -hw, x1: hw, back: -0.7, front: 0.6 }, { x: 0, z: -0.05 })
}
