import { describe, expect, test } from 'vitest'
import {
  appDataSchema,
  festivalFormSchema,
  festivalSchema,
  makePersonFormSchema,
  personSchema,
  type FestivalFormInput,
} from '@/domain/schema'
import type { Person } from '@/domain/types'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const validForm: FestivalFormInput = {
  name: '  Hellfest  ',
  startDate: '2027-06-18',
  endDate: '2027-06-21',
  startTime: '14:00',
  endTime: '',
  camping: true,
  musicStyle: 'Metal',
  volunteering: false,
  eventUrl: 'https://hellfest.fr',
  ticketUrl: '',
  notes: '',
}

/** Messages of the issues reported on one field. */
function errorsFor(input: unknown, field: string): string[] {
  const result = festivalFormSchema.safeParse(input)
  if (result.success) return []
  return result.error.issues.filter((i) => i.path[0] === field).map((i) => i.message)
}

describe('festivalFormSchema', () => {
  test('accepts a valid festival and normalises empty values', () => {
    const result = festivalFormSchema.safeParse(validForm)
    expect(result.success).toBe(true)
    expect(result.data).toEqual({
      name: 'Hellfest',
      startDate: '2027-06-18',
      endDate: '2027-06-21',
      startTime: '14:00',
      endTime: null,
      camping: true,
      musicStyle: 'Metal',
      volunteering: false,
      eventUrl: 'https://hellfest.fr',
      ticketUrl: null,
      notes: '',
    })
  })

  test('rejects an empty name', () => {
    expect(errorsFor({ ...validForm, name: '   ' }, 'name')).toEqual(['Le nom est obligatoire'])
  })

  test('rejects a name over 100 characters', () => {
    expect(errorsFor({ ...validForm, name: 'a'.repeat(101) }, 'name')).toEqual([
      'Le nom ne doit pas dépasser 100 caractères',
    ])
  })

  test('rejects an end date before the start date, on the end date field', () => {
    expect(errorsFor({ ...validForm, endDate: '2027-06-17' }, 'endDate')).toEqual([
      'La date de fin doit être le même jour ou après la date de début',
    ])
  })

  test('reports the date error together with other field errors', () => {
    const input = { ...validForm, name: '', endDate: '2027-06-17' }
    expect(errorsFor(input, 'name')).toHaveLength(1)
    expect(errorsFor(input, 'endDate')).toHaveLength(1)
  })

  test('accepts a one-day festival', () => {
    expect(festivalFormSchema.safeParse({ ...validForm, endDate: '2027-06-18' }).success).toBe(true)
  })

  test('rejects a missing or impossible date', () => {
    expect(errorsFor({ ...validForm, startDate: '' }, 'startDate')).toEqual([
      'La date de début est obligatoire',
    ])
    expect(errorsFor({ ...validForm, endDate: '2027-02-30' }, 'endDate')).toEqual(['Date invalide'])
  })

  test('rejects a link that is not an http(s) URL', () => {
    const message = 'Adresse web invalide (elle doit commencer par http:// ou https://)'
    expect(errorsFor({ ...validForm, eventUrl: 'hellfest.fr' }, 'eventUrl')).toEqual([message])
    expect(errorsFor({ ...validForm, ticketUrl: 'ftp://hellfest.fr' }, 'ticketUrl')).toEqual([message])
  })

  test('rejects an end time before the start time on a one-day festival', () => {
    const oneDay = { ...validForm, endDate: '2027-06-18', startTime: '18:00', endTime: '17:00' }
    expect(errorsFor(oneDay, 'endTime')).toEqual(["L'heure de fin doit être après l'heure de début"])
    expect(errorsFor({ ...oneDay, endTime: '18:00' }, 'endTime')).toHaveLength(1)
  })

  test('allows an earlier end time on a multi-day festival', () => {
    const multiDay = { ...validForm, startTime: '18:00', endTime: '02:00' }
    expect(festivalFormSchema.safeParse(multiDay).success).toBe(true)
  })

  test('rejects a malformed time', () => {
    expect(errorsFor({ ...validForm, startTime: '25:00' }, 'startTime')).toEqual([
      'Heure invalide (format HH:mm)',
    ])
  })

  test('limits music style and notes length', () => {
    expect(errorsFor({ ...validForm, musicStyle: 'a'.repeat(61) }, 'musicStyle')).toEqual([
      '60 caractères maximum',
    ])
    expect(errorsFor({ ...validForm, notes: 'a'.repeat(5001) }, 'notes')).toEqual([
      '5 000 caractères maximum',
    ])
  })
})

const people: Person[] = [
  { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD },
  { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD },
]

describe('person schemas', () => {
  test('rejects a duplicate person name, ignoring case and spaces', () => {
    const result = makePersonFormSchema(people).safeParse({ name: ' théo ', color: '#DC2626' })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((i) => i.message)).toEqual(['Ce nom existe déjà'])
  })

  test('allows keeping the same name when editing that person', () => {
    const result = makePersonFormSchema(people, 'p1').safeParse({ name: 'Théo', color: '#DC2626' })
    expect(result.success).toBe(true)
  })

  test('rejects an empty name and a bad colour', () => {
    const result = makePersonFormSchema(people).safeParse({ name: '', color: 'blue' })
    expect(result.error?.issues.map((i) => i.message)).toEqual([
      'Le nom est obligatoire',
      'Couleur invalide',
    ])
  })

  test('rejects a person name over 40 characters', () => {
    expect(personSchema.safeParse({ id: 'x', name: 'a'.repeat(41), color: '#000000' }).success).toBe(
      false,
    )
  })
})

describe('stored document', () => {
  const festival = {
    id: 'f1',
    ...festivalFormSchema.parse(validForm),
    createdAt: '2026-11-27T10:00:00.000Z',
    updatedAt: '2026-11-27T10:00:00.000Z',
  }

  test('accepts the contract example and drops unknown fields', () => {
    const result = appDataSchema.safeParse({
      version: 2,
      festivals: [{ ...festival, extra: 'x' }],
      people: [people[0]],
      attendance: [{ festivalId: 'f1', personId: 'p1', updatedAt: OLD }],
      other: true,
    })
    expect(result.success).toBe(true)
    expect(result.data?.festivals[0]).toEqual(festival)
    expect(result.data).not.toHaveProperty('other')
  })

  test('rejects a stored festival that breaks the rules', () => {
    expect(festivalSchema.safeParse({ ...festival, endDate: '2027-06-01' }).success).toBe(false)
    expect(festivalSchema.safeParse({ ...festival, eventUrl: 'nope' }).success).toBe(false)
  })

  // Feature 006 (R14): `scene` is optional; absent = Automatique.
  test('keeps a known scene', () => {
    expect(festivalSchema.parse({ ...festival, scene: 'swim' })).toEqual({ ...festival, scene: 'swim' })
  })

  // An unknown value (future version, typo) reads as Automatique and never invalidates the
  // festival; no explicit `scene: undefined` key comes out, so `sameRecord` keeps sharing.
  test.each([['volcano'], [null], [42], [undefined]])('scene %j reads as absent, no key left', (scene) => {
    const result = festivalSchema.safeParse({ ...festival, scene })
    expect(result.success).toBe(true)
    expect(result.data).toEqual(festival)
    expect(Object.keys(result.data ?? {})).not.toContain('scene')
  })

  test('a document with an unknown scene stays valid, the others keep theirs', () => {
    const result = appDataSchema.safeParse({
      version: 3,
      festivals: [{ ...festival, scene: 'volcano' }, { ...festival, id: 'f2', scene: 'camp' }],
      people: [],
      attendance: [],
    })
    expect(result.success).toBe(true)
    expect(result.data?.festivals).toEqual([festival, { ...festival, id: 'f2', scene: 'camp' }])
    expect(Object.keys(result.data?.festivals[0] ?? {})).not.toContain('scene')
  })
})

// Feature 007 (data-model.md "Validation summary", research R3): `Person.outfit` is tolerant. It
// never invalidates a person, keeps what a newer app wrote, and never leaves an explicit undefined key.
describe('person outfit', () => {
  const person = people[0]

  // Given a stored person without outfit
  // When it is parsed
  // Then no `outfit` key comes out (plain character)
  test('a person without outfit parses with no outfit key', () => {
    const parsed = personSchema.parse(person)
    expect(parsed).toEqual(person)
    expect(Object.keys(parsed)).not.toContain('outfit')
  })

  test('keeps a known outfit, shirt first then item', () => {
    const parsed = personSchema.parse({ ...person, outfit: { item: 'elf-hat', shirt: 'bare' } })
    expect(parsed.outfit).toEqual({ shirt: 'bare', item: 'elf-hat' })
    expect(Object.keys(parsed.outfit ?? {})).toEqual(['shirt', 'item'])
  })

  // Given an outfit that is not an object
  // When the person is parsed
  // Then the person stays valid, with no outfit key
  test.each([[5], ['elf-hat'], [null], [[]], [['own', 'none']], [true]])('outfit %j reads as absent, no key left', (outfit) => {
    const result = personSchema.safeParse({ ...person, outfit })
    expect(result.success).toBe(true)
    expect(result.data).toEqual(person)
    expect(Object.keys(result.data ?? {})).not.toContain('outfit')
  })

  test.each([
    [{ shirt: 3, item: 'chai' }, { shirt: 'own', item: 'chai' }],
    // 009: a palette hex shirt equal to the person colour (#2563EB) reads as the worn colour.
    [{ shirt: '#2563EB', item: null }, { shirt: 'own', item: 'none' }],
    [{}, { shirt: 'own', item: 'none' }],
    [{ shirt: 'x'.repeat(41), item: 'y'.repeat(41) }, { shirt: 'own', item: 'none' }],
    [{ shirt: 'x'.repeat(40), item: 'y'.repeat(40) }, { shirt: 'x'.repeat(40), item: 'y'.repeat(40) }],
  ])('known keys %j read as %j', (outfit, expected) => {
    expect(personSchema.parse({ ...person, outfit }).outfit).toEqual(expected)
  })

  // Given an item or a shirt this version does not know (newer app)
  // When the person is parsed
  // Then the values are kept as they are: display maps them, data never changes (FR-015)
  test('keeps an unknown item and a hex outside the palette', () => {
    const outfit = { shirt: '#123456', item: 'jetpack' }
    expect(personSchema.parse({ ...person, outfit }).outfit).toEqual(outfit)
  })

  // Feature 009 (research R3, contracts/storage.md "Migration table"): a 007 hex shirt is the person
  // colour once read, so every reader reads `color` only; unknown values stay as stored.
  // Given a 007 person whose shirt is a palette colour other than theirs
  // When it is parsed
  // Then the shirt colour becomes the person colour (palette case) and the shirt reads "own"
  test('a palette hex shirt reads as the person colour', () => {
    const parsed = personSchema.parse({ ...person, outfit: { shirt: '#dc2626', item: 'chai', glow: 'neon' } })
    expect(parsed).toEqual({ ...person, color: '#DC2626', outfit: { shirt: 'own', item: 'chai', glow: 'neon' } })
  })

  test('a hex shirt equal to the person colour, in any case, keeps the colour', () => {
    const parsed = personSchema.parse({ ...person, outfit: { shirt: '#2563eb', item: 'none' } })
    expect(parsed).toEqual({ ...person, outfit: { shirt: 'own', item: 'none' } })
  })

  test.each([['own'], ['bare'], ['#123456'], ['cape']])('shirt %j is kept, colour unchanged', (shirt) => {
    const parsed = personSchema.parse({ ...person, outfit: { shirt, item: 'none' } })
    expect(parsed).toEqual({ ...person, outfit: { shirt, item: 'none' } })
  })

  // Two reads of the same stored person compare equal, so an unchanged pull writes nothing.
  test('reading a read person again gives the same person', () => {
    const once = personSchema.parse({ ...person, outfit: { shirt: '#DC2626', item: 'poi' } })
    expect(personSchema.parse(once)).toEqual(once)
  })

  test('keeps extra string keys of at most 40 chars, drops the others', () => {
    const outfit = {
      shirt: 'own',
      item: 'none',
      feet: 'boots',
      long: 'z'.repeat(41),
      edge: 'e'.repeat(40),
      count: 3,
      nested: { a: 'b' },
      list: ['a'],
      empty: null,
    }
    expect(personSchema.parse({ ...person, outfit }).outfit).toEqual({
      shirt: 'own',
      item: 'none',
      feet: 'boots',
      edge: 'e'.repeat(40),
    })
  })

  test('keeps at most 16 extra keys, the first ones', () => {
    const extras = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, `v${i}`]))
    const parsed = personSchema.parse({ ...person, outfit: { shirt: 'own', item: 'none', ...extras } })
    expect(Object.keys(parsed.outfit ?? {})).toEqual(['shirt', 'item', ...Array.from({ length: 16 }, (_, i) => `k${i}`)])
  })

  // Given a document whose people carry good, odd and broken outfits
  // When it is parsed
  // Then every person is valid; only the broken outfit is gone
  test('an outfit never makes a document invalid', () => {
    const result = appDataSchema.safeParse({
      version: 4,
      festivals: [],
      people: [
        { ...people[0], outfit: { shirt: 'bare', item: 'poi' } },
        { ...people[1], outfit: 'broken' },
      ],
      attendance: [],
    })
    expect(result.success).toBe(true)
    expect(result.data?.people).toEqual([{ ...people[0], outfit: { shirt: 'bare', item: 'poi' } }, people[1]])
  })
})
