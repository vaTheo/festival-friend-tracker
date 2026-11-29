// T013: the in-memory fake answers every shared sync scenario like the SQL migration (004 R14).
import { describe, expect, test } from 'vitest'
import type { CheckResult, PullPayload, PushResult } from '@/sync/types'
import { FakeSupabase } from '../support/fake-supabase'
import { runScenario, SCENARIOS, type ScenarioServer } from '../support/sync-scenarios'

const NOW = Date.parse('2026-11-29T12:00:00.000Z')

function fakeServer(fake: FakeSupabase, now: () => number): ScenarioServer {
  return {
    setCode: async (code) => fake.changeCode(code),
    check: async (ip, code) => fake.handle('fft_check', { p_code: code }, ip) as CheckResult,
    pull: async (token, since) => fake.handle('fft_pull', { p_token: token, p_since: since }) as PullPayload,
    push: async (token, changes) => fake.handle('fft_push', { p_token: token, p_changes: changes }) as PushResult,
    ageFailures: async (ip, hours) => fake.ageFailures(ip, hours),
    failureClients: async () => fake.failureClients(),
    now,
  }
}

describe('shared scenarios on FakeSupabase', () => {
  // Given a fresh fake on a fixed clock
  // When the scenario's steps run in order
  // Then every answer matches the expectation the SQL also meets
  test.each(SCENARIOS.map((s) => [s.name, s] as const))('%s', async (_name, scenario) => {
    const now = () => NOW
    await runScenario(fakeServer(new FakeSupabase({ now }), now), scenario)
  })
})

describe('FakeSupabase test switches', () => {
  // Given a fake with a code
  // When lockFor(60) is called, then the clock moves 61 s
  // Then checks are locked with retryAfterS 60, then accepted again
  test('lockFor locks every check for the given seconds', () => {
    let now = NOW
    const fake = new FakeSupabase({ now: () => now })
    fake.changeCode('soleil-de-juin')
    fake.lockFor(60)
    expect(fake.handle('fft_check', { p_code: 'soleil-de-juin' })).toEqual({ status: 'locked', retryAfterS: 60 })
    now += 61_000
    expect(fake.handle('fft_check', { p_code: 'soleil-de-juin' })).toMatchObject({ status: 'ok' })
  })

  // Given a token from issueToken
  // When the code changes
  // Then the token pulls before and is rejected after, and every call is logged
  test('issueToken, changeCode and the calls log', () => {
    const fake = new FakeSupabase({ now: () => NOW })
    fake.changeCode('soleil-de-juin')
    const token = fake.issueToken()
    expect(fake.handle('fft_pull', { p_token: token, p_since: null })).toMatchObject({ status: 'ok' })
    fake.changeCode('lune-de-juillet')
    expect(fake.handle('fft_pull', { p_token: token, p_since: null })).toEqual({ status: 'rejected' })
    expect(fake.calls.map((c) => c.fn)).toEqual(['fft_pull', 'fft_pull'])
    expect(fake.offline).toBe(false)
  })

  // Given a fake
  // When a push carries 201 changes, or a code of 7 characters is set
  // Then it throws, as the SQL raises
  test('raises like the SQL', () => {
    const fake = new FakeSupabase({ now: () => NOW })
    expect(() => fake.changeCode('1234567')).toThrow()
    fake.changeCode('soleil-de-juin')
    const token = fake.issueToken()
    const many = Array.from({ length: 201 }, () => ({}))
    expect(() => fake.handle('fft_push', { p_token: token, p_changes: many })).toThrow()
  })
})
