// What the four scene harnesses (games, parade, spin-jam, swim) share: the stage sizes, the casts and
// the people changes their tests sample, and the shape of a scene built without its backdrop.
import type * as THREE from 'three'
import type { TimedClick } from '@/domain/motion'
import { PERSON_COLORS } from '@/domain/palette'
import { castMember, peopleChange, type CastMember } from '@/domain/scene-people'
import type { StageSize } from '@/features/scenes/engine/background'
import type { Bounds, Character } from '@/features/scenes/engine/scenario'

const HEIGHT = { height: 150, freeHeight: 95 }
/** A phone one-day cell is about 90 px at the cast minimum; 170 px was the spike's one day. */
export const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  // Phone card: "medium" by width class, but too few world units for the full meadow.
  card: { width: 343, height: 220, freeHeight: 160 },
}
export const SIZE_NAMES = Object.keys(SIZES) as (keyof typeof SIZES)[]

/** n people; past 12 the colours repeat (R4), ids never do. `colourShift` starts further in the palette. */
export function castOf(n: number, colourShift = 0): CastMember[] {
  return Array.from({ length: n }, (_, i) => castMember({ id: `p${i}`, color: PERSON_COLORS[(i + colourShift) % PERSON_COLORS.length], name: `P${i}` }))
}

export const ids = (cast: readonly CastMember[]) => cast.map((m) => m.personId)

/** Cast of n + 1 where the person at `k` leaves at `at`. */
export function leaving(n: number, k: number, at: number) {
  const previous = castOf(n + 1)
  const cast = previous.filter((_, i) => i !== k)
  return { previous, cast, change: peopleChange(ids(previous), ids(cast), at) }
}

/** Cast of n where the last person joins at `at`. */
export function joining(n: number, at: number) {
  const cast = castOf(n)
  const previous = cast.slice(0, n - 1)
  return { previous, cast, change: peopleChange(ids(previous), ids(cast), at) }
}

/** A scene built as a living stage would build it, without the backdrop. */
export interface Direct {
  bounds: Bounds
  /** The scenario's own nodes (characters, leavers, effects), without the backdrop. */
  root: THREE.Group
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}
