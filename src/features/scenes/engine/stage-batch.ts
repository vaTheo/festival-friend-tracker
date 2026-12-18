// The multi-draw path (opt/combined `batchall` + `fxinst`): every plain opaque part of the cast root in
// one BatchedMesh, and the transparent character parts as InstancedMeshes written back to front.
import * as THREE from 'three'
import {
  batchMaterial,
  characterMeshes,
  colorOf,
  type Drawer,
  isBatched,
  isInstanced,
  plainToon,
  prepare,
  shown,
  SOURCE_LAYER,
} from './draw-helpers'
import { HIDDEN } from './kit'

// ---------- fxinst: transparent character parts ----------

function isFx(material: THREE.Material | THREE.Material[]): boolean {
  return !Array.isArray(material) && material.transparent && material.side === THREE.FrontSide && !material.vertexColors
}

interface FxBatch {
  mesh: THREE.InstancedMesh
  material: THREE.Material
  sources: THREE.Mesh[]
}

const projScreen = new THREE.Matrix4()
const at = new THREE.Vector3()
const order: { z: number; i: number }[] = []

/**
 * One instanced draw per (geometry, material) of the transparent character parts (shadow, blush).
 * Instances are written back to front (three's transparent order: farther NDC z first, then creation
 * order), so overlaps blend as when every part drew alone.
 */
export function createFxInstances(root: THREE.Object3D): Drawer {
  const byKey = new Map<string, THREE.Mesh[]>()
  for (const source of characterMeshes(root, (m) => isFx(m.material))) {
    const key = `${source.geometry.uuid}|${(source.material as THREE.Material).uuid}`
    byKey.set(key, [...(byKey.get(key) ?? []), source])
  }
  const group = new THREE.Group()
  group.name = 'character-fx-instances'
  group.matrixAutoUpdate = false
  const batches: FxBatch[] = []
  for (const sources of byKey.values()) {
    const material = sources[0].material as THREE.Material
    const mesh = new THREE.InstancedMesh(sources[0].geometry, material, sources.length)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    for (const source of sources) source.layers.set(SOURCE_LAYER)
    group.add(mesh)
    batches.push({ mesh, material, sources })
  }
  return {
    group,
    sync(camera) {
      projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      for (const batch of batches) syncFxBatch(batch, root)
    },
    dispose() {
      for (const { mesh } of batches) mesh.dispose()
    },
  }
}

function syncFxBatch({ mesh, sources, material }: FxBatch, root: THREE.Object3D) {
  order.length = 0
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i]
    // A swapped material: the part goes back to its own draw.
    if (source.material !== material) source.layers.set(0)
    if (!source.layers.isEnabled(SOURCE_LAYER) || !shown(source, root)) continue
    order.push({ z: at.setFromMatrixPosition(source.matrixWorld).applyMatrix4(projScreen).z, i })
  }
  order.sort((a, b) => (a.z !== b.z ? b.z - a.z : sources[a.i].id - sources[b.i].id))
  const matrices = mesh.instanceMatrix.array
  for (let k = 0; k < sources.length; k++) (k < order.length ? sources[order[k].i].matrixWorld : HIDDEN).toArray(matrices, k * 16)
  mesh.count = order.length
  mesh.instanceMatrix.needsUpdate = true
}

// ---------- batchall: every plain opaque thing of the cast root in ONE BatchedMesh ----------
// Characters, held and thrown props, the scenario's merged (vertex-colour) and rim-toon / unlit
// InstancedMeshes (one batch instance per instance): one toon program with vertex colours (white
// where a part has none) and the per-instance unlit mark.

/** Lit (rim toon) or unlit (basic); null: the part keeps its own draw. */
function litOf(material: THREE.Material | THREE.Material[]): boolean | null {
  if (Array.isArray(material)) return null
  const plain = !material.transparent && material.opacity === 1 && material.blending === THREE.NormalBlending && material.side === THREE.FrontSide && material.depthTest && material.depthWrite && material.alphaTest === 0
  if (!plain) return null
  if (material instanceof THREE.MeshToonMaterial) return plainToon(material, ['rim', 'rim-vc']) ? true : null
  if (material instanceof THREE.MeshBasicMaterial) return !material.map && !material.alphaMap && !material.envMap ? false : null
  return null
}

interface Slot {
  source: THREE.Mesh
  /** Instance index in an InstancedMesh source, -1 for a plain mesh. */
  instance: number
  id: number
  lit: boolean
  material: THREE.Material
  colourVersion: number
  visible: boolean
}

function batchSources(node: THREE.Object3D, found: THREE.Mesh[]) {
  const m = node as THREE.Mesh
  if (m.isMesh && !isBatched(m) && node.layers.isEnabled(0) && litOf(m.material) !== null && prepare(m.geometry)) found.push(m)
  for (const child of node.children) batchSources(child, found)
}

function instancesOf(source: THREE.Mesh): number {
  return isInstanced(source) ? source.instanceMatrix.count : 1
}

const tint = new THREE.Vector4()
const instanceTint = new THREE.Color()
const composed = new THREE.Matrix4()

function recolour(batch: THREE.BatchedMesh, slot: Slot) {
  instanceTint.copy(colorOf(slot.material))
  const source = slot.source
  if (slot.instance >= 0 && isInstanced(source) && source.instanceColor) {
    const a = source.instanceColor.array
    const k = slot.instance * 3
    instanceTint.r *= a[k]
    instanceTint.g *= a[k + 1]
    instanceTint.b *= a[k + 2]
  }
  batch.setColorAt(slot.id, tint.set(instanceTint.r, instanceTint.g, instanceTint.b, slot.lit ? 1 : -1))
}

/** A zero-scale swarm instance (a cleared slot) is not drawn at all. */
function cleared(e: ArrayLike<number>, k: number): boolean {
  return e[k] === 0 && e[k + 1] === 0 && e[k + 2] === 0 && e[k + 4] === 0 && e[k + 5] === 0 && e[k + 6] === 0
}

function syncSlot(batch: THREE.BatchedMesh, slot: Slot, root: THREE.Object3D) {
  const { source } = slot
  if (source.material !== slot.material) {
    slot.material = source.material as THREE.Material
    if (litOf(slot.material) === slot.lit) slot.colourVersion = -1
    else source.layers.set(0) // A material the batch cannot draw: back to its own draw.
  }
  const version = slot.instance >= 0 && isInstanced(source) && source.instanceColor ? source.instanceColor.version : 0
  if (version !== slot.colourVersion) {
    slot.colourVersion = version
    recolour(batch, slot)
  }
  let drawn = source.layers.isEnabled(SOURCE_LAYER) && shown(source, root)
  if (drawn && slot.instance >= 0 && isInstanced(source)) {
    const e = source.instanceMatrix.array
    const k = slot.instance * 16
    if (slot.instance >= source.count || cleared(e, k)) drawn = false
    else composed.fromArray(e, k).premultiply(source.matrixWorld)
  }
  if (drawn !== slot.visible) {
    batch.setVisibleAt(slot.id, drawn)
    slot.visible = drawn
  }
  if (drawn) batch.setMatrixAt(slot.id, slot.instance >= 0 ? composed : source.matrixWorld)
}

/**
 * Every plain opaque part under `root` in one BatchedMesh, in graph order; no sorting and no
 * per-object culling (opaque parts are depth-tested, their order does not change the picture).
 */
export function createStageBatch(root: THREE.Object3D): Drawer {
  const sources: THREE.Mesh[] = []
  batchSources(root, sources)
  const group = new THREE.Group()
  group.name = 'cast-batch'
  group.matrixAutoUpdate = false
  if (sources.length === 0) return { group, sync() {}, dispose() {} }
  const geometries = new Map<THREE.BufferGeometry, number>()
  let vertices = 0
  let indices = 0
  let instances = 0
  for (const s of sources) {
    instances += instancesOf(s)
    if (geometries.has(s.geometry)) continue
    geometries.set(s.geometry, -1)
    const g = prepare(s.geometry)!
    vertices += g.getAttribute('position').count
    indices += g.index!.count
  }
  const batch = new THREE.BatchedMesh(instances, vertices, indices, batchMaterial())
  batch.sortObjects = false
  batch.perObjectFrustumCulled = false
  batch.frustumCulled = false
  batch.matrixAutoUpdate = false
  for (const source of geometries.keys()) geometries.set(source, batch.addGeometry(prepare(source)!))
  const slots: Slot[] = []
  for (const s of sources) {
    const lit = litOf(s.material)!
    const many = isInstanced(s)
    for (let i = 0; i < instancesOf(s); i++) {
      const id = batch.addInstance(geometries.get(s.geometry)!)
      slots.push({ source: s, instance: many ? i : -1, id, lit, material: s.material as THREE.Material, colourVersion: -1, visible: true })
    }
    s.layers.set(SOURCE_LAYER)
  }
  group.add(batch)
  return {
    group,
    sync() {
      for (const slot of slots) syncSlot(batch, slot, root)
    },
    dispose() {
      // Sources outside the characters are not restored by the stage: give them back their own draw.
      for (const slot of slots) slot.source.layers.set(0)
      batch.dispose()
    },
  }
}
