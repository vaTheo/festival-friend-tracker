// Shared sync scenarios run against the SQL migration and the in-memory fake, so the fake cannot drift (004 R14).
import { expect } from 'vitest'
import type {
  Change,
  CheckResult,
  FestivalData,
  PulledAttendance,
  PulledFestival,
  PulledPerson,
  PullPayload,
  PushResult,
} from '@/sync/types'

/** Expected `updatedAt` of a row sent far in the future: at most server now + 5 minutes. */
export const CAPPED = 'capped'
type Stamp = string

type Expected<T> = Omit<T, 'updatedAt'> & { updatedAt: Stamp }
type ExpectedRow = Expected<PulledFestival> | Expected<PulledPerson> | Expected<PulledAttendance>

export type Step =
  | { op: 'setCode'; code: string }
  /** When `device` is given and the answer is ok, the token is kept for that device. */
  | { op: 'check'; ip: string; code: string; device?: string; expect: CheckResult['status'] }
  | {
      op: 'push'
      device: string
      changes: Change[]
      expect: { status: 'rejected' } | { status: 'ok'; results: Array<{ key: string; accepted: boolean; current?: ExpectedRow }> }
    }
  /** Moves one client's failure times `hours` into the past (the SQL updates the row, the fake its clock fields). */
  | { op: 'ageFailures'; ip: string; hours: number }
  /** The clients that still have a failure row, sorted. */
  | { op: 'failureClients'; expect: string[] }
  /** Pulls since the device's last cursor (null at first). */
  | {
      op: 'pull'
      device: string
      expect:
        | { status: 'rejected' }
        | {
            status: 'ok'
            festivals: Expected<PulledFestival>[]
            people: Expected<PulledPerson>[]
            attendance: Expected<PulledAttendance>[]
          }
    }

export interface Scenario {
  name: string
  steps: Step[]
}

/** What a scenario needs from a server: the SQL functions or the fake. */
export interface ScenarioServer {
  setCode(code: string): Promise<void>
  check(ip: string, code: string): Promise<CheckResult>
  pull(token: string, since: string | null): Promise<PullPayload>
  push(token: string, changes: Change[]): Promise<PushResult>
  ageFailures(ip: string, hours: number): Promise<void>
  failureClients(): Promise<string[]>
  /** Server clock in ms, for the clock-cap check. */
  now(): number
}

const CODE = 'soleil-de-juin'
const NEW_CODE = 'lune-de-juillet'
const IP_A = '203.0.113.10'
const IP_B = '203.0.113.20'
const IP_C = '203.0.113.30'
const WRONG = 'pas-le-bon-code'
const FAR_FUTURE = '2099-01-01T00:00:00.000Z'
const CAP_MS = 5 * 60_000

const F1 = '11111111-1111-4111-8111-111111111111'
const F2 = '22222222-2222-4222-8222-222222222222'
const P1 = '33333333-3333-4333-8333-333333333333'

function at(minute: number): string {
  return `2026-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`
}

function data(name: string): FestivalData {
  return {
    name,
    startDate: '2027-07-01',
    endDate: '2027-07-03',
    startTime: null,
    endTime: null,
    camping: false,
    musicStyle: 'Électro',
    volunteering: false,
    eventUrl: null,
    ticketUrl: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
  }
}

function festival(id: string, updatedAt: string, name: string): Change {
  return { kind: 'festival', key: `festival:${id}`, id, updatedAt, deleted: false, data: data(name) }
}

function festivalGone(id: string, updatedAt: string): Change {
  return { kind: 'festival', key: `festival:${id}`, id, updatedAt, deleted: true }
}

function person(id: string, updatedAt: string, name: string): Change {
  return { kind: 'person', key: `person:${id}`, id, updatedAt, deleted: false, data: { name, color: '#3B82F6' } }
}

function attendance(festivalId: string, personId: string, updatedAt: string, coming: boolean): Change {
  return { kind: 'attendance', key: `attendance:${festivalId}:${personId}`, festivalId, personId, updatedAt, coming }
}

function pulledFestival(id: string, updatedAt: Stamp, name: string | null): Expected<PulledFestival> {
  return { id, updatedAt, deleted: name === null, data: name === null ? null : data(name) }
}

function accepted(...keys: string[]) {
  return keys.map((key) => ({ key, accepted: true }))
}

const join = (device: string, ip = IP_A): Step => ({ op: 'check', ip, code: CODE, device, expect: 'ok' })
const empty = { festivals: [], people: [], attendance: [] }

export const SCENARIOS: Scenario[] = [
  {
    name: 'LWW on the same festival: the strictly newer save wins',
    steps: [
      { op: 'setCode', code: CODE },
      join('A'),
      join('B'),
      { op: 'push', device: 'A', changes: [festival(F1, at(1), 'A1')], expect: { status: 'ok', results: accepted(`festival:${F1}`) } },
      { op: 'push', device: 'B', changes: [festival(F1, at(3), 'B3')], expect: { status: 'ok', results: accepted(`festival:${F1}`) } },
      {
        op: 'push',
        device: 'A',
        changes: [festival(F1, at(2), 'A2'), festival(F1, at(3), 'A3')],
        expect: {
          status: 'ok',
          results: [
            { key: `festival:${F1}`, accepted: false, current: pulledFestival(F1, at(3), 'B3') },
            { key: `festival:${F1}`, accepted: false, current: pulledFestival(F1, at(3), 'B3') },
          ],
        },
      },
      { op: 'pull', device: 'A', expect: { status: 'ok', ...empty, festivals: [pulledFestival(F1, at(3), 'B3')] } },
      { op: 'pull', device: 'A', expect: { status: 'ok', ...empty } },
    ],
  },
  {
    name: 'different festivals from two devices are both kept',
    steps: [
      { op: 'setCode', code: CODE },
      join('A'),
      join('B'),
      { op: 'push', device: 'A', changes: [festival(F1, at(1), 'De A')], expect: { status: 'ok', results: accepted(`festival:${F1}`) } },
      { op: 'push', device: 'B', changes: [festival(F2, at(1), 'De B')], expect: { status: 'ok', results: accepted(`festival:${F2}`) } },
      {
        op: 'pull',
        device: 'A',
        expect: { status: 'ok', ...empty, festivals: [pulledFestival(F1, at(1), 'De A'), pulledFestival(F2, at(1), 'De B')] },
      },
    ],
  },
  {
    name: 'a deletion wins over a later edit',
    steps: [
      { op: 'setCode', code: CODE },
      join('A'),
      join('B'),
      { op: 'push', device: 'A', changes: [festival(F1, at(1), 'F')], expect: { status: 'ok', results: accepted(`festival:${F1}`) } },
      { op: 'push', device: 'A', changes: [festivalGone(F1, at(2))], expect: { status: 'ok', results: accepted(`festival:${F1}`) } },
      {
        op: 'push',
        device: 'B',
        changes: [festival(F1, at(9), 'Édité plus tard')],
        expect: { status: 'ok', results: [{ key: `festival:${F1}`, accepted: false, current: pulledFestival(F1, at(2), null) }] },
      },
      { op: 'pull', device: 'B', expect: { status: 'ok', ...empty, festivals: [pulledFestival(F1, at(2), null)] } },
    ],
  },
  {
    name: 'deleting a festival cascades to its attendance',
    steps: [
      { op: 'setCode', code: CODE },
      join('A'),
      {
        op: 'push',
        device: 'A',
        changes: [festival(F1, at(1), 'F'), person(P1, at(1), 'Théo'), attendance(F1, P1, at(2), true)],
        expect: { status: 'ok', results: accepted(`festival:${F1}`, `person:${P1}`, `attendance:${F1}:${P1}`) },
      },
      { op: 'push', device: 'A', changes: [festivalGone(F1, at(3))], expect: { status: 'ok', results: accepted(`festival:${F1}`) } },
      {
        op: 'push',
        device: 'A',
        changes: [attendance(F1, P1, at(4), true)],
        expect: {
          status: 'ok',
          results: [
            {
              key: `attendance:${F1}:${P1}`,
              accepted: false,
              current: { festivalId: F1, personId: P1, updatedAt: at(2), coming: false, deleted: true },
            },
          ],
        },
      },
      {
        op: 'pull',
        device: 'A',
        expect: {
          status: 'ok',
          festivals: [pulledFestival(F1, at(3), null)],
          people: [{ id: P1, updatedAt: at(1), deleted: false, data: { name: 'Théo', color: '#3B82F6' } }],
          attendance: [{ festivalId: F1, personId: P1, updatedAt: at(2), coming: false, deleted: true }],
        },
      },
    ],
  },
  {
    name: 'attendance coming then not coming is ordered by updatedAt',
    steps: [
      { op: 'setCode', code: CODE },
      join('A'),
      join('B'),
      {
        op: 'push',
        device: 'A',
        changes: [festival(F1, at(1), 'F'), person(P1, at(1), 'Théo'), attendance(F1, P1, at(3), true)],
        expect: { status: 'ok', results: accepted(`festival:${F1}`, `person:${P1}`, `attendance:${F1}:${P1}`) },
      },
      {
        op: 'push',
        device: 'B',
        changes: [attendance(F1, P1, at(2), false), attendance(F1, P1, at(4), false)],
        expect: {
          status: 'ok',
          results: [
            {
              key: `attendance:${F1}:${P1}`,
              accepted: false,
              current: { festivalId: F1, personId: P1, updatedAt: at(3), coming: true, deleted: false },
            },
            { key: `attendance:${F1}:${P1}`, accepted: true },
          ],
        },
      },
      {
        op: 'pull',
        device: 'A',
        expect: {
          status: 'ok',
          festivals: [pulledFestival(F1, at(1), 'F')],
          people: [{ id: P1, updatedAt: at(1), deleted: false, data: { name: 'Théo', color: '#3B82F6' } }],
          attendance: [{ festivalId: F1, personId: P1, updatedAt: at(4), coming: false, deleted: false }],
        },
      },
    ],
  },
  {
    name: 'a far-future clock is capped at server now + 5 minutes',
    steps: [
      { op: 'setCode', code: CODE },
      join('A'),
      { op: 'push', device: 'A', changes: [festival(F1, FAR_FUTURE, 'Futur')], expect: { status: 'ok', results: accepted(`festival:${F1}`) } },
      { op: 'pull', device: 'A', expect: { status: 'ok', ...empty, festivals: [pulledFestival(F1, CAPPED, 'Futur')] } },
    ],
  },
  {
    name: 'a code change revokes every token',
    steps: [
      { op: 'setCode', code: CODE },
      join('A'),
      { op: 'pull', device: 'A', expect: { status: 'ok', ...empty } },
      { op: 'setCode', code: NEW_CODE },
      { op: 'pull', device: 'A', expect: { status: 'rejected' } },
      { op: 'push', device: 'A', changes: [festival(F1, at(1), 'F')], expect: { status: 'rejected' } },
      { op: 'check', ip: IP_A, code: CODE, expect: 'wrong' },
      { op: 'check', ip: IP_A, code: NEW_CODE, device: 'A', expect: 'ok' },
      { op: 'pull', device: 'A', expect: { status: 'ok', ...empty } },
    ],
  },
  {
    name: 'lockout: 5 wrong codes, then the right code is refused for that client only',
    steps: [
      { op: 'setCode', code: CODE },
      ...Array.from({ length: 4 }, (): Step => ({ op: 'check', ip: IP_A, code: WRONG, expect: 'wrong' })),
      { op: 'check', ip: IP_A, code: WRONG, expect: 'locked' },
      { op: 'check', ip: IP_A, code: CODE, expect: 'locked' },
      { op: 'check', ip: IP_B, code: CODE, device: 'B', expect: 'ok' },
      { op: 'pull', device: 'B', expect: { status: 'ok', ...empty } },
    ],
  },
  {
    name: 'a client without failure for 24 hours is pruned by the next failure, a recent one is kept',
    steps: [
      { op: 'setCode', code: CODE },
      { op: 'check', ip: IP_A, code: WRONG, expect: 'wrong' },
      { op: 'check', ip: IP_C, code: WRONG, expect: 'wrong' },
      { op: 'ageFailures', ip: IP_A, hours: 25 },
      { op: 'ageFailures', ip: IP_C, hours: 23 },
      { op: 'failureClients', expect: [IP_A, IP_C] },
      { op: 'check', ip: IP_B, code: WRONG, expect: 'wrong' },
      { op: 'failureClients', expect: [IP_B, IP_C] },
    ],
  },
]

/** Replaces a `CAPPED` expectation by the actual stamp once it is checked against the server clock. */
function resolveStamps<T extends { updatedAt: Stamp }>(expected: T[], actual: Array<{ updatedAt: string }>, nowMs: number): T[] {
  return expected.map((row, index) => {
    if (row.updatedAt !== CAPPED) return row
    const stamp = actual[index]?.updatedAt ?? ''
    const ms = Date.parse(stamp)
    expect(ms).toBeLessThanOrEqual(nowMs + CAP_MS + 1000)
    expect(ms).toBeGreaterThan(nowMs + CAP_MS - 60_000)
    return { ...row, updatedAt: stamp }
  })
}

export async function runScenario(server: ScenarioServer, scenario: Scenario): Promise<void> {
  const devices = new Map<string, { token: string; cursor: string | null }>()
  const device = (name: string) => {
    const found = devices.get(name)
    if (!found) throw new Error(`device ${name} never joined`)
    return found
  }
  for (const [index, step] of scenario.steps.entries()) {
    const where = `${scenario.name}, step ${index + 1} (${step.op})`
    if (step.op === 'setCode') {
      await server.setCode(step.code)
    } else if (step.op === 'check') {
      const result = await server.check(step.ip, step.code)
      expect(result.status, where).toBe(step.expect)
      if (result.status === 'ok') {
        expect(result.token, where).toMatch(/^[0-9a-f]{64}$/)
        if (step.device) devices.set(step.device, { token: result.token, cursor: null })
      }
      if (result.status === 'locked') expect(result.retryAfterS, where).toBeGreaterThan(0)
    } else if (step.op === 'ageFailures') {
      await server.ageFailures(step.ip, step.hours)
    } else if (step.op === 'failureClients') {
      expect(await server.failureClients(), where).toEqual(step.expect)
    } else if (step.op === 'push') {
      const result = await server.push(device(step.device).token, step.changes)
      expect(result, where).toEqual(step.expect)
    } else {
      const state = device(step.device)
      const result = await server.pull(state.token, state.cursor)
      if (result.status === 'ok' && step.expect.status === 'ok') {
        const now = server.now()
        expect({ ...result, cursor: undefined }, where).toEqual({
          ...step.expect,
          cursor: undefined,
          festivals: resolveStamps(step.expect.festivals, result.festivals, now),
          people: resolveStamps(step.expect.people, result.people, now),
          attendance: resolveStamps(step.expect.attendance, result.attendance, now),
        })
        state.cursor = result.cursor
      } else {
        expect(result, where).toEqual(step.expect)
      }
    }
  }
}
