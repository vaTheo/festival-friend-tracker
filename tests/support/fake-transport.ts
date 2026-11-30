// A `Transport` over FakeSupabase for engine tests (004 R14): JSON round trips like the wire,
// `fake.offline` and what the SQL raises (HTTP 400) both answer `offline`, like the RPC transport.
import type { Change, CheckResult, PullPayload, PushResult, Transport, TransportResult } from '@/sync/types'
import { FakeRaise, type FakeFunction, type FakeSupabase } from './fake-supabase'

export interface FakeCall {
  fn: FakeFunction
  body: Record<string, unknown>
  answer: unknown
}

export interface FakeTransport extends Transport {
  /** This device's calls only, in order (several devices may share one fake). */
  calls: FakeCall[]
  /** While set, every call waits for this promise before reaching the fake. */
  gate: Promise<void> | null
}

const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

async function call<T>(
  fake: FakeSupabase,
  transport: FakeTransport,
  fn: FakeFunction,
  body: Record<string, unknown>,
): Promise<TransportResult<T>> {
  const record: FakeCall = { fn, body: wire(body), answer: null }
  transport.calls.push(record)
  if (transport.gate) await transport.gate
  let answer: TransportResult<T>
  if (fake.offline || fake.paused) answer = { status: 'offline' }
  else {
    try {
      answer = wire(fake.handle(fn, wire(body))) as T
    } catch (error) {
      if (!(error instanceof FakeRaise)) throw error
      answer = { status: 'offline' }
    }
  }
  record.answer = answer
  return answer
}

export function fakeTransport(fake: FakeSupabase): FakeTransport {
  const transport: FakeTransport = {
    calls: [],
    gate: null,
    check: (code) => call<CheckResult>(fake, transport, 'fft_check', { p_code: code.trim() }),
    pull: (token, since) => call<PullPayload>(fake, transport, 'fft_pull', { p_token: token, p_since: since }),
    push: (token, changes: Change[]) => call<PushResult>(fake, transport, 'fft_push', { p_token: token, p_changes: changes }),
  }
  return transport
}

/** The calls of one function, e.g. `callsOf(t, 'fft_push').map((c) => c.body.p_changes)`. */
export function callsOf(transport: FakeTransport, fn: FakeFunction): FakeCall[] {
  return transport.calls.filter((c) => c.fn === fn)
}
