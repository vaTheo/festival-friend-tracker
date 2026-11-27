import { describe, expect, test } from 'vitest'
import { newId } from '@/domain/id'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('newId', () => {
  test('uses crypto.randomUUID when available', () => {
    expect(newId({ randomUUID: () => 'from-crypto' } as unknown as Crypto)).toBe('from-crypto')
  })

  test('falls back when randomUUID is missing (plain http on a LAN address)', () => {
    const insecure = { getRandomValues: crypto.getRandomValues.bind(crypto) } as unknown as Crypto
    const ids = new Set(Array.from({ length: 200 }, () => newId(insecure)))
    expect(ids.size).toBe(200)
    for (const id of ids) expect(id).toMatch(UUID)
  })

  test('falls back to Math.random when there is no crypto at all', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId(null)))
    expect(ids.size).toBe(200)
    for (const id of ids) expect(id).toMatch(UUID)
  })

  test('default: a UUID from the environment', () => {
    expect(newId()).toMatch(UUID)
  })
})
