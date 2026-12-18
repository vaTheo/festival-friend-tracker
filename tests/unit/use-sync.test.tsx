import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { useSync } from '@/features/sync/use-sync'
import { createAppStore } from '@/storage/store'
import type { SyncEngine } from '@/sync/engine'

// Feature 004 code screen state (useSync): the busy flag always comes back, whatever the engine does.

const engineMock = vi.hoisted(() => ({ submitCode: (_code: string): Promise<unknown> => Promise.resolve({ ok: true }) }))

vi.mock('@/sync/engine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/sync/engine')>()
  return {
    ...real,
    createSyncEngine: (options: Parameters<typeof real.createSyncEngine>[0]): SyncEngine => ({
      ...real.createSyncEngine(options),
      submitCode: (code) => engineMock.submitCode(code) as ReturnType<SyncEngine['submitCode']>,
    }),
  }
})

const config = { url: 'https://fft-unit.supabase.test', key: 'sb_publishable_unit' }

describe('useSync', () => {
  // No real network: the engine's start-up cycle has no token, this only guards a slip.
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline in unit tests')))))
  afterEach(() => vi.unstubAllGlobals())

  // Given an engine whose submitCode throws (a bug in a transform)
  // When the friend submits a code
  // Then the screen is not stuck busy: pending is false again and the error surfaces to the caller
  test('a rejected submitCode does not leave the screen busy', async () => {
    engineMock.submitCode = () => Promise.reject(new Error('transform bug'))
    const store = createAppStore(undefined, undefined, { sync: true })
    const { result } = renderHook(() => useSync(store, config))
    let thrown: unknown = null
    await act(async () => {
      await result.current.submit('soleil-de-juin').catch((error: unknown) => {
        thrown = error
      })
    })
    expect(thrown).toBeInstanceOf(Error)
    expect(result.current.pending).toBe(false)
    expect(result.current.needsCode).toBe(true)
  })

  // Given an engine answering « Code incorrect »
  // When the friend submits a code
  // Then pending goes back to false and the error is exposed for the code screen
  test('a refusal ends the busy state and exposes the error', async () => {
    engineMock.submitCode = () => Promise.resolve({ error: 'wrong' })
    const store = createAppStore(undefined, undefined, { sync: true })
    const { result } = renderHook(() => useSync(store, config))
    await act(() => result.current.submit('mauvais'))
    expect(result.current.pending).toBe(false)
    expect(result.current.error).toEqual({ error: 'wrong' })
  })
})
