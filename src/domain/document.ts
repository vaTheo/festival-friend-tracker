// Pure whole-document helpers shared by the store and the sync merge: attendance cleaning and
// structural sharing between two versions of the same document.
import type { AppData } from './types'

/** Drops attendance rows pointing to a missing festival or person, and duplicate pairs. */
export function cleanAttendance(data: AppData): AppData {
  const festivalIds = new Set(data.festivals.map((f) => f.id))
  const personIds = new Set(data.people.map((p) => p.id))
  const seen = new Set<string>()
  const attendance = data.attendance.filter((a) => {
    const key = JSON.stringify([a.festivalId, a.personId])
    if (seen.has(key) || !festivalIds.has(a.festivalId) || !personIds.has(a.personId)) return false
    seen.add(key)
    return true
  })
  return { ...data, attendance }
}

/** An object that is not an array or null: a JSON record. */
export const isPlainRecord = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function sameEntries(a: object, b: object, nested: boolean): boolean {
  const x = Object.entries(a)
  const y = new Map(Object.entries(b))
  return (
    x.length === y.size &&
    x.every(([k, v]) => {
      const w = y.get(k)
      if (!y.has(k)) return false
      return v === w || (nested && isPlainRecord(v) && isPlainRecord(w) && sameEntries(v, w, false))
    })
  )
}

/**
 * Same own keys holding the same values; key order does not matter (zod rebuilds objects). A plain
 * object field (`Person.outfit`) is compared one level down; anything deeper or an array never matches
 * and would silently lose sharing, so records nest at most one flat object.
 */
export const sameRecord = (a: object, b: object): boolean => sameEntries(a, b, true)

/** `next` with every item equal to its `previous` counterpart (same key) replaced by that object. */
function shareList<T extends object>(previous: T[], next: T[], key: (item: T) => string): T[] {
  const byKey = new Map(previous.map((item) => [key(item), item]))
  let same = previous.length === next.length
  const shared = next.map((item, i) => {
    const old = byKey.get(key(item))
    const kept = old && sameRecord(old, item) ? old : item
    if (kept !== previous[i]) same = false
    return kept
  })
  return same ? previous : shared
}

/**
 * `next` re-using every festival, person, row and array of `previous` it equals: a save
 * re-parses the whole stored document, and new identities everywhere made the calendar and the
 * scenes redo all their work on a single "Je viens".
 */
export function shareUnchanged(previous: AppData, next: AppData): AppData {
  const festivals = shareList(previous.festivals, next.festivals, (f) => f.id)
  const people = shareList(previous.people, next.people, (p) => p.id)
  const attendance = shareList(previous.attendance, next.attendance, (a) => `${a.festivalId} ${a.personId}`)
  const same =
    previous.version === next.version &&
    festivals === previous.festivals &&
    people === previous.people &&
    attendance === previous.attendance
  return same ? previous : { ...next, festivals, people, attendance }
}
