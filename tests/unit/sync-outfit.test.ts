// Feature 007 (FR-014, FR-015, contracts/storage.md "Sync payload"): the outfit travels inside the person's
// `data`, survives the queue and the wire schema, and the latest save wins on the whole person.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { AppData, Person } from '@/domain/types'
import { SCENE_HAIR_CHOICES, SCENE_SKIN } from '@/domain/golden-hour'
import { dotColour } from '@/domain/outfit'
import { diffChanges } from '@/sync/diff'
import { mergePulled } from '@/sync/merge'
import { changeSchema, pulledPersonSchema } from '@/sync/schema'
import type { SyncEngine } from '@/sync/engine'
import type { PulledRows } from '@/sync/types'
import { device, emptyDoc, NOW, OLD, storedSync, uuid, type DeviceOptions } from '../support/fake-browser'
import { FakeSupabase } from '../support/fake-supabase'

const NEW = '2027-06-01T09:00:00.000Z'
const person = (id: string, fields: Partial<Person> = {}): Person => ({ id, name: id, color: '#2563EB', updatedAt: OLD, ...fields })
const doc = (...people: Person[]): AppData => ({ ...emptyDoc(), people })
const personOf = (d: { store: { getState(): { data: AppData } } }, id: string) => d.store.getState().data.people.find((p) => p.id === id)

describe('outfit in the diff, the queue schema and the wire schema', () => {
  // Given a person who gets an outfit
  // When the diff runs
  // Then the person change carries the outfit, unknown keys included, and a plain person has no key at all
  test('personChange carries outfit only when present', () => {
    const outfit = { shirt: 'bare', item: 'elf-hat', future: 'x' }
    const [dressed] = diffChanges(doc(person('p1')), doc(person('p1', { outfit, updatedAt: NEW })), NEW)
    expect(dressed).toMatchObject({ kind: 'person', deleted: false, data: { name: 'p1', color: '#2563EB', outfit } })
    const [plain] = diffChanges(doc(), doc(person('p1')), NEW)
    expect(plain).toMatchObject({ kind: 'person', data: { name: 'p1', color: '#2563EB' } })
    expect('outfit' in (plain as { data: object }).data).toBe(false)
  })

  // Given a person whose only change is the outfit
  // When the diff runs
  // Then one change is queued
  test('an outfit-only edit is a change', () => {
    const outfit = { shirt: 'own', item: 'none' }
    expect(diffChanges(doc(person('p1')), doc(person('p1', { outfit, updatedAt: NEW })), NEW)).toHaveLength(1)
  })

  // Given a queued person change with an outfit, an unknown item and an extra key
  // When fft:sync is parsed, or a pulled person is parsed
  // Then the outfit is not stripped; a person without outfit still parses
  test('queue and pulled person schemas keep the outfit', () => {
    const outfit = { shirt: '#16A34A', item: 'unicorn-horn', extra: 'y' }
    const change = { kind: 'person', key: 'person:p1', id: 'p1', updatedAt: NEW, deleted: false, data: { name: 'A', color: '#2563EB', outfit } }
    expect(changeSchema.parse(change)).toEqual(change)
    const pulled = { id: 'p1', updatedAt: NEW, deleted: false, data: { name: 'A', color: '#2563EB', outfit } }
    expect(pulledPersonSchema.parse(pulled)).toEqual(pulled)
    expect(changeSchema.safeParse({ ...change, data: { name: 'A', color: '#2563EB' } }).success).toBe(true)
  })

  // Given a wire outfit that is not an object
  // When it is parsed
  // Then the person row is still accepted (an outfit never invalidates a person) and carries no `outfit` key
  test('a junk outfit does not reject the wire row', () => {
    const pulled = { id: 'p1', updatedAt: NEW, deleted: false, data: { name: 'A', color: '#2563EB', outfit: 7 } }
    const parsed = pulledPersonSchema.safeParse(pulled)
    expect(parsed.success).toBe(true)
    expect(parsed.data?.data).toEqual({ name: 'A', color: '#2563EB' })
    expect('outfit' in (parsed.data?.data ?? {})).toBe(false)
  })
})

describe('outfit in mergePulled', () => {
  const rows = (outfit: unknown): PulledRows => ({
    festivals: [],
    attendance: [],
    people: [{ id: 'p1', updatedAt: NEW, deleted: false, data: { name: 'A', color: '#2563EB', outfit } as never }],
  })

  // Given a pulled person with an outfit holding an unknown item
  // When merged, then merged again
  // Then the item is kept and the second merge changes nothing (structural sharing)
  test('keeps an unknown item and shares unchanged outfits', () => {
    const once = mergePulled(doc(person('p1')), rows({ shirt: 'bare', item: 'unicorn-horn' }), [])
    expect(once.people[0].outfit).toEqual({ shirt: 'bare', item: 'unicorn-horn' })
    expect(mergePulled(once, rows({ shirt: 'bare', item: 'unicorn-horn' }), [])).toBe(once)
  })

  // Given a pulled outfit that is junk
  // When merged
  // Then the person is kept without outfit, never skipped
  test('a junk outfit reads as absent, the person stays', () => {
    const merged = mergePulled(doc(person('p1')), rows('nope'), [])
    expect(merged.people).toHaveLength(1)
    expect(merged.people[0].outfit).toBeUndefined()
  })
})

describe('two devices on one server', () => {
  let fake: FakeSupabase
  const engines: SyncEngine[] = []
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(NOW) })
    fake = new FakeSupabase({ now: () => Date.now() })
    fake.changeCode('soleil-de-juin')
  })
  afterEach(() => {
    engines.splice(0).forEach((e) => e.stop())
    vi.useRealTimers()
  })
  const joined = (options: DeviceOptions = {}) => {
    const d = device(fake, { ...options, sync: { joined: true, token: fake.issueToken(), ...options.sync } })
    engines.push(d.engine)
    return d
  }

  // Given two devices with the same person, A dresses them with an unknown item
  // When A syncs then B syncs
  // Then B shows the outfit, unknown item intact, and its queue is empty
  test('an outfit reaches the other device, unknown item preserved', async () => {
    const p = uuid()
    const data = doc(person(p))
    const a = joined({ data })
    const b = joined({ data })
    a.store.setOutfit(p, { shirt: 'bare', item: 'unicorn-horn', future: 'z' })
    await a.engine.syncNow()
    await b.engine.syncNow()
    expect(personOf(b, p)?.outfit).toEqual({ shirt: 'bare', item: 'unicorn-horn', future: 'z' })
    expect(storedSync(b.storage).queue).toEqual([])
  })

  // Given B edits offline (queued) and A saves later
  // When both sync
  // Then the later save wins on the whole person, name and outfit together
  test('offline edits: the latest save wins on the whole person', async () => {
    const p = uuid()
    const data = doc(person(p))
    const a = joined({ data })
    const b = joined({ data })
    b.store.setOutfit(p, { shirt: 'own', item: 'elf-hat' })
    expect(storedSync(b.storage).queue).toHaveLength(1)
    vi.advanceTimersByTime(1000)
    a.store.setOutfit(p, { shirt: '#16A34A', item: 'cowboy-hat' })
    await a.engine.syncNow()
    await b.engine.syncNow()
    await a.engine.syncNow()
    // 009 R4: the picked colour is saved as the person colour with the shirt "own".
    for (const device of [a, b]) {
      expect(personOf(device, p)).toMatchObject({ color: '#16A34A', outfit: { shirt: 'own', item: 'cowboy-hat' } })
    }
  })

  // Given A saves orange through the picker and B later saves blue through the People form
  // When both sync
  // Then both hold blue, and the dot colour is that blue on both (one value, no shirt/dot split)
  test('009 FR-008: a picker colour then a form colour: the later one wins everywhere', async () => {
    const p = uuid()
    const data = doc(person(p))
    const a = joined({ data })
    const b = joined({ data })
    a.store.setOutfit(p, { shirt: '#EA580C', item: 'none' })
    await a.engine.syncNow()
    vi.advanceTimersByTime(1000)
    await b.engine.syncNow()
    vi.advanceTimersByTime(1000)
    expect(b.store.updatePerson(p, { name: p, color: '#2563EB' })).toBe(true)
    await b.engine.syncNow()
    await a.engine.syncNow()
    for (const device of [a, b]) {
      const found = personOf(device, p)!
      expect(found).toMatchObject({ color: '#2563EB', outfit: { shirt: 'own' } })
      expect(dotColour(found)).toBe('#2563EB')
    }
  })

  // Given a pulled 007 row whose shirt is a hex colour
  // When it is merged
  // Then the person colour is that hex and the shirt is "own"
  // And pulling the same row again changes nothing
  test('009 R3: a pulled 007 hex shirt reads as the colour; an unchanged pull writes nothing', async () => {
    const p = uuid()
    const a = joined({ data: doc(person(p)) })
    const pulled: PulledRows = {
      festivals: [],
      attendance: [],
      people: [{ id: p, updatedAt: NEW, deleted: false, data: { name: p, color: '#2563EB', outfit: { shirt: '#16A34A', item: 'none' } } }],
    }
    const once = mergePulled(a.store.getState().data, pulled, [])
    expect(once.people[0]).toMatchObject({ color: '#16A34A', outfit: { shirt: 'own', item: 'none' } })
    expect(mergePulled(once, pulled, [])).toBe(once)
  })

  // 012 T3 (Review Focus 2): B runs the current store; this pins that the outfit extra survives the wire
  // schema and setOutfit's spread (what an old 007 picker also does, FR-015), not real old-device code.
  // Given A chooses a skin and syncs, B pulls it
  // When B saves its own item change through its picker (which spreads the stored outfit) and syncs
  // Then A pulls B's save back and still has the skin
  test('012: a skin survives another device\'s later item save', async () => {
    const p = uuid()
    const data = doc(person(p))
    const a = joined({ data })
    const b = joined({ data })
    a.store.setOutfit(p, { shirt: 'own', item: 'none', skin: SCENE_SKIN[6] })
    await a.engine.syncNow()
    vi.advanceTimersByTime(1000)
    await b.engine.syncNow()
    expect(personOf(b, p)?.outfit).toEqual({ shirt: 'own', item: 'none', skin: SCENE_SKIN[6] })
    vi.advanceTimersByTime(1000)
    b.store.setOutfit(p, { ...personOf(b, p)!.outfit!, item: 'chai' })
    await b.engine.syncNow()
    await a.engine.syncNow()
    expect(personOf(a, p)).toMatchObject({ updatedAt: personOf(b, p)!.updatedAt, outfit: { shirt: 'own', item: 'chai', skin: SCENE_SKIN[6] } })
  })

  // 019 T3 (Review Focus 2): same path as the skin above, for the hair key.
  // Given A chooses a hair colour and syncs, B pulls it
  // When B saves its own item change through its picker (which spreads the stored outfit) and syncs
  // Then A pulls B's save back and still has the hair
  test('019: a hair colour survives another device\'s later item save', async () => {
    const p = uuid()
    const data = doc(person(p))
    const a = joined({ data })
    const b = joined({ data })
    a.store.setOutfit(p, { shirt: 'own', item: 'none', hair: SCENE_HAIR_CHOICES[9] })
    await a.engine.syncNow()
    vi.advanceTimersByTime(1000)
    await b.engine.syncNow()
    expect(personOf(b, p)?.outfit).toEqual({ shirt: 'own', item: 'none', hair: SCENE_HAIR_CHOICES[9] })
    vi.advanceTimersByTime(1000)
    b.store.setOutfit(p, { ...personOf(b, p)!.outfit!, item: 'chai' })
    await b.engine.syncNow()
    await a.engine.syncNow()
    expect(personOf(a, p)).toMatchObject({ updatedAt: personOf(b, p)!.updatedAt, outfit: { shirt: 'own', item: 'chai', hair: SCENE_HAIR_CHOICES[9] } })
  })

  // Given an outfit queued offline and a reload
  // When the queue is read back
  // Then the outfit is still in the change
  test('a queued outfit survives a reload', () => {
    const p = uuid()
    const a = joined({ data: doc(person(p)) })
    a.store.setOutfit(p, { shirt: 'bare', item: 'none' })
    const [change] = storedSync(a.storage).queue
    expect(change).toMatchObject({ kind: 'person', data: { outfit: { shirt: 'bare', item: 'none' } } })
  })
})
