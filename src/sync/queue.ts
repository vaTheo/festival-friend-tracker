// The waiting queue of local changes: one entry per item key, newest snapshot wins, and a push
// result clears only what was sent (004 data-model "Change", research R9).
import type { Change, PulledFestival, PulledPerson, PulledRows, PushItemResult } from './types'

/** A change replaces the queued entry with the same key in place; new keys are appended. */
export function enqueue(queue: readonly Change[], changes: readonly Change[]): Change[] {
  const next = [...queue]
  const index = new Map(next.map((c, i) => [c.key, i]))
  for (const change of changes) {
    const at = index.get(change.key)
    if (at === undefined) {
      index.set(change.key, next.length)
      next.push(change)
    } else {
      next[at] = change
    }
  }
  return next
}

function addCurrent(rows: PulledRows, key: string, current: PushItemResult['current']): void {
  if (!current) return
  if ('festivalId' in current) rows.attendance.push(current)
  // Festival and person rows share one shape: only the result key tells them apart, and
  // `mergePulled` validates `data` with the stored schema before using it.
  else if (key.startsWith('festival:')) rows.festivals.push(current as PulledFestival)
  else if (key.startsWith('person:')) rows.people.push(current as PulledPerson)
}

/**
 * Removes each answered entry whose queued `updatedAt` still equals the sent one (a newer local
 * edit made during the push stays queued) and returns the stored rows of refused changes.
 */
export function settle(
  queue: readonly Change[],
  sent: readonly Change[],
  results: readonly PushItemResult[],
): { queue: Change[]; current: PulledRows } {
  const sentAt = new Map<string, string>(sent.map((c) => [c.key, c.updatedAt]))
  const answered = new Set<string>()
  const current: PulledRows = { festivals: [], people: [], attendance: [] }
  for (const result of results) {
    if (!sentAt.has(result.key)) continue
    answered.add(result.key)
    if (!result.accepted) addCurrent(current, result.key, result.current)
  }
  const left = queue.filter((c) => !(answered.has(c.key) && sentAt.get(c.key) === c.updatedAt))
  return { queue: left, current }
}

/** The queue cut into consecutive pushes of at most `size` changes. */
export function batches(queue: readonly Change[], size: number): Change[][] {
  const parts: Change[][] = []
  for (let i = 0; i < queue.length; i += size) parts.push(queue.slice(i, i + size))
  return parts
}
