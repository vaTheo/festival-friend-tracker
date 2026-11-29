import * as THREE from 'three'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { sceneSpec } from '@/domain/scene-spec'
import type { Attendance, Festival, Person } from '@/domain/types'
import { createJumps, JUMP_S } from '@/features/scenes/engine/activities/jump'
import type { Chibi } from '@/features/scenes/engine/characters'
import { addedAttendees, jumpingCharacters, requestJump, takeJump, type JumpRequest } from '@/features/scenes/jump-request'

// 003 T067 (R14): who jumps after an attendance change, and the jump pose itself, without a renderer.

const festival = (id: string): Festival => ({
  id,
  name: id,
  startDate: '2027-06-18',
  endDate: '2027-06-20',
  startTime: null,
  endTime: null,
  camping: false,
  musicStyle: 'Rock',
  volunteering: false,
  eventUrl: null,
  ticketUrl: null,
  notes: '',
  createdAt: '2027-01-01T00:00:00.000Z',
  updatedAt: '2027-01-01T00:00:00.000Z',
})
const stamp = '2027-01-01T00:00:00.000Z'
const person = (id: string, color: string): Person => ({ id, name: id, color, updatedAt: stamp })
const going = (festivalId: string, personId: string): Attendance => ({ festivalId, personId, updatedAt: stamp })

describe('addedAttendees', () => {
  // Given Hellfest with Théo
  // When Léa is added to Hellfest
  // Then only Léa is reported for Hellfest
  test('reports people newly added to a festival that already existed', () => {
    const festivals = [festival('hellfest')]
    const added = addedAttendees(
      { festivals, attendance: [going('hellfest', 'theo')] },
      { festivals, attendance: [going('hellfest', 'theo'), going('hellfest', 'lea')] },
    )
    expect([...added]).toEqual([['hellfest', new Set(['lea'])]])
  })

  // Given no festival
  // When a festival is created with two attendees in the same change
  // Then nobody jumps: the new festival gets the sunrise instead
  test('ignores the attendees of a festival created in the same change', () => {
    const created = festival('sun')
    const added = addedAttendees(
      { festivals: [], attendance: [] },
      { festivals: [created], attendance: [going('sun', 'theo'), going('sun', 'lea')] },
    )
    expect(added.size).toBe(0)
  })

  // Given 50 festivals with three attendees each
  // When one person is removed and another added on several festivals
  // Then only the additions are reported, grouped per festival
  test('reports only additions, per festival, on a large data set', () => {
    const festivals = Array.from({ length: 50 }, (_, i) => festival(`f${i}`))
    const before = festivals.flatMap((f) => ['a', 'b', 'c'].map((p) => going(f.id, p)))
    const after = [...before.filter((a) => !(a.festivalId === 'f3' && a.personId === 'a')), going('f3', 'd'), going('f7', 'd'), going('f7', 'e')]
    const added = addedAttendees({ festivals, attendance: before }, { festivals, attendance: after })
    expect(Object.fromEntries([...added].map(([id, set]) => [id, [...set].sort()]))).toEqual({ f3: ['d'], f7: ['d', 'e'] })
  })
})

describe('jumpingCharacters', () => {
  const people = [person('theo', '#2563EB'), person('lea', '#DB2777'), person('sam', '#16A34A')]
  const attendance = [going('hellfest', 'theo'), going('hellfest', 'lea')]

  // Given Hellfest with Théo and Léa (attendees in people order)
  // When Léa was just added
  // Then exactly the characters wearing Léa's colour jump
  test('picks the characters that wear the added attendee colour', () => {
    const spec = sceneSpec({ festivalId: 'hellfest', camping: false, musicStyle: 'Rock', attendeeColors: ['#2563EB', '#DB2777'], segment: 0, days: 7 })
    const indexes = jumpingCharacters(spec, people, attendance, 'hellfest', new Set(['lea']))
    expect(indexes.length).toBeGreaterThan(0)
    for (const i of indexes) expect(spec.characters[i].attendee).toBe(1)
    const others = spec.characters.flatMap((c, i) => (c.attendee === 1 ? [] : [i]))
    expect(indexes.some((i) => others.includes(i))).toBe(false)
  })

  // Given a spec whose characters carry no attendee
  // When someone was added
  // Then nobody jumps
  test('returns nothing when no character carries an attendee', () => {
    const spec = sceneSpec({ festivalId: 'hellfest', camping: false, musicStyle: 'Rock', attendeeColors: [], segment: 0, days: 7 })
    expect(jumpingCharacters(spec, people, attendance, 'hellfest', new Set(['lea']))).toEqual([])
  })
})

describe('takeJump', () => {
  // Given a jump requested for a spec
  // When the scene of that spec is built twice (context loss, governor rebuild)
  // Then only the first build takes the jump
  test('hands a request out once', () => {
    const spec = sceneSpec({ festivalId: 'x', camping: false, musicStyle: 'Rock', attendeeColors: ['#2563EB'], segment: 0, days: 7 })
    const request: JumpRequest = { characters: [0], before: 0, onStart: () => {}, onEnd: () => {} }
    requestJump(spec, request)
    expect(takeJump(spec)).toBe(request)
    expect(takeJump(spec)).toBeUndefined()
  })
})

function fakeChibi(): Chibi {
  const group = () => new THREE.Group()
  return {
    root: group(),
    body: group(),
    head: group(),
    armL: group(),
    armR: group(),
    legL: group(),
    legR: group(),
    shadow: new THREE.Mesh(),
    outfit: [],
    update: () => {},
  }
}

function request(overrides: Partial<JumpRequest> = {}) {
  return { characters: [0], before: performance.now() + 1500, onStart: vi.fn(), onEnd: vi.fn(), ...overrides }
}

describe('createJumps', () => {
  afterEach(() => vi.restoreAllMocks())

  // Given a requested jump
  // When frames run over its length
  // Then the character goes up mid-jump, onStart and onEnd fire once each, and it lands where it was
  test('plays once, then restores the activity pose', () => {
    const chibi = fakeChibi()
    chibi.root.position.y = 0.2
    const req = request()
    const jumps = createJumps(req, [chibi])
    let maxY = 0
    for (let t = 10; t <= 10 + JUMP_S + 0.2; t += 1 / 60) {
      jumps.restore()
      jumps.update(t, false)
      maxY = Math.max(maxY, chibi.root.position.y)
    }
    jumps.restore()
    expect(maxY).toBeGreaterThan(0.4)
    expect(chibi.root.position.y).toBeCloseTo(0.2)
    expect(req.onStart).toHaveBeenCalledTimes(1)
    expect(req.onEnd).toHaveBeenCalledTimes(1)
  })

  // Given a requested jump
  // When only still frames come
  // Then nothing moves and neither callback fires
  test('still frames never jump', () => {
    const chibi = fakeChibi()
    const req = request()
    const jumps = createJumps(req, [chibi])
    jumps.update(10, true)
    jumps.update(10.1, false)
    expect(chibi.root.position.y).toBe(0)
    expect(req.onStart).not.toHaveBeenCalled()
    expect(req.onEnd).not.toHaveBeenCalled()
  })

  // Given a jump in flight
  // When a still frame comes (reduced motion switched on)
  // Then the jump ends at once and the pose is back
  test('a still frame ends a jump in flight', () => {
    const chibi = fakeChibi()
    const req = request()
    const jumps = createJumps(req, [chibi])
    jumps.update(10, false)
    jumps.restore()
    jumps.update(10 + JUMP_S / 2, false)
    jumps.restore()
    jumps.update(10 + JUMP_S / 2 + 0.01, true)
    expect(chibi.root.position.y).toBe(0)
    expect(req.onEnd).toHaveBeenCalledTimes(1)
  })

  // Given a request whose window has passed (hidden tab, still mode meanwhile)
  // When the first animated frame finally comes
  // Then the jump is dropped without a start
  test('a jump not started within its window is dropped', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const chibi = fakeChibi()
    const req = request({ before: 2500 })
    const jumps = createJumps(req, [chibi])
    now.mockReturnValue(2501)
    jumps.update(10, false)
    expect(chibi.root.position.y).toBe(0)
    expect(req.onStart).not.toHaveBeenCalled()
  })

  // Given a jump in flight
  // When the scene is disposed (scroll away, context loss)
  // Then onEnd fires so the marker loses data-jump
  test('disposing mid-jump reports the end', () => {
    const req = request()
    const jumps = createJumps(req, [fakeChibi()])
    jumps.update(10, false)
    jumps.dispose()
    expect(req.onEnd).toHaveBeenCalledTimes(1)
  })
})
