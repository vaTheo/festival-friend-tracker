// Le spin jam, the act of a group size (spike scenarios/spin-jam/acts.ts makeAct): a pure frame per
// act time. Feet are kept on the stage, so the smallest phone cell squeezes the act instead of
// walking off the edges.
import { clamp, type Spot } from '@/domain/motion'
import type { Bounds } from '@/features/scenes/engine/scenario'
import { runPhases, type Frame, type Phase } from './act-kit'
import { bigAct } from './big-acts'
import { groupAct } from './group-acts'
import { landmarks, type Landmarks } from './layout'
import { duoAct, soloAct } from './small-acts'

export type ActKind = 'none' | 'solo' | 'duo' | 'group' | 'big'

export interface Act {
  L: Landmarks
  n: number
  frame(time: number): Frame
  /** Where person i stands when the act starts (act time 0). */
  start(i: number): Spot
}

export function actOf(n: number): ActKind {
  return n === 0 ? 'none' : n === 1 ? 'solo' : n === 2 ? 'duo' : n <= 5 ? 'group' : 'big'
}

function phasesOf(n: number, L: Landmarks): Phase[] {
  const kind = actOf(n)
  if (kind === 'solo') return soloAct(L)
  if (kind === 'duo') return duoAct(L)
  return kind === 'group' ? groupAct(n, L) : bigAct(n, L)
}

function onStage(b: Bounds, x: number): number {
  return clamp(x, b.left, b.right)
}

/** The act for `n` people (at least one) on this stage. */
export function makeAct(n: number, b: Bounds): Act {
  const L = landmarks(b)
  const phases = phasesOf(n, L)
  return {
    L,
    n,
    frame(time) {
      const f = runPhases(n, phases, time)
      for (const a of f.actors) a.x = onStage(b, a.x)
      return f
    },
    start(i) {
      const s = phases[0].spot(i, 0)
      return { x: onStage(b, s.x), z: s.z }
    },
  }
}
