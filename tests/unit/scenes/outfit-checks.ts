// Shared checks of the scene sweeps (007 research R15, R28): the bar band is checked against what is
// drawn for a character (hair, hats, raised hands, outfit items), not a fixed head radius that would
// hide the very items SC-005 is about.
import * as THREE from 'three'
import type { Bounds, Character } from '@/features/scenes/engine/scenario'

const piece = new THREE.Box3()
const head = new THREE.Vector3()
const vertex = new THREE.Vector3()

/** Exact top of a mesh: its vertices in the world (only for a mesh whose box already crosses a limit). */
function vertexTop(mesh: THREE.Mesh): number {
  const position = mesh.geometry.getAttribute('position')
  let top = -Infinity
  for (let i = 0; i < position.count; i++) top = Math.max(top, vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).y)
  return top
}

/**
 * World y of the top of the visible meshes of `c`. A mesh's box is enough while it stays under
 * `limit`; above it the vertices decide (a tilted dome's box rises higher than the dome).
 */
export function drawnTop(c: Character, limit = -Infinity): number {
  let top = -Infinity
  c.root.traverseVisible((node) => {
    if (!(node instanceof THREE.Mesh)) return
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox()
    const boxTop = piece.copy(node.geometry.boundingBox!).applyMatrix4(node.matrixWorld).max.y
    top = Math.max(top, boxTop > limit ? vertexTop(node) : boxTop)
  })
  return top
}

/** Pixels of the band's edge the pixel suite leaves to antialiasing (f6-pixels, 007 R30): the same slack here. */
const EDGE_PX = 2

/** A problem when anything drawn for `c` rises into the bars band at its head's depth, past the edge pixels. */
export function overBars(c: Character, b: Bounds, tag: string): string[] {
  c.headWorld(head)
  const ceiling = b.ceiling(head.z)
  const pxPerY = b.project(0, 0, head.z).y - b.project(0, 1, head.z).y
  const limit = ceiling + Math.max(0.02, EDGE_PX / pxPerY)
  const top = drawnTop(c, limit)
  return top > limit ? [`${tag} top ${top.toFixed(2)} over ${ceiling.toFixed(2)}`] : []
}
