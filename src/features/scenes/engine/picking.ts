// Hit-testing of characters (006 R10, FR-019): a click lands on a character when it falls in its head +
// torso box on a calendar stage, or within 34 px of its head on the roomier card stage. Boxes are read
// from the last pose, in stage CSS px; the character nearest the camera wins an overlap.
import * as THREE from 'three'
import type { Bounds, Character } from './scenario'

/** Card stage hit radius around the head, CSS px (the prototype's). */
export const CARD_PICK_RADIUS = 34
// Head sphere radius in chibi units (characters.ts `G.head`), a little padded for a finger.
const HEAD_RADIUS = 0.22

export interface PickTarget {
  personId: string
  /** Head centre, stage CSS px. */
  head: { x: number; y: number }
  /** Head + torso box, stage CSS px. */
  box: { left: number; top: number; right: number; bottom: number }
  /** World z of the feet: larger is nearer the camera. */
  depth: number
}

/** Who a click hit. */
export interface PickedPerson {
  festivalId: string
  personId: string
}

/** A drawn head, in client px. */
export interface SceneHead extends PickedPerson {
  x: number
  y: number
}

/** Picking in client px, exposed on `canvas.__fftSceneInfo` under automation only (contracts/ui.md). */
export interface PickHooks {
  pick(x: number, y: number): PickedPerson | null
  /** The heads a click would hit now (a head hidden behind a nearer character is left out). */
  heads(): SceneHead[]
}

const point = new THREE.Vector3()

/** False when the character or one of its ancestors is hidden by its scene. */
function shown(object: THREE.Object3D | null): boolean {
  for (let o = object; o; o = o.parent) if (!o.visible) return false
  return true
}

const projected = (bounds: Bounds, { x, y, z }: THREE.Vector3) => bounds.project(x, y, z)

/** The hit area of `character` as last posed; null while its scene hides it. */
export function characterTarget(character: Character, bounds: Bounds): PickTarget | null {
  if (!shown(character.root)) return null
  const head = projected(bounds, character.headWorld(point))
  // The body group's origin is the hips: the torso sits between it and the head.
  const hips = projected(bounds, character.body.getWorldPosition(point))
  const r = HEAD_RADIUS * bounds.characterScale * bounds.pxPerUnit
  return {
    personId: character.id,
    head,
    box: {
      left: Math.min(head.x, hips.x) - r,
      right: Math.max(head.x, hips.x) + r,
      top: Math.min(head.y, hips.y) - r,
      bottom: Math.max(head.y, hips.y) + r / 2,
    },
    depth: character.root.getWorldPosition(point).z,
  }
}

const inBox = ({ box }: PickTarget, x: number, y: number) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
const headDistance = ({ head }: PickTarget, x: number, y: number) => Math.hypot(head.x - x, head.y - y)

/**
 * The target hit at stage point (x, y): in its box, or within `radius` of its head when given (card).
 * Front-most first, then the nearest head.
 */
export function pick(targets: readonly PickTarget[], x: number, y: number, radius?: number): PickTarget | null {
  let best: PickTarget | null = null
  for (const t of targets) {
    if (radius === undefined ? !inBox(t, x, y) : headDistance(t, x, y) > radius) continue
    if (!best || t.depth > best.depth || (t.depth === best.depth && headDistance(t, x, y) < headDistance(best, x, y))) best = t
  }
  return best
}
