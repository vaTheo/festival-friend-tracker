// Lazy entry of the scene engine (003 R10/R11), reached only through `import()` from SceneOverlay.
// STUB until T045: it creates the WebGL context and reports the runtime state with zero draws,
// so the overlay's state machine, readiness and markers can be tested before `three` arrives.
import type { SceneStage } from '@/features/scenes/useStages'

/** States the engine reports; `off`, `loading` and `unsupported` belong to the overlay. */
export type EngineState = 'running' | 'still' | 'paused' | 'lost'
export type EngineMode = 'running' | 'still'

export interface SceneEngineOptions {
  mode: EngineMode
  /**
   * Called on every state or readiness change. Contract for the real engine: `setStages` with a
   * different stage set reports `ready = false` synchronously, then `true` after a complete draw.
   */
  onState(state: EngineState, ready: boolean): void
}

export interface SceneEngine {
  /** Stages in scroller coordinates; `viewTop` is the weekday header bottom (nothing drawn above). */
  setStages(stages: SceneStage[], viewTop: number): void
  redraw(): void
  setMode(mode: EngineMode): void
  dispose(): void
}

/** Throws when WebGL is unavailable: the overlay turns that into `unsupported`. */
export function createSceneEngine(canvas: HTMLCanvasElement, opts: SceneEngineOptions): SceneEngine {
  const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
  if (!gl) throw new Error('WebGL unavailable')
  let mode = opts.mode
  let count = 0
  let lost = false
  let last = ''

  const report = () => {
    const hidden = document.visibilityState === 'hidden'
    const state: EngineState = lost ? 'lost' : hidden || count === 0 ? 'paused' : mode
    // Zero draws: every state but `lost` is ready at once.
    const key = `${state}:${!lost}`
    if (key === last) return
    last = key
    opts.onState(state, !lost)
  }
  const onLost = (event: Event) => {
    event.preventDefault()
    lost = true
    report()
  }
  const onRestored = () => {
    lost = false
    report()
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', report)
  report()

  return {
    setStages(stages) {
      count = stages.length
      report()
    },
    redraw: report,
    setMode(next) {
      mode = next
      report()
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      document.removeEventListener('visibilitychange', report)
    },
  }
}
