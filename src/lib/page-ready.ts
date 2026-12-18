// First readiness of the calendar scenes, latched for the page loader (003 T082): the overlay sits
// deep in the calendar, the loader at the app root, and only the first "ready" matters to it. Never reset: one loader per page load.

/** `immediate`: no scene will ever draw (no WebGL), so the loader leaves without its fade. */
type ReadyListener = (immediate: boolean) => void

let reached: { immediate: boolean } | null = null
const listeners = new Set<ReadyListener>()

export function markScenesReady(immediate: boolean) {
  if (reached) return
  reached = { immediate }
  for (const listener of listeners) listener(immediate)
}

/** Calls `listener` once the scenes are first ready (at once if they already were); returns the unsubscribe. */
export function onScenesReady(listener: ReadyListener): () => void {
  if (reached) {
    listener(reached.immediate)
    return () => {}
  }
  listeners.add(listener)
  return () => listeners.delete(listener)
}
