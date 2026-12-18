// Zod schemas of the stored document: what is read back from storage or the server is parsed here,
// so every reader sees the same normalised records.
import { z } from 'zod'
import { isValidIsoDate } from './dates'
import { shirtAsColour } from './outfit'
import { isPaletteColor } from './palette'
import { SCENE_KEYS, type SceneKey } from './scene-pick'
import type { Outfit, Person } from './types'

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const COLOR = /^#[0-9A-Fa-f]{6}$/

export const messages = {
  nameRequired: 'Le nom est obligatoire',
  festivalNameTooLong: 'Le nom ne doit pas dépasser 100 caractères',
  personNameTooLong: 'Le nom ne doit pas dépasser 40 caractères',
  startDateRequired: 'La date de début est obligatoire',
  endDateRequired: 'La date de fin est obligatoire',
  invalidDate: 'Date invalide',
  endBeforeStart: 'La date de fin doit être le même jour ou après la date de début',
  invalidTime: 'Heure invalide (format HH:mm)',
  endTimeBeforeStart: "L'heure de fin doit être après l'heure de début",
  invalidUrl: 'Adresse web invalide (elle doit commencer par http:// ou https://)',
  musicStyleTooLong: '60 caractères maximum',
  notesTooLong: '5 000 caractères maximum',
  duplicatePersonName: 'Ce nom existe déjà',
  invalidColor: 'Couleur invalide',
} as const

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== ''
  } catch {
    return false
  }
}

const isoDate = (requiredMessage: string) =>
  z
    .string()
    .min(1, { error: requiredMessage, abort: true })
    .refine(isValidIsoDate, messages.invalidDate)

const festivalName = z
  .string()
  .trim()
  .min(1, messages.nameRequired)
  .max(100, messages.festivalNameTooLong)
const musicStyle = z.string().trim().max(60, messages.musicStyleTooLong)
const notes = z.string().max(5000, messages.notesTooLong)

const time = z.string().regex(TIME, messages.invalidTime)
const url = z.string().refine(isHttpUrl, messages.invalidUrl)

/** Form field: empty string means "not set" and becomes null. */
const optionalTimeInput = z
  .string()
  .trim()
  .refine((v) => v === '' || TIME.test(v), messages.invalidTime)
  .transform((v) => v || null)
const optionalUrlInput = z
  .string()
  .trim()
  .refine((v) => v === '' || isHttpUrl(v), messages.invalidUrl)
  .transform((v) => v || null)

interface FestivalRange {
  startDate: string
  endDate: string
  startTime: string | null
  endTime: string | null
}

/**
 * Cross-field rules, attached to the field the user must fix. `when` lets them
 * run even if unrelated fields are invalid, so every error shows at once.
 */
function withRangeRules<T extends z.ZodType<FestivalRange, unknown>>(schema: T) {
  const fieldsValid =
    (...fields: string[]) =>
    (payload: { issues: readonly { path?: readonly PropertyKey[] }[] }) =>
      !payload.issues.some((issue) => fields.includes(String(issue.path?.[0])))

  return schema
    .refine((f) => f.endDate >= f.startDate, {
      message: messages.endBeforeStart,
      path: ['endDate'],
      when: fieldsValid('startDate', 'endDate'),
    })
    .refine(
      (f) =>
        f.startDate !== f.endDate || !f.startTime || !f.endTime || f.endTime > f.startTime,
      {
        message: messages.endTimeBeforeStart,
        path: ['endTime'],
        when: fieldsValid('startDate', 'endDate', 'startTime', 'endTime'),
      },
    )
}

/**
 * Drops an explicit `scene: undefined` (zod 4 keeps the key): Automatique is stored as no key, so a
 * record read back from storage or the server stays `sameRecord` with the one written.
 */
export function withoutAutoScene<T extends { scene?: SceneKey }>(festival: T): T {
  if (festival.scene !== undefined || !('scene' in festival)) return festival
  const { scene: _auto, ...rest } = festival
  return rest as T
}

/** Add/edit festival form. Input uses '' for empty optional fields; output uses null. */
export const festivalFormSchema = withRangeRules(
  z.object({
    name: festivalName,
    startDate: isoDate(messages.startDateRequired),
    endDate: isoDate(messages.endDateRequired),
    startTime: optionalTimeInput,
    endTime: optionalTimeInput,
    camping: z.boolean(),
    musicStyle,
    volunteering: z.boolean(),
    eventUrl: optionalUrlInput,
    ticketUrl: optionalUrlInput,
    notes,
    scene: z.enum(SCENE_KEYS).optional(),
  }),
)

export type FestivalFormInput = z.input<typeof festivalFormSchema>
export type FestivalFormValues = z.output<typeof festivalFormSchema>

/** A festival as stored in `fft:data`. */
export const festivalSchema = withRangeRules(
  z.object({
    id: z.string().min(1),
    name: festivalName,
    startDate: isoDate(messages.startDateRequired),
    endDate: isoDate(messages.endDateRequired),
    startTime: time.nullable(),
    endTime: time.nullable(),
    camping: z.boolean(),
    musicStyle,
    volunteering: z.boolean(),
    eventUrl: url.nullable(),
    ticketUrl: url.nullable(),
    notes,
    // Tolerant: an unknown key (newer app, typo) reads as Automatique, never invalidates the festival.
    scene: z.enum(SCENE_KEYS).optional().catch(undefined),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  }),
).transform(withoutAutoScene)

const personName = z
  .string()
  .trim()
  .min(1, messages.nameRequired)
  .max(40, messages.personNameTooLong)
const color = z.string().regex(COLOR, messages.invalidColor)

/** A person as stored in `fft:data` version 1, read only to migrate it. */
const personV1Schema = z.object({
  id: z.string().min(1),
  name: personName,
  color,
})

/** Longest outfit value and most extra keys kept: room for a newer app, not for junk. */
const OUTFIT_TEXT_MAX = 40
const OUTFIT_EXTRA_MAX = 16

const isOutfitText = (value: unknown): value is string => typeof value === 'string' && value.length <= OUTFIT_TEXT_MAX

/** Known keys first, then the first 16 extra string values of a newer app; anything else is dropped. */
function keepOutfitExtras({ shirt, item, ...extra }: { shirt: string; item: string; [key: string]: unknown }): Outfit {
  const kept = Object.entries(extra).filter((entry): entry is [string, string] => isOutfitText(entry[1]))
  return { shirt, item, ...Object.fromEntries(kept.slice(0, OUTFIT_EXTRA_MAX)) }
}

/**
 * A stored outfit: any short string is kept, even an item this version does not
 * know, so a save never erases it; display maps unknown values, data is never changed by display.
 */
export const outfitSchema = z
  .looseObject({
    shirt: z.string().max(OUTFIT_TEXT_MAX).catch('own'),
    item: z.string().max(OUTFIT_TEXT_MAX).catch('none'),
  })
  .transform(keepOutfitExtras)

/** Drops an explicit `outfit: undefined` left by `.catch` (zod 4 keeps the key), like `withoutAutoScene`. */
export function withoutAbsentOutfit<T extends { outfit?: Outfit }>(person: T): T {
  if (person.outfit !== undefined || !('outfit' in person)) return person
  const { outfit: _absent, ...rest } = person
  return rest as T
}

export const personSchema = personV1Schema
  .extend({
    updatedAt: z.iso.datetime(),
    // Tolerant: a broken outfit reads as none; it never invalidates the person (a pull would skip it).
    outfit: outfitSchema.optional().catch(undefined),
  })
  .transform(withoutAbsentOutfit)
  // The one door for every person (load, re-read before a save, pull), so readers see `color` only.
  .transform(shirtAsColour)

const sameName = (a: string, b: string) =>
  a.trim().localeCompare(b.trim(), 'fr', { sensitivity: 'accent' }) === 0

/**
 * Add/edit person form. Names are unique ignoring case; `editingId` is the
 * person being edited, who may keep their own name. Colours come from the
 * preset palette.
 */
export function makePersonFormSchema(people: readonly Person[], editingId?: string) {
  return z.object({
    name: personName.refine(
      (name) => !people.some((p) => p.id !== editingId && sameName(p.name, name)),
      messages.duplicatePersonName,
    ),
    color: z.string().refine(isPaletteColor, messages.invalidColor),
  })
}

export type PersonFormValues = z.output<ReturnType<typeof makePersonFormSchema>>

const attendanceV1Schema = z.object({
  festivalId: z.string().min(1),
  personId: z.string().min(1),
})

const attendanceSchema = attendanceV1Schema.extend({ updatedAt: z.iso.datetime() })

/**
 * The stored document (version 4; versions 2 and 3 have the same shape, without any `outfit`, and 2 without
 * any `scene`). Unknown fields are dropped. The version is
 * checked by the store before parsing; orphan and duplicate attendance rows are
 * cleaned by the store, not rejected here.
 */
export const appDataSchema = z.object({
  version: z.number().int(),
  festivals: z.array(festivalSchema),
  people: z.array(personSchema),
  attendance: z.array(attendanceSchema),
})

/** A version 1 document, before people and attendance rows carried `updatedAt`; read only to migrate it. */
export const appDataV1Schema = appDataSchema.extend({
  people: z.array(personV1Schema),
  attendance: z.array(attendanceV1Schema),
})

export type AppDataV1 = z.output<typeof appDataV1Schema>
