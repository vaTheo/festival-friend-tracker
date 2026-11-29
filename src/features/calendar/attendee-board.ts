// Attendee dots of the calendar bars, outside FullCalendar's event data (T092): a new `events`
// array re-renders every rendered week (~560 ms under SwiftShader), so a "Je viens" click updates
// this board instead and only the bars of the festival it touched re-render.
import { createContext, useCallback, useContext, useSyncExternalStore } from 'react'
import type { Attendance, Person } from '@/domain/types'

const NONE: readonly Person[] = Object.freeze([])

const sameList = (a: readonly Person[], b: readonly Person[]) => a.length === b.length && a.every((p, i) => p === b[i])

/**
 * Festival id → attendees in people order (the bar dot order). A list equal to its `previous`
 * one (same Person objects) keeps that array, so untouched bars keep their props.
 */
export function attendeeLists(
  people: readonly Person[],
  attendance: readonly Attendance[],
  previous?: ReadonlyMap<string, readonly Person[]>,
): Map<string, readonly Person[]> {
  const coming = new Map<string, Set<string>>()
  for (const { festivalId, personId } of attendance) {
    const ids = coming.get(festivalId)
    if (ids) ids.add(personId)
    else coming.set(festivalId, new Set([personId]))
  }
  const lists = new Map<string, readonly Person[]>()
  for (const [festivalId, ids] of coming) {
    const list = people.filter((p) => ids.has(p.id))
    if (list.length === 0) continue
    const before = previous?.get(festivalId)
    lists.set(festivalId, before && sameList(before, list) ? before : list)
  }
  return lists
}

export interface AttendeeBoard {
  /** Attendees of `festivalId`; the same array until that list changes. */
  get(festivalId: string): readonly Person[]
  set(people: readonly Person[], attendance: readonly Attendance[]): void
  subscribe(listener: () => void): () => void
}

export function createAttendeeBoard(people: readonly Person[], attendance: readonly Attendance[]): AttendeeBoard {
  let lists = attendeeLists(people, attendance)
  const listeners = new Set<() => void>()
  return {
    get: (festivalId) => lists.get(festivalId) ?? NONE,
    set(nextPeople, nextAttendance) {
      lists = attendeeLists(nextPeople, nextAttendance, lists)
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const AttendeeBoardContext = createContext<AttendeeBoard | null>(null)

const noSubscription = () => () => {}

/** Attendees of `festivalId` from the nearest board; re-renders only when that list changes. */
export function useFestivalAttendees(festivalId: string): readonly Person[] {
  const board = useContext(AttendeeBoardContext)
  const get = useCallback(() => board?.get(festivalId) ?? NONE, [board, festivalId])
  return useSyncExternalStore(board?.subscribe ?? noSubscription, get, get)
}
