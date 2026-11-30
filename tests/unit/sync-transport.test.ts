// Feature 004 (research R1, R2): three plain POSTs to the Supabase RPC endpoint; every network or
// HTTP failure is the `offline` status, never an exception.
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { Change } from '@/sync/types'
import { createRpcTransport } from '@/sync/transport'

const URL = 'https://abc.supabase.co'
const TOKEN = 'a'.repeat(64)

interface Call {
  url: string
  init: RequestInit
}

/** A fake `fetch` answering every call with `answer` and recording the requests. */
function fakeFetch(answer: (call: Call) => Promise<Response> | Response) {
  const calls: Call[] = []
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), init: init ?? {} }
    calls.push(call)
    return answer(call)
  })
  return { calls, fetchImpl: fetchImpl as unknown as typeof fetch }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const headersOf = (call: Call) => new Headers(call.init.headers)
const bodyOf = (call: Call): unknown => JSON.parse(String(call.init.body))

const okPull = {
  status: 'ok',
  cursor: '2026-11-29T10:00:00.123456Z',
  festivals: [{ id: 'f1', updatedAt: '2026-11-29T10:00:00.000Z', deleted: true, data: null }],
  people: [{ id: 'p1', updatedAt: '2026-11-29T10:00:00.000Z', deleted: false, data: { name: 'Théo', color: '#2563EB' } }],
  attendance: [{ festivalId: 'f1', personId: 'p1', updatedAt: '2026-11-29T10:00:00.000Z', coming: false, deleted: true }],
}

afterEach(() => {
  vi.useRealTimers()
})

describe('createRpcTransport requests', () => {
  // Given a configured transport
  // When check, pull and push are called
  // Then each POSTs its JSON body to its RPC path with the apikey header
  test('paths, bodies and headers', async () => {
    const { calls, fetchImpl } = fakeFetch(() => json({ status: 'rejected' }))
    const transport = createRpcTransport({ url: URL, key: 'sb_publishable_xyz' }, fetchImpl)
    const changes: Change[] = [{ kind: 'person', key: 'person:p1', id: 'p1', updatedAt: '2026-11-29T10:00:00.000Z', deleted: true }]
    await transport.check('  abcdefgh  ')
    await transport.pull(TOKEN, null)
    await transport.push(TOKEN, changes)
    expect(calls.map((c) => c.url)).toEqual([
      `${URL}/rest/v1/rpc/fft_check`,
      `${URL}/rest/v1/rpc/fft_pull`,
      `${URL}/rest/v1/rpc/fft_push`,
    ])
    expect(calls.map((c) => c.init.method)).toEqual(['POST', 'POST', 'POST'])
    expect(calls.map(bodyOf)).toEqual([{ p_code: 'abcdefgh' }, { p_token: TOKEN, p_since: null }, { p_token: TOKEN, p_changes: changes }])
    for (const call of calls) {
      expect(headersOf(call).get('apikey')).toBe('sb_publishable_xyz')
      expect(headersOf(call).get('content-type')).toBe('application/json')
      expect(headersOf(call).has('authorization')).toBe(false)
    }
  })

  // Given a legacy JWT anon key
  // When a call is made
  // Then Authorization: Bearer carries it too
  test('Bearer only for a JWT key', async () => {
    const { calls, fetchImpl } = fakeFetch(() => json({ status: 'wrong' }))
    await createRpcTransport({ url: URL, key: 'eyJhbGciOi.x.y' }, fetchImpl).check('abcdefgh')
    expect(headersOf(calls[0]).get('authorization')).toBe('Bearer eyJhbGciOi.x.y')
    expect(headersOf(calls[0]).get('apikey')).toBe('eyJhbGciOi.x.y')
  })

  // Given a stored cursor
  // When pulling with it
  // Then it is sent and returned as the exact string, never reparsed
  test('cursor passed through verbatim', async () => {
    const { calls, fetchImpl } = fakeFetch(() => json(okPull))
    const result = await createRpcTransport({ url: URL, key: 'k' }, fetchImpl).pull(TOKEN, '2026-11-29 10:00:00.1+00')
    expect(bodyOf(calls[0])).toEqual({ p_token: TOKEN, p_since: '2026-11-29 10:00:00.1+00' })
    expect(result).toEqual(okPull)
  })
})

describe('createRpcTransport answers', () => {
  // Given each fft_check answer
  // When check is called
  // Then the same status comes back
  test('check maps ok / wrong / locked', async () => {
    const answers = [{ status: 'ok', token: TOKEN }, { status: 'wrong' }, { status: 'locked', retryAfterS: 900 }]
    for (const answer of answers) {
      const { fetchImpl } = fakeFetch(() => json(answer))
      expect(await createRpcTransport({ url: URL, key: 'k' }, fetchImpl).check('abcdefgh')).toEqual(answer)
    }
  })

  // Given a revoked token
  // When pull or push is called
  // Then rejected
  test('rejected from pull and push', async () => {
    const { fetchImpl } = fakeFetch(() => json({ status: 'rejected' }))
    const transport = createRpcTransport({ url: URL, key: 'k' }, fetchImpl)
    expect(await transport.pull(TOKEN, null)).toEqual({ status: 'rejected' })
    expect(await transport.push(TOKEN, [])).toEqual({ status: 'rejected' })
  })

  // Given a push answer with an accepted and a refused change
  // When push is called
  // Then the results come back with the refused row's current value
  test('push results', async () => {
    const answer = {
      status: 'ok',
      results: [
        { key: 'person:p1', accepted: true },
        { key: 'attendance:f1:p1', accepted: false, current: okPull.attendance[0] },
        { key: 'festival:f1', accepted: false, current: okPull.festivals[0] },
      ],
    }
    const { fetchImpl } = fakeFetch(() => json(answer))
    expect(await createRpcTransport({ url: URL, key: 'k' }, fetchImpl).push(TOKEN, [])).toEqual(answer)
  })

  // Given a network error, HTTP 500, 540 (paused project), 401, 404 or an unparsable body
  // When any call is made
  // Then offline
  test('network and HTTP failures are offline', async () => {
    const failures: (() => Response | Promise<Response>)[] = [
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => json({ message: 'boom' }, 500),
      () => json({ message: 'paused' }, 540),
      () => json({ message: 'bad key' }, 401),
      () => json({ message: 'no function' }, 404),
      () => new Response('<html>not json', { status: 200 }),
    ]
    for (const failure of failures) {
      const { fetchImpl } = fakeFetch(failure)
      const transport = createRpcTransport({ url: URL, key: 'k' }, fetchImpl)
      expect(await transport.check('abcdefgh')).toEqual({ status: 'offline' })
      expect(await transport.pull(TOKEN, null)).toEqual({ status: 'offline' })
      expect(await transport.push(TOKEN, [])).toEqual({ status: 'offline' })
    }
  })

  // Given answers that do not match the contract
  // When parsed
  // Then offline (zod validation)
  test('invalid payloads are offline', async () => {
    const invalid = [
      { status: 'ok' },
      { ...okPull, cursor: 12 },
      { ...okPull, festivals: [{ id: 'f1', deleted: false, data: null }] },
      { ...okPull, people: [{ id: 'p1', updatedAt: 'x', deleted: false, data: 'Théo' }] },
      { status: 'maybe' },
      null,
    ]
    for (const body of invalid) {
      const { fetchImpl } = fakeFetch(() => json(body))
      expect(await createRpcTransport({ url: URL, key: 'k' }, fetchImpl).pull(TOKEN, null)).toEqual({ status: 'offline' })
    }
    const { fetchImpl } = fakeFetch(() => json({ status: 'locked' }))
    expect(await createRpcTransport({ url: URL, key: 'k' }, fetchImpl).check('abcdefgh')).toEqual({ status: 'offline' })
  })

  // Given a server that never answers
  // When 10 s pass
  // Then the request is aborted and the call resolves offline
  test('10 s timeout aborts', async () => {
    vi.useFakeTimers()
    let signal: AbortSignal | null | undefined
    const { fetchImpl } = fakeFetch(
      (call) =>
        new Promise<Response>((_, reject) => {
          signal = call.init.signal
          signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )
    const pending = createRpcTransport({ url: URL, key: 'k' }, fetchImpl).pull(TOKEN, null)
    await vi.advanceTimersByTimeAsync(9_999)
    expect(signal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(signal?.aborted).toBe(true)
    expect(await pending).toEqual({ status: 'offline' })
  })
})
