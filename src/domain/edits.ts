// The pure edits of the stored document: `(data, …) => AppData`, no storage and no React.
// The store applies them through `update()`, which owns the re-read, the write and the rollback.
import { sameRecord } from '@/domain/document'
import { shirtAsColour } from '@/domain/outfit'
import {
  festivalSchema,
  makePersonFormSchema,
  outfitSchema,
  withoutAutoScene,
  type FestivalFormValues,
  type PersonFormValues,
} from '@/domain/schema'
import { DATA_VERSION, type AppData, type Festival, type IsoDate, type Outfit } from '@/domain/types'

export function emptyData(): AppData {
  return { version: DATA_VERSION, festivals: [], people: [], attendance: [] }
}

interface CreateOptions {
  id: string
  /** ISO timestamp for `updatedAt` (and a festival's `createdAt`). */
  now: string
}

/** Adds a festival from validated form values; who is coming is saved apart (`setAttendees`). */
export function addFestival(data: AppData, values: FestivalFormValues, { id, now }: CreateOptions): AppData {
  const festival: Festival = withoutAutoScene({ ...values, id, createdAt: now, updatedAt: now })
  return { ...data, festivals: [...data.festivals, festival] }
}

/** Replaces a festival's fields from validated form values; keeps id, createdAt and attendance. */
export function updateFestival(data: AppData, id: string, values: FestivalFormValues, now: string): AppData {
  return {
    ...data,
    festivals: data.festivals.map((f) =>
      f.id === id ? withoutAutoScene({ ...values, id, createdAt: f.createdAt, updatedAt: now }) : f,
    ),
  }
}

/** Removes a festival and all its attendance. */
export function deleteFestival(data: AppData, id: string): AppData {
  return {
    ...data,
    festivals: data.festivals.filter((f) => f.id !== id),
    attendance: data.attendance.filter((a) => a.festivalId !== id),
  }
}

/**
 * Marks or unmarks a person as coming ("Je viens" / "Je ne viens plus"); a new pair is stamped `now`.
 * The (festival, person) pair stays unique; unknown ids change nothing.
 */
export function toggleAttendance(data: AppData, festivalId: string, personId: string, now: string): AppData {
  if (!data.festivals.some((f) => f.id === festivalId) || !data.people.some((p) => p.id === personId)) {
    return data
  }
  const isPair = (a: { festivalId: string; personId: string }) =>
    a.festivalId === festivalId && a.personId === personId
  const attendance = data.attendance.some(isPair)
    ? data.attendance.filter((a) => !isPair(a))
    : [...data.attendance, { festivalId, personId, updatedAt: now }]
  return { ...data, attendance }
}

/** Marks a person as coming; already coming or unknown ids change nothing. */
export function markComing(data: AppData, festivalId: string, personId: string, now: string): AppData {
  const coming = data.attendance.some((a) => a.festivalId === festivalId && a.personId === personId)
  return coming ? data : toggleAttendance(data, festivalId, personId, now)
}

/**
 * Sets who is coming to a festival: exactly the given known people, once each.
 * An unknown festival changes nothing; other festivals keep their rows.
 * A pair that stays keeps its row (and `updatedAt`): only new pairs are stamped `now`.
 */
export function setAttendees(data: AppData, festivalId: string, personIds: readonly string[], now: string): AppData {
  if (!data.festivals.some((f) => f.id === festivalId)) return data
  const known = new Set(data.people.map((p) => p.id))
  const ids = [...new Set(personIds)].filter((id) => known.has(id))
  const kept = new Map(data.attendance.filter((a) => a.festivalId === festivalId).map((a) => [a.personId, a]))
  return {
    ...data,
    attendance: [
      ...data.attendance.filter((a) => a.festivalId !== festivalId),
      ...ids.map((personId) => kept.get(personId) ?? { festivalId, personId, updatedAt: now }),
    ],
  }
}

/**
 * Moves a festival to new dates (drag or resize on the calendar), keeping its
 * times, attendance and creation date. Throws when the result breaks the
 * festival rules (end before start, one day with end time before start time).
 */
export function moveFestivalDates(
  data: AppData,
  id: string,
  startDate: IsoDate,
  endDate: IsoDate,
  now: string,
): AppData {
  const festival = data.festivals.find((f) => f.id === id)
  if (!festival) return data
  const moved = festivalSchema.parse({ ...festival, startDate, endDate, updatedAt: now })
  return { ...data, festivals: data.festivals.map((f) => (f.id === id ? moved : f)) }
}

/** Adds a person stamped `now`; throws when the name is taken or the values are invalid. */
export function addPerson(data: AppData, values: PersonFormValues, { id, now }: CreateOptions): AppData {
  const { name, color } = makePersonFormSchema(data.people).parse(values)
  return { ...data, people: [...data.people, { id, name, color, updatedAt: now }] }
}

/** Renames or recolours a person, stamped `now`; throws when the name is taken or the values are invalid. */
export function updatePerson(data: AppData, id: string, values: PersonFormValues, now: string): AppData {
  const { name, color } = makePersonFormSchema(data.people, id).parse(values)
  // Spread: a rename or recolour must keep the outfit, here and, through sync, for the group (007 R5).
  return { ...data, people: data.people.map((p) => (p.id === id ? { ...p, name, color, updatedAt: now } : p)) }
}

/**
 * Saves a person's outfit, stamped `now` (009 contracts/storage.md "Writes"): a picked colour becomes
 * `color` with the shirt `'own'`, in one write. An unknown person, or colour and outfit both equal to the
 * stored ones, changes nothing, so no sync change is queued; the plain look is still a choice.
 */
export function setOutfit(data: AppData, personId: string, outfit: Outfit, now: string): AppData {
  const person = data.people.find((p) => p.id === personId)
  if (!person) return data
  // Same cleaning and reading as a load, so a reload of this save keeps the person's identity.
  const next = shirtAsColour({ ...person, outfit: outfitSchema.parse(outfit) })
  if (person.outfit && next.color === person.color && sameRecord(person.outfit, next.outfit)) return data
  return { ...data, people: data.people.map((p) => (p === person ? { ...next, updatedAt: now } : p)) }
}

/** Removes a person and all their attendance. */
export function deletePerson(data: AppData, id: string): AppData {
  return {
    ...data,
    people: data.people.filter((p) => p.id !== id),
    attendance: data.attendance.filter((a) => a.personId !== id),
  }
}
