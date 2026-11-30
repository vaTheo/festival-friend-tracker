// Feature 004 (FR-007, research R13): sync is on only when both build values are set; the
// Playwright override exists in dev builds only.
import { describe, expect, test } from 'vitest'
import { readSyncConfig } from '@/sync/config'

const URL = 'https://abc.supabase.co'
const KEY = 'sb_publishable_xyz'
const env = { VITE_SUPABASE_URL: URL, VITE_SUPABASE_KEY: KEY }

describe('readSyncConfig', () => {
  // Given both build values
  // When read
  // Then a config with url and key
  test('both values give a config', () => {
    expect(readSyncConfig(env, undefined, false)).toEqual({ url: URL, key: KEY })
  })

  // Given a missing or empty value
  // When read
  // Then null (local-only build)
  test('either value empty or missing gives null', () => {
    expect(readSyncConfig({}, undefined, false)).toBeNull()
    expect(readSyncConfig({ VITE_SUPABASE_URL: URL }, undefined, false)).toBeNull()
    expect(readSyncConfig({ VITE_SUPABASE_KEY: KEY }, undefined, false)).toBeNull()
    expect(readSyncConfig({ VITE_SUPABASE_URL: '', VITE_SUPABASE_KEY: KEY }, undefined, false)).toBeNull()
    expect(readSyncConfig({ VITE_SUPABASE_URL: URL, VITE_SUPABASE_KEY: '  ' }, undefined, true)).toBeNull()
  })

  // Given a dev build with the Playwright override set
  // When read, even with empty build values
  // Then the override is used
  test('override used in dev', () => {
    const override = { url: 'http://fake.test/', key: 'fake' }
    expect(readSyncConfig({ VITE_SUPABASE_URL: '', VITE_SUPABASE_KEY: '' }, override, true)).toEqual({
      url: 'http://fake.test',
      key: 'fake',
    })
    expect(readSyncConfig(env, override, true)).toEqual({ url: 'http://fake.test', key: 'fake' })
  })

  // Given a production build with the override set
  // When read
  // Then the override is ignored
  test('production ignores the override', () => {
    const override = { url: 'http://fake.test', key: 'fake' }
    expect(readSyncConfig({}, override, false)).toBeNull()
    expect(readSyncConfig(env, override, false)).toEqual({ url: URL, key: KEY })
  })

  // Given an invalid override in dev
  // When read
  // Then the build values apply
  test('malformed override ignored', () => {
    expect(readSyncConfig(env, { url: 3 }, true)).toEqual({ url: URL, key: KEY })
    expect(readSyncConfig(env, 'x', true)).toEqual({ url: URL, key: KEY })
  })

  // Given a URL ending with a slash
  // When read
  // Then the slash is removed so the RPC path never doubles it
  test('trailing slash removed', () => {
    expect(readSyncConfig({ ...env, VITE_SUPABASE_URL: `${URL}/` }, undefined, false)).toEqual({ url: URL, key: KEY })
  })
})
