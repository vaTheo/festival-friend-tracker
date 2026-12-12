// Feature 004 (FR-013–FR-016, research R10, SC-009): pulled rows and refused-push corrections enter
// the local document through one pure merge, per data-model.md "Merge rules".
import { describe, expect, test } from 'vitest'
import type { AppData, Festival, Person } from '@/domain/types'
import { diffChanges } from '@/sync/diff'
import { mergePulled } from '@/sync/merge'
import type { Change, FestivalData, PulledAttendance, PulledFestival, PulledPerson, PulledRows } from '@/sync/types'
import { bigData } from '../support/big-data'

const OLD = '2027-05-01T10:00:00.000Z'
const PULLED = '2027-06-01T08:00:00.000Z'
const LOCAL = '2027-06-01T09:00:00.000Z'

const festival = (id: string, fields: Partial<Festival> = {}): Festival => ({
  id,
  name: id,
  startDate: '2027-06-18',
  endDate: '2027-06-21',
  startTime: null,
  endTime: null,
  camping: false,
  musicStyle: '',
  volunteering: false,
  eventUrl: null,
  ticketUrl: null,
  notes: '',
  createdAt: OLD,
  updatedAt: OLD,
  ...fields,
})

const person = (id: string, fields: Partial<Person> = {}): Person => ({ id, name: id, color: '#2563EB', updatedAt: OLD, ...fields })

const dataOf = ({ id: _id, updatedAt: _updatedAt, ...data }: Festival): FestivalData => data
const pulledFestival = (f: Festival, deleted = false): PulledFestival =>
  deleted ? { id: f.id, updatedAt: f.updatedAt, deleted, data: null } : { id: f.id, updatedAt: f.updatedAt, deleted, data: dataOf(f) }
const pulledPerson = (p: Person, deleted = false): PulledPerson =>
  deleted
    ? { id: p.id, updatedAt: p.updatedAt, deleted, data: null }
    : { id: p.id, updatedAt: p.updatedAt, deleted, data: { name: p.name, color: p.color } }
const pulledPair = (festivalId: string, personId: string, coming = true, deleted = false): PulledAttendance => ({
  festivalId,
  personId,
  updatedAt: PULLED,
  coming,
  deleted,
})

const none: PulledRows = { festivals: [], people: [], attendance: [] }
const pull = (rows: Partial<PulledRows>): PulledRows => ({ ...none, ...rows })

const base: AppData = {
  version: 2,
  festivals: [festival('f1'), festival('f2')],
  people: [person('p1'), person('p2')],
  attendance: [
    { festivalId: 'f1', personId: 'p1', updatedAt: OLD },
    { festivalId: 'f2', personId: 'p2', updatedAt: OLD },
  ],
}

describe('mergePulled', () => {
  // Given a document
  // When the pull is empty, or brings rows equal to what is stored
  // Then the very same object comes back, so the store writes nothing
  test('nothing changed returns the same object', () => {
    expect(mergePulled(base, none, [])).toBe(base)
    const echo = pull({
      festivals: base.festivals.map((f) => pulledFestival(f)),
      people: base.people.map((p) => pulledPerson(p)),
      attendance: base.attendance.map((a) => ({ ...pulledPair(a.festivalId, a.personId), updatedAt: a.updatedAt })),
    })
    expect(mergePulled(base, echo, [])).toBe(base)
  })

  // Given a document
  // When a new festival and an edited person are pulled
  // Then the festival is appended and the person replaced, other items keep their objects
  test('new and edited items applied', () => {
    const added = festival('f3', { name: 'Hellfest', updatedAt: PULLED })
    const renamed = person('p1', { name: 'Théo', updatedAt: PULLED })
    const merged = mergePulled(base, pull({ festivals: [pulledFestival(added)], people: [pulledPerson(renamed)] }), [])
    expect(merged.festivals).toEqual([...base.festivals, added])
    expect(merged.people).toEqual([renamed, base.people[1]])
    expect(merged.festivals[0]).toBe(base.festivals[0])
    expect(merged.attendance).toBe(base.attendance)
  })

  // Given a festival and a person with pairs
  // When their tombstones are pulled
  // Then both are removed with all their pairs
  test('tombstones remove the item and its pairs', () => {
    const merged = mergePulled(
      base,
      pull({ festivals: [pulledFestival(festival('f1'), true)], people: [pulledPerson(person('p2'), true)] }),
      [],
    )
    expect(merged.festivals.map((f) => f.id)).toEqual(['f2'])
    expect(merged.people.map((p) => p.id)).toEqual(['p1'])
    expect(merged.attendance).toEqual([])
  })

  // Given a pull with one invalid festival (end before start) and one valid
  // When merged
  // Then the invalid row is skipped and the valid one applied (FR-015)
  test('invalid festival skipped, others applied', () => {
    const bad = festival('f3', { startDate: '2027-07-10', endDate: '2027-07-01', updatedAt: PULLED })
    const good = festival('f4', { updatedAt: PULLED })
    const merged = mergePulled(base, pull({ festivals: [pulledFestival(bad), pulledFestival(good)] }), [])
    expect(merged.festivals.map((f) => f.id)).toEqual(['f1', 'f2', 'f4'])
    const noData = { id: 'f5', updatedAt: PULLED, deleted: false, data: null }
    expect(mergePulled(base, pull({ festivals: [noData] }), [])).toBe(base)
  })

  // Given a local rename still waiting in the queue, newer than the pulled rename
  // When the pulled row arrives
  // Then the local value stays (it will win on the server)
  test('pending newer local change wins over a pulled row', () => {
    const local = { ...base, people: [person('p1', { name: 'Local', updatedAt: LOCAL }), base.people[1]] }
    const queue: Change[] = diffChanges(base, local, LOCAL)
    const merged = mergePulled(local, pull({ people: [pulledPerson(person('p1', { name: 'Distant', updatedAt: PULLED }))] }), queue)
    expect(merged).toBe(local)
    const olderQueue: Change[] = [{ ...queue[0], updatedAt: '2027-01-01T00:00:00.000Z' }]
    expect(mergePulled(local, pull({ people: [pulledPerson(person('p1', { name: 'Distant', updatedAt: PULLED }))] }), olderQueue).people[0].name).toBe(
      'Distant',
    )
  })

  // Given a pending local "Je ne viens plus" newer than a pulled "coming" for the same pair
  // When merged
  // Then the pair stays removed
  test('pending newer attendance change wins', () => {
    const local = { ...base, attendance: [base.attendance[1]] }
    const queue = diffChanges(base, local, LOCAL)
    expect(mergePulled(local, pull({ attendance: [pulledPair('f1', 'p1')] }), queue)).toBe(local)
  })

  // Given a pending local edit of a festival
  // When the festival's tombstone is pulled
  // Then the tombstone wins: the festival and its pairs are gone
  test('a pulled tombstone wins over a pending edit', () => {
    const local = { ...base, festivals: [festival('f1', { notes: 'edit', updatedAt: LOCAL }), base.festivals[1]] }
    const queue = diffChanges(base, local, LOCAL)
    const merged = mergePulled(local, pull({ festivals: [{ id: 'f1', updatedAt: PULLED, deleted: true, data: null }] }), queue)
    expect(merged.festivals.map((f) => f.id)).toEqual(['f2'])
    expect(merged.attendance).toEqual([base.attendance[1]])
  })

  // Given two stored pairs
  // When one is pulled with coming: false and the other as a tombstone
  // Then both pairs are removed
  test('coming: false and deleted remove the pair', () => {
    const merged = mergePulled(base, pull({ attendance: [pulledPair('f1', 'p1', false), pulledPair('f2', 'p2', false, true)] }), [])
    expect(merged.attendance).toEqual([])
  })

  // Given a pull bringing a new festival, a new person and their pair
  // When merged
  // Then the pair is kept, stamped with its pulled updatedAt
  test('pair for parents arriving in the same pull is kept', () => {
    const merged = mergePulled(
      base,
      pull({
        festivals: [pulledFestival(festival('f3', { updatedAt: PULLED }))],
        people: [pulledPerson(person('p3', { updatedAt: PULLED }))],
        attendance: [pulledPair('f3', 'p3')],
      }),
      [],
    )
    expect(merged.attendance).toContainEqual({ festivalId: 'f3', personId: 'p3', updatedAt: PULLED })
  })

  // Given a pull with a pair whose festival is unknown locally and not in the pull
  // When merged
  // Then the orphan pair is dropped and nothing changes
  test('orphan pair dropped', () => {
    expect(mergePulled(base, pull({ attendance: [pulledPair('f9', 'p1')] }), [])).toBe(base)
  })

  // Given a person named "p1" already stored
  // When another device's person with the same name is pulled
  // Then both people are kept (spec edge case: duplicate names after a merge)
  test('duplicate person name accepted', () => {
    const merged = mergePulled(base, pull({ people: [pulledPerson(person('p9', { name: 'p1', updatedAt: PULLED }))] }), [])
    expect(merged.people.map((p) => p.name)).toEqual(['p1', 'p2', 'p1'])
  })

  // Feature 006 (R14, contracts/storage.md): `scene` travels inside the festival `data` like any field.
  // Given a local edit choosing a scene, sent as its queued change
  // When another device pulls that row (server echoes `data` as opaque JSON)
  // Then the festival arrives with its scene, and a second pull of the same row changes nothing
  test('scene survives a sync round trip', () => {
    const local = { ...base, festivals: [festival('f1', { scene: 'swim', updatedAt: LOCAL }), base.festivals[1]] }
    const [change] = diffChanges(base, local, LOCAL)
    expect(change.kind === 'festival' && !change.deleted && change.data.scene).toBe('swim')
    if (change.kind !== 'festival' || change.deleted) throw new Error('festival upsert expected')
    const row: PulledFestival = { id: change.id, updatedAt: change.updatedAt, deleted: false, data: JSON.parse(JSON.stringify(change.data)) }
    const merged = mergePulled(base, pull({ festivals: [row] }), [])
    expect(merged.festivals[0]).toEqual(local.festivals[0])
    expect(mergePulled(merged, pull({ festivals: [row] }), [])).toBe(merged)
  })

  // Given a pulled festival whose scene this version does not know (a newer app chose it)
  // When merged
  // Then the festival is applied with no scene key (Automatique), never skipped
  test('unknown pulled scene reads as absent, festival kept', () => {
    // Cast: the wire value is opaque JSON, so a scene this version does not type can arrive.
    const data = { ...dataOf(festival('f3')), scene: 'volcano' } as unknown as FestivalData
    const newer: PulledFestival = { ...pulledFestival(festival('f3', { updatedAt: PULLED })), data }
    const merged = mergePulled(base, pull({ festivals: [newer] }), [])
    expect(merged.festivals.map((f) => f.id)).toEqual(['f1', 'f2', 'f3'])
    expect(merged.festivals[2]).toEqual(festival('f3', { updatedAt: PULLED }))
    expect(merged.festivals[2]).not.toHaveProperty('scene')
  })

  // Given a festival without scene and the same row pulled back (echo of our own push)
  // When merged
  // Then the document is returned as is: no explicit `scene: undefined` breaks the sharing
  test('echo of an Automatique festival keeps the same document', () => {
    const echo = pull({ festivals: [pulledFestival(base.festivals[0])] })
    expect(mergePulled(base, echo, [])).toBe(base)
  })

  // Given the 50-festival, 10-person document
  // When a full diff and a merge of every row run 20 times
  // Then the median run stays under one frame, 16 ms (SC-009, research R18)
  test('diff + merge on bigData under 16 ms median', () => {
    const data = bigData()
    const edited: AppData = {
      ...data,
      festivals: data.festivals.map((f) => ({ ...f, notes: 'x', updatedAt: PULLED })),
      attendance: data.attendance.slice(1),
    }
    const rows = pull({
      festivals: edited.festivals.map((f) => pulledFestival(f)),
      people: edited.people.map((p) => pulledPerson({ ...p, updatedAt: PULLED })),
      attendance: edited.attendance.map((a) => pulledPair(a.festivalId, a.personId)),
    })
    const times: number[] = []
    for (let i = 0; i < 20; i++) {
      const start = performance.now()
      const queue = diffChanges(data, edited, LOCAL)
      mergePulled(data, rows, queue)
      times.push(performance.now() - start)
    }
    times.sort((a, b) => a - b)
    expect(times[10]).toBeLessThan(16)
  })
})
