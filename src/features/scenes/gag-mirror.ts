// Gag a stage's scene plays now (003 FR-031), from the renderer to the overlay's `data-gag`. No React
// and no `three`, so the main chunk (SceneOverlay) and the engine chunk (renderer) both import it.
import type { Gag, SceneSpec } from '@/domain/scene-spec'

type GagListener = (spec: SceneSpec, gag: Gag | null) => void
const listeners = new Set<GagListener>()

/** Follows the gag each stage shows (by its spec); returns the unsubscribe function. */
export function watchGags(listener: GagListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Called by the renderer when the gag a stage shows starts (kind) or ends (null). */
export function reportGag(spec: SceneSpec, gag: Gag | null) {
  for (const listener of listeners) listener(spec, gag)
}
