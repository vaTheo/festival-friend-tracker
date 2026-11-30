// Pure whole-document helpers shared by the store and the sync merge: attendance cleaning and
// structural sharing between two versions of the same document (T092).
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

/**
 * Same own keys holding the same values (`===`); key order does not matter (zod rebuilds objects).
 * Records must stay flat: a nested object or array field would never match and silently lose sharing.
 */
export function sameRecord(a: object, b: object): boolean {
  const x = Object.entries(a)
  const y = new Map(Object.entries(b))
  return x.length === y.size && x.every(([k, v]) => y.has(k) && y.get(k) === v)
}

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
 * `next` re-using every festival, person, row and array of `previous` it equals (T092): a save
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
