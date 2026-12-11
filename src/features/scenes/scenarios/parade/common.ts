// La parade, shared bits (spike scenarios/parade/common.ts): acts by group size, clicks by cast
// index, pure facing helpers, analytic hand points (a thrown or held thing is placed at a click time
// without posing a character) and the marks over the heads.
import * as THREE from 'three'
import { angleTo, clamp, type TimedClick } from '@/domain/motion'
import { markMaterial } from '@/features/scenes/engine/marks'
import type { Bounds, Side } from '@/features/scenes/engine/scenario'

export interface Place {
  x: number
  z: number
  face: number
}

/** A click on cast index `index` at scene time `time` (the acts count people by place in the cast). */
export interface IndexedClick {
  index: number
  time: number
}

/** Clicks read in the cast `ids`; clicks on anyone else are dropped. */
export function indexClicks(clicks: readonly TimedClick[], ids: readonly string[]): IndexedClick[] {
  return clicks.flatMap((c) => {
    const index = ids.indexOf(c.id)
    return index < 0 ? [] : [{ index, time: c.time }]
  })
}

export type Act = 'solo' | 'duo' | 'dragon' | 'chase'
export const actOf = (n: number): Act => (n <= 1 ? 'solo' : n === 2 ? 'duo' : n <= 5 ? 'dragon' : 'chase')
/** Acts whose props and click reactions carry over a people change: 5 <-> 6 keeps the same dragon. */
export const family = (a: Act) => (a === 'chase' ? 'dragon' : a)
export const isBand = (a: Act) => a === 'solo' || a === 'duo'

/** The spike's one-day (narrow) and seven-day (wide) stages are width classes here (R12). */
export const isNarrow = (b: Bounds) => b.widthClass === 'narrow'
export const isWide = (b: Bounds) => b.widthClass === 'wide'

export const centreX = (b: Bounds) => (b.left + b.right) / 2
export const halfUsable = (b: Bounds) => (b.right - b.left) / 2

/** Yaw towards (dx, dz), blended towards the camera (a pure profile hides the far arm). */
export const turnTo = (dx: number, dz: number, toward = 0.35) => angleTo(0, 0, dx, dz) * (1 - toward)
/**
 * Yaw towards (dx, dz), pulled towards the camera for sideways ways (k = pull at a pure profile) but
 * continuous all round the circle: walking away it shows its back, never snaps through ±π.
 */
export const turnSoft = (dx: number, dz: number, k = 0.5) => {
  const a = angleTo(0, 0, dx, dz)
  return a - k * Math.sin(a)
}
/** Facing while marching along x (v > 0: right); passes through the camera at the turn, never snaps. */
export const marchFace = (v: number) => (Math.PI / 2) * 0.65 * clamp(3 * v, -1, 1)
/** 0..1..0 over u in [0, 1], 0 outside. */
export const bump = (u: number) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u))
/** Camera-side arm for a facing (facing right shows the left arm). */
export const cameraSide = (face: number): Side => (face > 0 ? 'L' : 'R')

/**
 * World point of a hand for a character standing at (x, y0, z) facing `face` with only `armsUp(raise, side)`
 * applied (no lean): same numbers as the chibi rig (shoulder at local (±0.15, 0.45), grip 0.2 down the arm).
 */
export function handPoint(out: THREE.Vector3, x: number, y0: number, z: number, face: number, side: Side, raise: number, scale: number): THREE.Vector3 {
  const s = side === 'R' ? 1 : -1
  const a = s * (0.15 + 2.75 * raise)
  const lx = (s * 0.15 + 0.2 * Math.sin(a)) * scale
  const ly = (0.45 - 0.2 * Math.cos(a)) * scale
  return out.set(x + lx * Math.cos(face), y0 + ly, z - lx * Math.sin(face))
}

/** Little eighth note (whistling), 1 unit tall, base at the origin; drawn over everything like a kit mark. */
export function noteMark(colour: string): { mesh: THREE.Mesh; geometry: THREE.BufferGeometry } {
  const head = new THREE.Shape()
  head.absellipse(0, 0.14, 0.2, 0.14, 0, Math.PI * 2, false, -0.4)
  const stem = new THREE.Shape()
  stem.moveTo(0.12, 0.16)
  stem.lineTo(0.2, 0.16)
  stem.lineTo(0.2, 1)
  stem.lineTo(0.12, 1)
  stem.closePath()
  const flagShape = new THREE.Shape()
  flagShape.moveTo(0.2, 1)
  flagShape.lineTo(0.5, 0.72)
  flagShape.lineTo(0.46, 0.62)
  flagShape.lineTo(0.2, 0.8)
  flagShape.closePath()
  const geometry = new THREE.ShapeGeometry([head, stem, flagShape], 6)
  const mesh = new THREE.Mesh(geometry, markMaterial(colour))
  mesh.name = 'mark-note'
  mesh.renderOrder = 10
  return { mesh, geometry }
}

/** Puts a mark over a head point, its top under the ceiling. */
export function showMark(m: THREE.Object3D, b: Bounds, head: THREE.Vector3, lift = 0.42, scale = 0.28): void {
  m.visible = true
  m.scale.setScalar(scale)
  m.position.set(head.x, Math.min(head.y + lift, b.ceiling(head.z) - scale - 0.05), head.z)
}
