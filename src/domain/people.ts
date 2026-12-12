// Pure helpers of the People form: the default colour of a new person and the form's starting values.
import { isPaletteColor, PERSON_COLORS } from './palette'
import type { PersonFormValues } from './schema'
import type { Person } from './types'

/** First palette colour nobody uses yet, so new people get distinct dots. */
export function freeColor(people: readonly Pick<Person, 'color'>[]): string {
  const used = new Set(people.map((p) => p.color.toUpperCase()))
  return PERSON_COLORS.find((c) => !used.has(c)) ?? PERSON_COLORS[0]
}

/** Starting values: the person's own colour (also their shirt colour, 009 R12), or the next free one. */
export function personFormDefaults(people: readonly Pick<Person, 'color'>[], editing?: Pick<Person, 'name' | 'color' | 'outfit'>): PersonFormValues {
  if (!editing) return { name: '', color: freeColor(people) }
  return { name: editing.name, color: isPaletteColor(editing.color) ? editing.color.toUpperCase() : '' }
}
