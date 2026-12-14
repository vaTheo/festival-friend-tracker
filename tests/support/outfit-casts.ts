// Two casts that between them wear all 18 items once (research R31): a = the first 9 items (head
// and face), b = the other 9, the star beanie (a head item) among them. Each cast is a legacy 007
// document: shirt "own", a hex shirt of the 12 colours 007 had, or "bare" (009 reads the hex as the
// person's colour, so the cast stays a document 007 could have written). Shared by the capture matrix,
// the @scenes pixel suite and the "007 data" test.
import { ITEM_KEYS } from '../../src/domain/outfit'
import { PERSON_COLORS } from '../../src/domain/palette'
import type { SceneKey } from '../../src/domain/scene-pick'
import type { AppData, Outfit, Person } from '../../src/domain/types'
import { festival, stamp } from '../e2e/fixtures'

export const CAST_NAMES = ['Théo', 'Léa', 'Sam', 'Zoé', 'Hugo', 'Inès', 'Max', 'Nina', 'Jade'] as const
export const CAST_KEYS = { a: ITEM_KEYS.slice(0, 9), b: ITEM_KEYS.slice(9) } as const
export type CastName = keyof typeof CAST_KEYS

/** The 12 colours 007 offered; the legacy hex draw stays inside them (the palette has 20 since 009). */
const LEGACY_COLORS = PERSON_COLORS.slice(0, 12)

/** The shirt of the i-th person as 007 stored it: "own", a legacy hex colour, or "bare", in turn. */
export function shirtOf(i: number): string {
  return ['own', LEGACY_COLORS[(i * 5 + 3) % LEGACY_COLORS.length], 'bare'][i % 3]
}

export const outfitsOf = (cast: CastName): Outfit[] => CAST_KEYS[cast].map((item, i) => ({ shirt: shirtOf(i), item }))

export const castPeople = (cast: CastName): Person[] =>
  CAST_KEYS[cast].map((item, i) => ({
    id: `p-${cast}${i}`,
    name: CAST_NAMES[i],
    color: PERSON_COLORS[i],
    updatedAt: stamp,
    outfit: { shirt: shirtOf(i), item },
  }))

/** The festival the casts attend: four days inside one week (one stage row), under way on `UNDER_WAY`. */
export const castFestival = (scene: SceneKey) =>
  festival({ id: 'f-outfit', name: 'Hellfest', startDate: '2027-06-07', endDate: '2027-06-10', camping: true, scene })

export const UNDER_WAY = new Date(2027, 5, 8, 12, 0, 0)

export function castData(scene: SceneKey, people: Person[]): AppData {
  const f = castFestival(scene)
  return {
    version: 4,
    people,
    festivals: [f],
    attendance: people.map((p) => ({ festivalId: f.id, personId: p.id, updatedAt: stamp })),
  }
}
