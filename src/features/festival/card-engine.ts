// The card stage's one warm scene engine (003 R15, perf pass G13/R5): opening a card, or going from
// card to card, reuses one canvas and one WebGL context instead of creating, compiling and losing
// a context each time. Never more than one card context, so the page keeps two at most.
import type { DetailLevel } from '@/features/scenes/governor'
import type { EngineMode, EngineState, SceneEngine } from '@/features/scenes/engine/scene-engine'
import type { SceneStage } from '@/features/scenes/useStages'

type EngineModule = typeof import('@/features/scenes/engine/scene-engine')

export interface CardOwner {
  onState(state: EngineState, ready: boolean): void
  onDetail(level: DetailLevel): void
}

export interface CardLease {
  canvas: HTMLCanvasElement
  setStages(stages: SceneStage[]): void
  setMode(mode: EngineMode): void
  release(): void
}

interface Slot {
  canvas: HTMLCanvasElement
  engine: SceneEngine
  owner: CardOwner | null
  stages: SceneStage[]
  /** Governor level reached: a stepped-down engine is not handed to the next card. */
  level: DetailLevel
  /** The context was lost while a card used it: replaced once that card lets go. */
  lost: boolean
}

/** Idle time after the last card closed before the context is freed. */
export const CARD_IDLE_MS = 30_000
/** Classes of the card canvas; `opacity-100` is added once its first frame is drawn. */
export const CARD_CANVAS_CLASS = 'absolute inset-0 size-full opacity-0 transition-opacity duration-(--dur-glow)'
const SHOWN_CLASS = 'opacity-100'

let slot: Slot | null = null
let idleTimer = 0

function onHidden() {
  if (document.visibilityState === 'hidden' && slot && !slot.owner) disposeCardEngine()
}

function onLost() {
  if (!slot) return
  if (slot.owner) slot.lost = true
  else disposeCardEngine()
}

function cancelIdle() {
  window.clearTimeout(idleTimer)
  idleTimer = 0
}

function create(mod: EngineModule, mode: EngineMode): Slot {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('role', 'presentation')
  canvas.className = CARD_CANVAS_CLASS
  // The engine reports its first state while being created, before the slot exists.
  const ref: { slot?: Slot } = {}
  // Throws without WebGL: the card then keeps its gradient.
  const engine = mod.createSceneEngine(canvas, {
    mode,
    onState: (state, ready) => ref.slot?.owner?.onState(state, ready),
    onDetail: (level) => {
      if (!ref.slot) return
      ref.slot.level = level
      ref.slot.owner?.onDetail(level)
    },
    prewarm: false,
  })
  ref.slot = { canvas, engine, owner: null, stages: [], level: 0, lost: false }
  canvas.addEventListener('webglcontextlost', onLost)
  document.addEventListener('visibilitychange', onHidden)
  return ref.slot
}

/** Frees the warm engine and its context now (idle timeout, hidden tab, lost context). */
export function disposeCardEngine() {
  cancelIdle()
  if (!slot) return
  const { canvas, engine } = slot
  slot = null
  // Removed first: dispose loses the context on purpose, which must not re-enter onLost.
  canvas.removeEventListener('webglcontextlost', onLost)
  document.removeEventListener('visibilitychange', onHidden)
  canvas.remove()
  engine.dispose()
}

// Parked out of view, the last scene keeps its materials, so its shader programs stay compiled for
// the next card, while the engine sees no visible stage: paused, its loop stopped (SC-010).
function parked({ box, freeHeight, spec }: SceneStage): SceneStage {
  const height = box.bottom - box.top
  return { box: { ...box, top: -2 * height, bottom: -height }, freeHeight, spec }
}

function release(owned: Slot, owner: CardOwner) {
  if (slot !== owned || owned.owner !== owner) return
  owned.owner = null
  owned.engine.setStages(owned.stages.map(parked), 0)
  owned.canvas.classList.remove(SHOWN_CLASS)
  owned.canvas.remove()
  // A stepped-down governor never steps back up: the next card starts at full detail, as before.
  if (owned.lost || owned.level > 0) return disposeCardEngine()
  idleTimer = window.setTimeout(disposeCardEngine, CARD_IDLE_MS)
}

/**
 * The card engine for `owner`, created on first use and kept warm between cards; a newer owner
 * takes it over (the canvas moves to its box). Throws when WebGL is unavailable.
 */
export function acquireCardEngine(mod: EngineModule, mode: EngineMode, owner: CardOwner): CardLease {
  cancelIdle()
  slot ??= create(mod, mode)
  const owned = slot
  owned.owner = owner
  owned.canvas.classList.remove(SHOWN_CLASS)
  owned.engine.setMode(mode)
  return {
    canvas: owned.canvas,
    setStages(stages) {
      if (slot !== owned || owned.owner !== owner) return
      owned.stages = stages
      owned.engine.setStages(stages, 0)
    },
    setMode(mode) {
      if (slot === owned && owned.owner === owner) owned.engine.setMode(mode)
    },
    release: () => release(owned, owner),
  }
}
