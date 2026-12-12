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
