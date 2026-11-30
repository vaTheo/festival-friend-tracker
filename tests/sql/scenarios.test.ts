// T011: every shared sync scenario against the real SQL functions (the fake runs the same table, T013).
import { afterAll, beforeAll, beforeEach, test } from 'vitest'
import { runScenario, SCENARIOS, type ScenarioServer } from '../support/sync-scenarios.ts'
import { freshDatabase, type FreshDatabase } from './db.ts'
import { check, pull, push, setCode } from './fft.ts'

let db: FreshDatabase

beforeAll(async () => {
  db = await freshDatabase()
})

afterAll(async () => {
  await db?.drop()
})

beforeEach(async () => {
  await db.client.query(
    'truncate public.groups, public.festivals, public.people, public.attendance, public.device_tokens, public.check_failures, public.check_brake cascade',
  )
})

function sqlServer(): ScenarioServer {
  return {
    setCode: (code) => setCode(db, code),
    check: (ip, code) => check(db, ip, code),
    pull: (token, since) => pull(db, token, since),
    push: (token, changes) => push(db, token, changes),
    ageFailures: async (ip, hours) => {
      await db.client.query(
        'update public.check_failures set last_failure_at = last_failure_at - make_interval(hours => $2), window_started_at = window_started_at - make_interval(hours => $2) where client = $1',
        [ip, hours],
      )
    },
    failureClients: async () => (await db.client.query<{ client: string }>('select client from public.check_failures order by client')).rows.map((r) => r.client),
    // The container shares the host clock.
    now: () => Date.now(),
  }
}

// Given an empty group on Postgres 17
// When the scenario's steps run in order
// Then every answer matches the shared expectation
test.each(SCENARIOS.map((s) => [s.name, s] as const))('%s', async (_name, scenario) => {
  await runScenario(sqlServer(), scenario)
})
