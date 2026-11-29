// T092: a "Je viens" click must not hand FullCalendar a new `events` array (that re-renders all ~105
// weeks, ~560 ms under SwiftShader). Bar dots read their attendees from a board instead: an
// attendance change re-renders only the bars of the festival it touched.
import { act, cleanup, render } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import type { Attendance, Person } from '@/domain/types'
import {
  AttendeeBoardContext,
  attendeeLists,
  createAttendeeBoard,
  useFestivalAttendees,
} from '@/features/calendar/attendee-board'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const theo: Person = { id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD }
const lea: Person = { id: 'p2', name: 'Léa', color: '#16A34A', updatedAt: OLD }
const sam: Person = { id: 'p3', name: 'Sam', color: '#EA580C', updatedAt: OLD }
const people = [theo, lea, sam]

const going = (festivalId: string, ...persons: Person[]): Attendance[] =>
  persons.map((p) => ({ festivalId, personId: p.id, updatedAt: OLD }))

afterEach(cleanup)

describe('attendeeLists', () => {
  // Given attendance rows stored in any order
  // When the lists are built
  // Then each festival lists its attendees in people order, as the bar dots show them
  test('lists attendees per festival in people order', () => {
    const lists = attendeeLists(people, [...going('f1', sam, theo), ...going('f2', lea)])
    expect(lists.get('f1')).toEqual([theo, sam])
    expect(lists.get('f2')).toEqual([lea])
    expect(lists.get('f3')).toBeUndefined()
  })

  // Given the lists of 50 festivals, then one attendee removed from one of them
  // When the lists are rebuilt from the previous ones
  // Then only that festival gets a new array: every other bar keeps its props and skips the render
  test('an attendance change keeps the arrays of untouched festivals', () => {
    const ids = Array.from({ length: 50 }, (_, i) => `f${i}`)
    const attendance = ids.flatMap((id) => going(id, theo, lea, sam))
    const before = attendeeLists(people, attendance)
    const after = attendeeLists(people, attendance.filter((a) => !(a.festivalId === 'f7' && a.personId === lea.id)), before)
    expect(after.get('f7')).toEqual([theo, sam])
    expect(after.get('f7')).not.toBe(before.get('f7'))
    for (const id of ids.filter((id) => id !== 'f7')) expect(after.get(id)).toBe(before.get(id))
  })

  // Given a person renamed (new object, same id)
  // When the lists are rebuilt from the previous ones
  // Then every festival that person attends gets a new array (robustness: identity, not id, decides)
  test('a changed person renews the lists they appear in', () => {
    const before = attendeeLists(people, [...going('f1', theo), ...going('f2', lea)])
    const renamed = { ...theo, name: 'Théodore' }
    const after = attendeeLists([renamed, lea, sam], [...going('f1', theo), ...going('f2', lea)], before)
    expect(after.get('f1')).toEqual([renamed])
    expect(after.get('f2')).toBe(before.get('f2'))
  })
})

describe('useFestivalAttendees', () => {
  // Given two bars, of f1 and f2, reading one board
  // When Théo stops coming to f1
  // Then f1's bar re-renders with its new list and f2's bar does not render at all
  test('an attendance change re-renders only the bars of that festival', () => {
    const board = createAttendeeBoard(people, [...going('f1', theo, lea), ...going('f2', sam)])
    const renders: Record<string, number> = { f1: 0, f2: 0 }
    const seen: Record<string, string> = {}
    function Bar({ id }: { id: string }) {
      const attendees = useFestivalAttendees(id)
      renders[id]++
      seen[id] = attendees.map((p) => p.name).join(',')
      return null
    }
    const tree = (): ReactNode =>
      createElement(AttendeeBoardContext.Provider, { value: board }, createElement(Bar, { id: 'f1' }), createElement(Bar, { id: 'f2' }))
    render(tree())
    expect(seen).toEqual({ f1: 'Théo,Léa', f2: 'Sam' })
    const before = { ...renders }

    act(() => board.set(people, [...going('f1', lea), ...going('f2', sam)]))

    expect(seen.f1).toBe('Léa')
    expect(renders.f1).toBe(before.f1 + 1)
    expect(renders.f2).toBe(before.f2)
  })

  // Given a bar outside any board (FestivalBar unit tests, or a festival without attendees)
  // When it reads its attendees
  // Then it gets the same empty list on every render (no new identity, no render loop)
  test('a festival without attendees reads one stable empty list', () => {
    const board = createAttendeeBoard(people, [])
    expect(board.get('f9')).toEqual([])
    expect(board.get('f9')).toBe(board.get('f1'))
  })
})
