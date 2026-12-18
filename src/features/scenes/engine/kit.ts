// Scene kit (006, spike shared/kit.ts, three.js parts): walking between two spots, a leaver's goodbye
// and swarms of small identical things. Pure in time: same time, same pose. The pure timing helpers
// live in src/domain (motion.ts timeline, scene-people.ts peopleDiff / changeProgress / FAREWELL_S).
import * as THREE from 'three'
import { angleTo, clamp, lerp, type Spot } from '@/domain/motion'
import { FAREWELL_S, type PeopleChange } from '@/domain/scene-people'
import { G } from './characters'
import type { Bounds, Character, Side } from './scenario'

/** Walk-cycle radians per world unit walked (one stride pair ≈ 0.7 world units). */
export const STRIDE = (Math.PI * 2) / 0.7
/** Default seconds a leaver waves on the spot before walking off. */
export const GOODBYE_WAVE_S = 0.7
/** Walking speed off stage (world units per second) before the farewell cap speeds it up. */
const GOODBYE_SPEED = 3.2
/** Off-stage margin past the visible edge (world units). */
export const EXIT_MARGIN = 0.6

/** The stage edges a goodbye needs (a scene's own landmarks can stand in for the bounds). */
export type GoodbyeEdges = Pick<Bounds, 'left' | 'right' | 'width'>

/** Where a goodbye from `from` leaves the stage: past the nearest side (or `side`). */
export function goodbyeExit(from: Spot, bounds: GoodbyeEdges, side?: -1 | 1): Spot {
  const s = side ?? (from.x < (bounds.left + bounds.right) / 2 ? -1 : 1)
  return { x: s * (bounds.width / 2 + EXIT_MARGIN), z: from.z }
}

/**
 * Seconds from the change until a default-timed goodbye from `from` is off stage, capped under
 * FAREWELL_S. Scenes that mirror the leaver's path (the others' wave target) use it to stay in step.
 */
export function goodbyeTotal(from: Spot, bounds: GoodbyeEdges, waveS = GOODBYE_WAVE_S, side?: -1 | 1): number {
  const exit = goodbyeExit(from, bounds, side)
  return Math.min(FAREWELL_S - 0.1, waveS + Math.max(1, Math.abs(exit.x - from.x) / GOODBYE_SPEED))
}

/**
 * Places `c` at `u` (0..1, clamped) of the straight way from `from` to `to`; while 0 < u < 1 it faces
 * the way (blended `towardCamera` towards the camera) and walks with a cycle scaled by the distance.
 * At u <= 0 or >= 1 it only places: pose and facing are the caller's then.
 */
export function walkTo(c: Character, from: Spot, to: Spot, u: number, towardCamera = 0.25): Character {
  const k = clamp(u)
  c.place(lerp(from.x, to.x, k), lerp(from.z, to.z, k))
  const d = Math.hypot(to.x - from.x, to.z - from.z)
  if (k > 0 && k < 1 && d > 1e-3) c.face(angleTo(from.x, from.z, to.x, to.z) * (1 - towardCamera)).walk(k * d * STRIDE, 1)
  return c
}

/** The arm on the camera side: facing screen right (+yaw) that is the character's own left. */
function cameraArm(yaw: number): Side {
  return yaw > 0 ? 'L' : 'R'
}

interface GoodbyeOptions {
  /** Seconds of waving on the spot before walking (default GOODBYE_WAVE_S). */
  waveS?: number
  /** Seconds from the change to off stage (default: by distance); capped under FAREWELL_S. */
  totalS?: number
  /** Side to leave by: -1 left, +1 right (default: the side nearest `from`). */
  side?: -1 | 1
  /** Who to wave at while standing (default: towards the stage middle). */
  towards?: Spot
}

/**
 * A leaver's goodbye (a character made with `{ leaver: true }`): it waves at `from` (its place in the
 * old layout) turned to the group, then walks off the nearest side waving over its shoulder, and is
 * hidden once off stage, always before FAREWELL_S. Returns 0..1 (1 = gone). Without a change it only
 * stands at `from`, waving.
 */
export function goodbye(c: Character, from: Spot, time: number, change: PeopleChange | null, bounds: Bounds, options: GoodbyeOptions = {}): number {
  const s = change ? time - change.at : 0
  const mid = (bounds.left + bounds.right) / 2
  const exit = goodbyeExit(from, bounds, options.side)
  const waveS = options.waveS ?? GOODBYE_WAVE_S
  // Never longer than the farewell: the stage drops the leaver at FAREWELL_S.
  const totalS = Math.min(FAREWELL_S - 0.1, options.totalS ?? goodbyeTotal(from, bounds, waveS, options.side))
  if (s < waveS) {
    const to = options.towards ?? { x: mid, z: from.z }
    c.place(from.x, from.z).faceTowards(to.x, to.z, 0.45)
    c.wave(time, cameraArm(c.root.rotation.y))
    return 0
  }
  const u = clamp((s - waveS) / Math.max(0.1, totalS - waveS))
  walkTo(c, from, exit, u)
  if (u < 0.6) c.wave(time, cameraArm(c.root.rotation.y))
  if (u >= 1) c.root.visible = false
  return u
}

/**
 * Many small identical things in ONE instanced draw (sparks, bubbles, confetti). Call `clear()` at
 * the start of each update, then `set` the ones shown: nothing carries over.
 */
export interface Swarm {
  object: THREE.InstancedMesh
  clear(): void
  set(i: number, x: number, y: number, z: number, scale: number): void
  dispose(): void
}

/** Zero-scale instance matrix: an instance that draws nothing. Read only. */
export const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)
const placed = new THREE.Matrix4()

export function swarm(count: number, material: THREE.Material, geometry: THREE.BufferGeometry = G.ball): Swarm {
  const object = new THREE.InstancedMesh(geometry, material, count)
  object.name = 'swarm'
  object.frustumCulled = false
  const self: Swarm = {
    object,
    clear() {
      for (let i = 0; i < count; i++) object.setMatrixAt(i, HIDDEN)
      object.instanceMatrix.needsUpdate = true
    },
    set(i, x, y, z, scale) {
      if (i < 0 || i >= count) return
      object.setMatrixAt(i, placed.makeScale(scale, scale, scale).setPosition(x, y, z))
      object.instanceMatrix.needsUpdate = true
    },
    dispose() {
      object.dispose()
    },
  }
  self.clear()
  return self
}
