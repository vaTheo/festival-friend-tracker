// La parade, where the shared before/after acts stand (006 T123): the alley's middle ground in front
// of the tent row, read from the stage bounds.
import { onStage, type AmbianceSpots, type Bounds } from '@/features/scenes/engine/scenario'
import { centreX, halfUsable } from './common'

/** Before / after (engine/ambiances.ts): tents and the sleep pile in the alley, in front of the tent row. */
export function ambianceSpots(b: Bounds): AmbianceSpots {
  const cx = centreX(b)
  const hw = Math.min(halfUsable(b), 4.5)
  return onStage(b, { x0: cx - hw, x1: cx + hw, back: -0.85, front: 0.6 }, { x: cx, z: -0.1 })
}
