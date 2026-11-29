// The only network code of the app: three JSON POSTs to the Supabase RPC endpoint (research R1).
// Every failure (network, 10 s timeout, non-2xx, bad body) is the `offline` status (research R2).
import type { z } from 'zod'
import { checkResultSchema, pullPayloadSchema, pushResultSchema } from './schema'
import type { SyncConfig, Transport, TransportResult } from './types'

export const TIMEOUT_MS = 10_000

export interface Timers {
  setTimeout(callback: () => void, ms: number): ReturnType<typeof setTimeout>
  clearTimeout(id: ReturnType<typeof setTimeout>): void
}

// Looked up at call time, so Vitest fake timers apply.
const realTimers: Timers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (id) => clearTimeout(id),
}

const OFFLINE = { status: 'offline' } as const

function headersFor(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
  // Legacy anon keys are JWTs; new publishable keys are refused in Authorization (research R1).
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`
  return headers
}

async function call<T>(
  config: SyncConfig,
  fetchImpl: typeof fetch,
  timers: Timers,
  fn: string,
  body: object,
  schema: z.ZodType<T>,
): Promise<TransportResult<T>> {
  const controller = new AbortController()
  const timer = timers.setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetchImpl(`${config.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: headersFor(config.key),
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!response.ok) return OFFLINE
    const parsed = schema.safeParse(await response.json())
    return parsed.success ? parsed.data : OFFLINE
  } catch {
    return OFFLINE
  } finally {
    timers.clearTimeout(timer)
  }
}

export function createRpcTransport(
  config: SyncConfig,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  timers: Timers = realTimers,
): Transport {
  return {
    check: (code) => call(config, fetchImpl, timers, 'fft_check', { p_code: code.trim() }, checkResultSchema),
    pull: (token, since) => call(config, fetchImpl, timers, 'fft_pull', { p_token: token, p_since: since }, pullPayloadSchema),
    push: (token, changes) => call(config, fetchImpl, timers, 'fft_push', { p_token: token, p_changes: changes }, pushResultSchema),
  }
}
