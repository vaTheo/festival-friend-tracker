import type { StorageLike } from '@/storage/store'

/** In-memory storage; `failWrites` makes writes throw like a full or blocked storage. */
export class FakeStorage implements StorageLike {
  items = new Map<string, string>()
  failWrites = false
  constructor(initial: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(initial)) this.items.set(k, v)
  }
  get length() {
    return this.items.size
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null
  }
  getItem(key: string) {
    return this.items.get(key) ?? null
  }
  setItem(key: string, value: string) {
    if (this.failWrites) throw new DOMException('quota', 'QuotaExceededError')
    this.items.set(key, value)
  }
  removeItem(key: string) {
    if (this.failWrites) throw new DOMException('blocked', 'SecurityError')
    this.items.delete(key)
  }
}
