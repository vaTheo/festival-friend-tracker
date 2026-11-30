// Pulled rows and refused-push corrections enter the local document through this one pure merge
// (004 data-model "Merge rules", research R10). The server already chose the latest save; only
// this device's own unsent, newer changes may hold out against a pulled row.
import { cleanAttendance, shareUnchanged } from '@/domain/document'
import { festivalSchema, personSchema } from '@/domain/schema'
import type { AppData, Attendance, Festival, Person } from '@/domain/types'
import type { Change, PulledRows } from './types'

/** A non-tombstone row loses to a queued change of the same key with a strictly newer `updatedAt`. */
function heldLocally(pending: ReadonlyMap<string, Change>, key: string, row: { updatedAt: string; deleted: boolean }): boolean {
  if (row.deleted) return false
  const local = pending.get(key)
  // Parsed, not compared as strings: "…00Z" and "…00.000Z" are the same instant.
  return local !== undefined && Date.parse(local.updatedAt) > Date.parse(row.updatedAt)
}

interface ItemRow {
  id: string
  updatedAt: string
  deleted: boolean
  data: object | null
}

/** Tombstones remove, valid rows replace by id or append, invalid rows are skipped (FR-015). */
function mergeItems<T extends Festival | Person>(
  items: readonly T[],
  rows: readonly ItemRow[],
  kind: 'festival' | 'person',
  parse: (value: unknown) => T | null,
  pending: ReadonlyMap<string, Change>,
): T[] {
  if (rows.length === 0) return [...items]
  const byId = new Map(items.map((item) => [item.id, item]))
  for (const row of rows) {
    if (heldLocally(pending, `${kind}:${row.id}`, row)) continue
    if (row.deleted) {
      byId.delete(row.id)
      continue
    }
    const item = row.data && parse({ ...row.data, id: row.id, updatedAt: row.updatedAt })
    if (item) byId.set(row.id, item)
  }
  return [...byId.values()]
}

function parseFestival(value: unknown): Festival | null {
  const parsed = festivalSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

function parsePerson(value: unknown): Person | null {
  const parsed = personSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/**
 * People, then festivals, then attendance; pairs left without a parent are dropped. Returns
 * `data` itself when nothing changed, so the store writes nothing and React re-renders nothing.
 */
export function mergePulled(data: AppData, pulled: PulledRows, queue: readonly Change[]): AppData {
  if (pulled.festivals.length + pulled.people.length + pulled.attendance.length === 0) return data
  const pending = new Map<string, Change>(queue.map((c) => [c.key, c]))
  const people = mergeItems(data.people, pulled.people, 'person', parsePerson, pending)
  const festivals = mergeItems(data.festivals, pulled.festivals, 'festival', parseFestival, pending)
  const pairs = new Map<string, Attendance>(data.attendance.map((a) => [`${a.festivalId}:${a.personId}`, a]))
  for (const row of pulled.attendance) {
    const key = `${row.festivalId}:${row.personId}`
    if (heldLocally(pending, `attendance:${key}`, row)) continue
    if (row.coming && !row.deleted) pairs.set(key, { festivalId: row.festivalId, personId: row.personId, updatedAt: row.updatedAt })
    else pairs.delete(key)
  }
  const merged = cleanAttendance({ ...data, people, festivals, attendance: [...pairs.values()] })
  return shareUnchanged(data, merged)
}
