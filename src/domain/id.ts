// Ids of new festivals and people: UUIDs, so two devices of a synced group never mint the same id.
type CryptoLike = Partial<Pick<Crypto, 'randomUUID' | 'getRandomValues'>>

/**
 * A new random id (UUID v4 format). `crypto.randomUUID` only exists in secure
 * contexts, and the app may be opened over plain http on a LAN address, so
 * fall back to `getRandomValues` (available everywhere) or `Math.random`.
 */
export function newId(cryptoImpl: CryptoLike | null = globalThis.crypto ?? null): string {
  if (typeof cryptoImpl?.randomUUID === 'function') return cryptoImpl.randomUUID()

  const bytes = new Uint8Array(16)
  if (typeof cryptoImpl?.getRandomValues === 'function') cryptoImpl.getRandomValues(bytes)
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // variant 10xx
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
