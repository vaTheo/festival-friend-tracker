// Two casts that between them wear all 17 items once (research R31): a = the 9 head and face items,
// b = the 8 others. Each cast mixes "Ma couleur", a fixed colour and "Torse nu". Shared by the
// capture matrix and the @scenes pixel suite so both look at the same people.
import { ITEM_KEYS } from '../../src/domain/outfit'
import { PERSON_COLORS } from '../../src/domain/palette'
import type { SceneKey } from '../../src/domain/scene-pick'
import type { AppData, Outfit, Person } from '../../src/domain/types'
import { festival, stamp } from '../e2e/fixtures'

export const CAST_NAMES = ['Théo', 'Léa', 'Sam', 'Zoé', 'Hugo', 'Inès', 'Max', 'Nina', 'Jade'] as const
export const CAST_KEYS = { a: ITEM_KEYS.slice(0, 9), b: ITEM_KEYS.slice(9) } as const
export type CastName = keyof typeof CAST_KEYS

/** The shirt of the i-th person: own colour, a fixed palette colour, or bare, in turn. */
export function shirtOf(i: number): string {
  return ['own', PERSON_COLORS[(i * 5 + 3) % PERSON_COLORS.length], 'bare'][i % 3]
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
