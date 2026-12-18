// Comic marks (006, spike shared/kit.ts): `z`, `!`, `?` and a heart as flat shapes facing the camera,
// 1 unit tall, base centre at the origin, drawn last and over everything so a head never hides one.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

function shapeGeometry(shapes: THREE.Shape[]): THREE.BufferGeometry {
  const parts = shapes.map((s) => {
    const g = new THREE.ShapeGeometry(s, 6)
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
    return g
  })
  if (parts.length === 1) return parts[0]
  const g = mergeGeometries(parts)
  if (!g) throw new Error('mark parts do not merge')
  return g
}

/** Closed axis-aligned rectangle from (x0, y0) to (x1, y1). */
export function rect(x0: number, y0: number, x1: number, y1: number): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(x0, y0)
  s.lineTo(x1, y0)
  s.lineTo(x1, y1)
  s.lineTo(x0, y1)
  s.closePath()
  return s
}

function dot(x: number, y: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  s.absarc(x, y, r, 0, Math.PI * 2, false)
  return s
}

/** Thick arc band (centre, radii, from a0 to a1 counter-clockwise). */
function band(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): THREE.Shape {
  const s = new THREE.Shape()
  s.absarc(cx, cy, r1, a0, a1, false)
  s.absarc(cx, cy, r0, a1, a0, true)
  s.closePath()
  return s
}

function zShape(): THREE.Shape {
  const s = new THREE.Shape()
  const points: [number, number][] = [[0.34, 1], [0.34, 0.84], [-0.08, 0.17], [0.34, 0.17], [0.34, 0], [-0.34, 0], [-0.34, 0.16], [0.08, 0.83], [-0.32, 0.83]]
  s.moveTo(-0.32, 1)
  for (const [x, y] of points) s.lineTo(x, y)
  s.closePath()
  return s
}

function heartShape(): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(-0.15, 0.2, -0.55, 0.45, -0.5, 0.75)
  s.bezierCurveTo(-0.45, 1.05, -0.08, 1.05, 0, 0.8)
  s.bezierCurveTo(0.08, 1.05, 0.45, 1.05, 0.5, 0.75)
  s.bezierCurveTo(0.55, 0.45, 0.15, 0.2, 0, 0)
  return s
}

export const MARKS = {
  z: shapeGeometry([zShape()]),
  '!': shapeGeometry([rect(-0.1, 0.3, 0.1, 1), dot(0, 0.1, 0.11)]),
  '?': shapeGeometry([band(0, 0.7, 0.14, 0.3, -Math.PI / 2, Math.PI), rect(-0.08, 0.28, 0.08, 0.44), dot(0, 0.1, 0.1)]),
  heart: shapeGeometry([heartShape()]),
} as const

export type MarkKind = keyof typeof MARKS

const markMaterials = new Map<string, THREE.MeshBasicMaterial>()

/** Unlit colour drawn over everything (no depth test, last), cached per colour. */
export function markMaterial(colour: string): THREE.MeshBasicMaterial {
  const cached = markMaterials.get(colour)
  if (cached) return cached
  const material = new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthTest: false, depthWrite: false })
  markMaterials.set(colour, material)
  return material
}

/**
 * A comic mark under the scene root in world units: scale it (0.28 ≈ 9 px at row 150) and keep its
 * top under `bounds.ceiling(z)`.
 */
export function mark(kind: MarkKind, colour: string): THREE.Mesh {
  const m = new THREE.Mesh(MARKS[kind], markMaterial(colour))
  m.name = `mark-${kind}`
  m.renderOrder = 10
  return m
}
