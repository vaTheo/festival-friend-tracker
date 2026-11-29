// Opaque chibi parts drawn as instances (003 perf pass G1): one draw per (geometry, material class)
// instead of one per mesh, ~12 of a chibi's 15 meshes. The source meshes stay in the stage graph
// (animation, tests, colours) on layer 1, which the camera skips; `sync` copies their world matrices.
import * as THREE from 'three'
import { WHITE } from '@/domain/golden-hour'
import { toon } from './characters'

type Kind = 'rim' | 'ink'

// White materials: per-instance colour times white is the source colour.
const inkWhite = new THREE.MeshBasicMaterial()
// three's instanced normal assumes no shear, but a head turning inside a squashed body is sheared:
// the toon bands would shift. The exact inverse transpose matches each mesh's own normalMatrix.
const INSTANCE_NORMAL = `mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;`
let rimWhite: THREE.MeshToonMaterial | null = null

/** The rim toon look in white, drawing instances with exact normals. */
function rimMaterial(): THREE.MeshToonMaterial {
  if (rimWhite) return rimWhite
  const base = toon(WHITE)
  const material = base.clone()
  material.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer)
    const chunk = THREE.ShaderChunk.defaultnormal_vertex
    if (!chunk.includes(INSTANCE_NORMAL)) throw new Error('three changed its instanced normal: update instancing.ts')
    shader.vertexShader = shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      chunk.replace(INSTANCE_NORMAL, 'transformedNormal = transpose( inverse( mat3( instanceMatrix ) ) ) * transformedNormal;'),
    )
  }
  material.customProgramCacheKey = () => 'rim-instanced'
  rimWhite = material
  return material
}
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)
const SOURCE_LAYER = 1

export interface CharacterInstances {
  /** Never inside the stage root: the renderer draws it next to the root, the tests never see it. */
  group: THREE.Group
  /** After the stage's update and updateMatrixWorld: matrices, visibility and changed materials. */
  sync(): void
  dispose(): void
}

interface Batch {
  kind: Kind
  mesh: THREE.InstancedMesh
  sources: THREE.Mesh[]
  /** Material each instance colour was read from: a swapped material (retint) is re-read. */
  seen: THREE.Material[]
}

/**
 * Same shading with a white material and a per-instance colour: plain opaque state only, so the
 * instanced draw writes exactly what the mesh's own draw would (transparent parts keep their sort).
 */
function kindOf(material: THREE.Material | THREE.Material[]): Kind | null {
  if (Array.isArray(material)) return null
  const plain = !material.transparent && material.opacity === 1 && material.side === THREE.FrontSide && material.depthTest && material.depthWrite && !material.vertexColors && material.alphaTest === 0
  if (!plain) return null
  if (material instanceof THREE.MeshToonMaterial) {
    const rim = material.customProgramCacheKey() === 'rim' && material.gradientMap === toon(WHITE).gradientMap
    return rim && !material.map && !material.emissiveMap && material.emissive.getHex() === 0 ? 'rim' : null
  }
  if (material instanceof THREE.MeshBasicMaterial) return !material.map && !material.alphaMap ? 'ink' : null
  return null
}

/** Drawn now: visible itself and through every ancestor up to the stage root (detached: hidden). */
function shown(mesh: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = mesh; node; node = node.parent) {
    if (!node.visible) return false
    if (node === root) return true
  }
  return false
}

function colorOf(material: THREE.Material): THREE.Color {
  return material instanceof THREE.MeshToonMaterial || material instanceof THREE.MeshBasicMaterial ? material.color : inkWhite.color
}

export function createCharacterInstances(root: THREE.Object3D): CharacterInstances {
  const byGeometry = new Map<THREE.BufferGeometry, Map<Kind, THREE.Mesh[]>>()
  // Meshes with an ancestor named `character`: chibis, the circus drummer, the gag guests.
  const collect = (node: THREE.Object3D, inside: boolean) => {
    // A mesh already off layer 0 is drawn by something else (a merged mesh): never twice.
    if (inside && node instanceof THREE.Mesh && !(node instanceof THREE.InstancedMesh) && node.layers.isEnabled(0)) {
      const kind = kindOf(node.material)
      if (kind) {
        const kinds = byGeometry.get(node.geometry) ?? new Map<Kind, THREE.Mesh[]>()
        byGeometry.set(node.geometry, kinds)
        const list = kinds.get(kind) ?? []
        kinds.set(kind, list)
        list.push(node)
      }
    }
    for (const child of node.children) collect(child, inside || node.name === 'character')
  }
  collect(root, false)

  const group = new THREE.Group()
  group.name = 'character-instances'
  const batches: Batch[] = []
  for (const [geometry, kinds] of byGeometry) {
    for (const [kind, sources] of kinds) {
      const mesh = new THREE.InstancedMesh(geometry, kind === 'rim' ? rimMaterial() : inkWhite, sources.length)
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
      for (const batch of batches) {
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
            } else {
              // A material this class cannot draw: the mesh goes back to its own draw.
              source.layers.set(0)
            }
          }
          const drawn = source.layers.isEnabled(SOURCE_LAYER) && shown(source, root)
          ;(drawn ? source.matrixWorld : HIDDEN).toArray(matrices, i * 16)
        }
        mesh.instanceMatrix.needsUpdate = true
        if (recolored && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    },
    dispose() {
      // Frees the instance buffers; geometries and materials are shared by every stage.
      for (const { mesh } of batches) mesh.dispose()
    },
  }
}
