// Seeded randomness for bars, scenes and clicks (data-model.md "Seed"): a festival id always
// yields the same look on every platform, so nothing visual may use Math.random.

/** A generator of numbers in [0, 1). */
export type Rng = () => number

/** 32-bit FNV-1a over UTF-16 code units, unsigned. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Mulberry32: tiny, fast, and identical to the mock-up so its scenes port value for value. */
export function mulberry32(seed: number): Rng {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The stream of a person's looks (skin, hair, pants): same person, same face on every platform. */
export const looksRng = (personId: string): Rng => mulberry32(fnv1a(`person:${personId}:looks`))

/** One item, consuming exactly one draw. */
export function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

/** A number in [min, max), consuming exactly one draw. */
export function range(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng()
}

/** A shuffled copy (Fisher-Yates), consuming `length - 1` draws; the input is left untouched. */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const result = items.slice()
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
