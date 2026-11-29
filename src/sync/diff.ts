// Changes to queue for one saved local edit: the difference between the document before and
// after it, one Change per item (004 data-model "Diff rules", research R9).
import type { AppData, Attendance, Festival, Person } from '@/domain/types'
import type { Change } from './types'

/** Same own keys holding the same primitive values; stored items are flat records. */
function sameFlat(a: object, b: object): boolean {
  if (a === b) return true
  const x = Object.entries(a)
  const y = new Map(Object.entries(b))
  return x.length === y.size && x.every(([k, v]) => y.has(k) && y.get(k) === v)
}

const pairKey = (a: Pick<Attendance, 'festivalId' | 'personId'>) => `${a.festivalId}:${a.personId}`

function festivalChange(f: Festival): Change {
  const { id, updatedAt, ...data } = f
  return { kind: 'festival', key: `festival:${id}`, id, updatedAt, deleted: false, data }
}

function personChange(p: Person): Change {
  return { kind: 'person', key: `person:${p.id}`, id: p.id, updatedAt: p.updatedAt, deleted: false, data: { name: p.name, color: p.color } }
}

function pairChange(a: Pick<Attendance, 'festivalId' | 'personId'>, updatedAt: string, coming: boolean): Change {
  return { kind: 'attendance', key: `attendance:${a.festivalId}:${a.personId}`, festivalId: a.festivalId, personId: a.personId, updatedAt, coming }
}

/** Upserts for new or changed items and tombstones stamped `now` for removed ones. */
function diffItems<T extends Festival | Person>(
  prev: readonly T[],
  next: readonly T[],
  kind: 'festival' | 'person',
  upsert: (item: T) => Change,
  now: string,
): Change[] {
  const before = new Map(prev.map((item) => [item.id, item]))
  const after = new Set(next.map((item) => item.id))
  const changes: Change[] = []
  for (const item of next) {
    const old = before.get(item.id)
    if (!old || !sameFlat(old, item)) changes.push(upsert(item))
  }
  for (const item of prev) {
    if (after.has(item.id)) continue
    changes.push(
      kind === 'festival'
        ? { kind, key: `festival:${item.id}`, id: item.id, updatedAt: now, deleted: true }
        : { kind, key: `person:${item.id}`, id: item.id, updatedAt: now, deleted: true },
    )
  }
  return changes
}

/**
 * People, then festivals, then attendance, so parents reach the server before their pairs.
 * A pair removed together with its festival or person sends nothing: the server cascades it.
 */
export function diffChanges(prev: AppData, next: AppData, now: string): Change[] {
  if (prev === next) return []
  const changes = [
    ...(prev.people === next.people ? [] : diffItems(prev.people, next.people, 'person', personChange, now)),
    ...(prev.festivals === next.festivals ? [] : diffItems(prev.festivals, next.festivals, 'festival', festivalChange, now)),
  ]
  if (prev.attendance === next.attendance) return changes
  const before = new Set(prev.attendance.map(pairKey))
  const after = new Set(next.attendance.map(pairKey))
  for (const a of next.attendance) if (!before.has(pairKey(a))) changes.push(pairChange(a, a.updatedAt, true))
  const festivals = new Set(next.festivals.map((f) => f.id))
  const people = new Set(next.people.map((p) => p.id))
  for (const a of prev.attendance) {
    if (!after.has(pairKey(a)) && festivals.has(a.festivalId) && people.has(a.personId)) changes.push(pairChange(a, now, false))
  }
  return changes
}
