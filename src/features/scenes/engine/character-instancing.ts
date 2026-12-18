// Per-geometry instancing of the opaque character parts (the fallback without WEBGL_multi_draw): one InstancedMesh per
// (geometry, material class), white materials times a per-instance colour.
import * as THREE from 'three'
import { characterMeshes, colorOf, type Drawer, instanceMaterial, type Kind, plainToon, shown, SOURCE_LAYER } from './draw-helpers'
import { HIDDEN } from './kit'

/** The per-geometry instancing (the fallback without multi-draw): no camera needed. */
interface CharacterInstances extends Drawer {
  sync(): void
}

/** Plain opaque state only, so the instanced draw writes exactly what the mesh's own draw would. */
function kindOf(material: THREE.Material | THREE.Material[]): Kind | null {
  if (Array.isArray(material)) return null
  const plain = !material.transparent && material.opacity === 1 && material.side === THREE.FrontSide && material.depthTest && material.depthWrite && material.alphaTest === 0
  if (!plain) return null
  const vc = material.vertexColors
  if (material instanceof THREE.MeshToonMaterial) return plainToon(material, [vc ? 'rim-vc' : 'rim']) ? (vc ? 'rim-vc' : 'rim') : null
  if (material instanceof THREE.MeshBasicMaterial) return !material.map && !material.alphaMap ? (vc ? 'ink-vc' : 'ink') : null
  return null
}

interface InstanceBatch {
  kind: Kind
  mesh: THREE.InstancedMesh
  sources: THREE.Mesh[]
  /** Material each instance colour was read from: a swapped material (retint) is re-read. */
  seen: THREE.Material[]
}

/** One InstancedMesh per (geometry, material class) of the opaque character parts. */
export function createCharacterInstances(root: THREE.Object3D): CharacterInstances {
  const byGeometry = new Map<THREE.BufferGeometry, Map<Kind, THREE.Mesh[]>>()
  for (const node of characterMeshes(root, (m) => kindOf(m.material) !== null)) {
    const kind = kindOf(node.material)!
    const kinds = byGeometry.get(node.geometry) ?? new Map<Kind, THREE.Mesh[]>()
    byGeometry.set(node.geometry, kinds)
    const list = kinds.get(kind) ?? []
    kinds.set(kind, list)
    list.push(node)
  }
  const group = new THREE.Group()
  group.name = 'character-instances'
  const batches: InstanceBatch[] = []
  for (const [geometry, kinds] of byGeometry) {
    for (const [kind, sources] of kinds) {
      const mesh = new THREE.InstancedMesh(geometry, instanceMaterial(kind), sources.length)
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      // The instances span the whole stage; the stage's own scissor does the culling.
      mesh.frustumCulled = false
      mesh.matrixAutoUpdate = false
      sources.forEach((source, i) => {
        source.layers.set(SOURCE_LAYER)
        mesh.setColorAt(i, colorOf(source.material as THREE.Material))
      })
      group.add(mesh)
      batches.push({ kind, mesh, sources, seen: sources.map((source) => source.material as THREE.Material) })
    }
  }
  group.updateMatrixWorld(true)
  group.matrixAutoUpdate = false
  return {
    group,
    sync() {
      for (const batch of batches) syncInstanceBatch(batch, root)
    },
    dispose() {
      // Frees the instance buffers; geometries and materials are shared by every stage.
      for (const { mesh } of batches) mesh.dispose()
    },
  }
}

function syncInstanceBatch(batch: InstanceBatch, root: THREE.Object3D) {
  const { mesh, sources, seen } = batch
  const matrices = mesh.instanceMatrix.array
  let recolored = false
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i]
    const material = source.material as THREE.Material
    if (material !== seen[i]) {
      seen[i] = material
      if (kindOf(material) === batch.kind) {
        mesh.setColorAt(i, colorOf(material))
        recolored = true
      } else source.layers.set(0) // A material this class cannot draw: back to its own draw.
    }
    const drawn = source.layers.isEnabled(SOURCE_LAYER) && shown(source, root)
    ;(drawn ? source.matrixWorld : HIDDEN).toArray(matrices, i * 16)
  }
  mesh.instanceMatrix.needsUpdate = true
  if (recolored && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
}
