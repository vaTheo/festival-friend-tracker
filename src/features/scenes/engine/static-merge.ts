// Static merge (006): a backdrop posed once folds its plain opaque toon and flat meshes into two draws.
import * as THREE from 'three'
import { WHITE } from '@/domain/golden-hour'
import { bakeParts, toonVertexColors } from './materials'

const flatVC = new THREE.MeshBasicMaterial({ color: WHITE, vertexColors: true })

function mergeable(node: THREE.Mesh): 'toon' | 'flat' | null {
  if (node instanceof THREE.InstancedMesh || Array.isArray(node.material) || !node.layers.isEnabled(0)) return null
  const m = node.material
  const plain = !m.transparent && m.opacity === 1 && m.side === THREE.FrontSide && !m.vertexColors && m.depthWrite && m.depthTest
  if (!plain) return null
  if (m instanceof THREE.MeshToonMaterial) return !m.map && m.customProgramCacheKey() === 'rim' ? 'toon' : null
  if (m instanceof THREE.MeshBasicMaterial) return !m.map && !m.alphaMap ? 'flat' : null
  return null
}

function collectMergeable(node: THREE.Object3D, parts: Record<'toon' | 'flat', THREE.Mesh[]>): void {
  if (!node.visible) return
  if (node instanceof THREE.Mesh) {
    const kind = mergeable(node)
    if (kind) parts[kind].push(node)
  }
  for (const child of node.children) collectMergeable(child, parts)
}

/**
 * Merges the plain opaque toon and flat meshes under `root` into one toon and one flat mesh (2 draws);
 * the parts stay as hidden proxies (layer 1). Returns the geometries made: the caller frees them.
 */
export function mergeStatic(root: THREE.Object3D): THREE.BufferGeometry[] {
  const parts: Record<'toon' | 'flat', THREE.Mesh[]> = { toon: [], flat: [] }
  collectMergeable(root, parts)
  const made: THREE.BufferGeometry[] = []
  for (const kind of ['toon', 'flat'] as const) {
    const list = parts[kind]
    if (list.length < 2) continue
    const geometry = bakeParts(list, root, kind === 'toon')
    const merged = new THREE.Mesh(geometry, kind === 'toon' ? toonVertexColors() : flatVC)
    merged.name = `merged-${kind}`
    merged.frustumCulled = false
    root.add(merged)
    for (const part of list) part.layers.set(1)
    made.push(geometry)
  }
  return made
}
