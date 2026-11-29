// Idle scheduling shared by the overlay (lazy engine load) and the engine (deferred rebuilds):
// a plain module so the overlay can use it without pulling three into the first bundle.

/**
 * Runs `run` at the next idle period, bounded by `timeoutMs`; where `requestIdleCallback` is
 * missing (Safari) it falls back to a plain timer. Returns the cancel function.
 */
export function whenIdle(run: () => void, timeoutMs = 2000, fallbackMs = timeoutMs / 4): () => void {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(run, { timeout: timeoutMs })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(run, fallbackMs)
  return () => clearTimeout(id)
}
