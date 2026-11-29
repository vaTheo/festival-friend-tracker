// Joyful jump of a just-added attendee's character (003 R14, FR-022): a crouch, a hop with both
// arms up and waving, a squashed landing, once and under 1 s. Applied over the activity's own pose
// and undone before its next update, so moves that set a value once (river) never drift.
import * as THREE from 'three'
import type { JumpRequest } from '@/features/scenes/jump-request'
import type { Chibi } from '../characters'

export const JUMP_S = 0.8
// Local units (a chibi is ~0.9 tall): about a third of its height, ~9 px at 1280.
const HOP = 0.32
const ARMS_UP = 2.75

interface Saved {
  y: number
  scale: THREE.Vector3
  armL: THREE.Euler
  armR: THREE.Euler
}

export interface Jumps {
  /** Before the pieces update: puts back the values the last pose overrode. */
  restore(): void
  /** After the pieces update; `still` frames never jump and end a jump in flight. */
  update(time: number, still: boolean): void
  dispose(): void
}

const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function save(c: Chibi): Saved {
  return { y: c.root.position.y, scale: c.body.scale.clone(), armL: c.armL.rotation.clone(), armR: c.armR.rotation.clone() }
}

function put(c: Chibi, saved: Saved) {
  c.root.position.y = saved.y
  c.body.scale.copy(saved.scale)
  c.armL.rotation.copy(saved.armL)
  c.armR.rotation.copy(saved.armR)
}

/** Pose at progress `u` in [0, 1], over the activity pose `base`. */
function pose(c: Chibi, base: Saved, u: number) {
  // Crouch (0–0.15), air (0.15–0.8), landing squash (0.8–1).
  const air = u > 0.15 && u < 0.8 ? Math.sin((Math.PI * (u - 0.15)) / 0.65) : 0
  const squash = Math.max(0, 1 - Math.abs(u - 0.08) / 0.08) + Math.max(0, 1 - Math.abs(u - 0.9) / 0.1)
  c.root.position.y = base.y + air * HOP
  c.body.scale.set(base.scale.x * (1 + squash * 0.12 - air * 0.05), base.scale.y * (1 - squash * 0.14 + air * 0.08), base.scale.z)
  // Arms swing up as it crouches and stay up, hands waving, until the landing.
  const up = smooth(0, 0.15, u) * (1 - smooth(0.85, 1, u))
  const wave = Math.sin(u * Math.PI * 6) * 0.22
  c.armL.rotation.set(base.armL.x * (1 - up), base.armL.y * (1 - up), THREE.MathUtils.lerp(base.armL.z, -ARMS_UP - wave, up))
  c.armR.rotation.set(base.armR.x * (1 - up), base.armR.y * (1 - up), THREE.MathUtils.lerp(base.armR.z, ARMS_UP + wave, up))
}

/** The jump `request` asks of `chibis` (indexed like `spec.characters`); a no-op without one. */
export function createJumps(request: JumpRequest | undefined, chibis: Chibi[]): Jumps {
  let pending = request
  const jumpers = request ? request.characters.map((i) => chibis[i]).filter((c) => c !== undefined) : []
  let start: number | null = null
  let saved: Saved[] | null = null
  const finish = () => {
    if (start !== null) pending?.onEnd()
    pending = undefined
  }
  return {
    restore() {
      const base = saved
      if (base) jumpers.forEach((c, i) => put(c, base[i]))
      saved = null
    },
    update(time, still) {
      if (!pending || jumpers.length === 0) return
      if (still || (start === null && performance.now() > pending.before)) return finish()
      if (start === null) {
        start = time
        pending.onStart()
      }
      const u = (time - start) / JUMP_S
      if (u >= 1 || u < 0) return finish()
      const base = jumpers.map(save)
      saved = base
      jumpers.forEach((c, i) => pose(c, base[i], u))
    },
    dispose: finish,
  }
}
