// Fewer draw calls for a stage's cast (006 research R7, FR-039; opt/combined `batchall` + `fxinst`,
// ADR-0007). With WEBGL_multi_draw: every plain opaque part under the cast root is one BatchedMesh
// instance (1 call), and the transparent character parts are one InstancedMesh per (geometry,
// material) sorted back to front. Without it three would draw a batch one instance at a time, so the
// 003 instancing draws the opaque character parts instead (one call per geometry and class).
// Source meshes stay in the graph (animation, picking, tests) on layer 1, which the camera skips;
// `sync` copies their world matrices after the stage's pose.
import * as THREE from 'three'
import { WHITE } from '@/domain/golden-hour'
import { toon } from './characters'

const SOURCE_LAYER = 1
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)

export interface Drawer {
  /** Never inside the stage root: drawn next to it, the tests never see it. */
  readonly group: THREE.Group
  /** After the stage's pose and updateMatrixWorld: matrices, visibility and changed materials. */
  sync(camera: THREE.Camera): void
  dispose(): void
}

/** The 003 instancing (fallback and the 003 scenes): no camera needed. */
interface CharacterInstances extends Drawer {
  sync(): void
}

/** Where batching pays: three draws a BatchedMesh in one call only with this extension. */
export function hasMultiDraw(renderer: { extensions: { has(name: string): boolean } }): boolean {
  return renderer.extensions.has('WEBGL_multi_draw')
}

/** Drawn now: visible itself and through every ancestor up to the stage root (detached: hidden). */
function shown(mesh: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = mesh; node; node = node.parent) {
    if (!node.visible) return false
    if (node === root) return true
  }
  return false
}

function isBatched(object: THREE.Object3D): boolean {
  return (object as THREE.BatchedMesh).isBatchedMesh === true
}

function isInstanced(object: THREE.Object3D): object is THREE.InstancedMesh {
  return (object as THREE.InstancedMesh).isInstancedMesh === true
}

/** Plain meshes under an ancestor named `character` (the chibis), still on layer 0. */
function characterMeshes(root: THREE.Object3D, keep: (mesh: THREE.Mesh) => boolean): THREE.Mesh[] {
  const found: THREE.Mesh[] = []
  collectCharacterMeshes(root, false, keep, found)
  return found
}

function collectCharacterMeshes(node: THREE.Object3D, inside: boolean, keep: (mesh: THREE.Mesh) => boolean, found: THREE.Mesh[]) {
  const m = node as THREE.Mesh
  // A mesh already off layer 0 is drawn by something else (a merged mesh): never twice.
  if (inside && m.isMesh && !isInstanced(m) && !isBatched(m) && node.layers.isEnabled(0) && keep(m)) found.push(m)
  for (const child of node.children) collectCharacterMeshes(child, inside || node.name === 'character', keep, found)
}

function colorOf(material: THREE.Material): THREE.Color {
  return (material as THREE.MeshBasicMaterial).color
}

/** The rim toon look of `toon()`, no texture: a white copy times a per-instance colour draws the same. */
function plainToon(material: THREE.Material, keys: readonly string[]): boolean {
  if (!(material instanceof THREE.MeshToonMaterial)) return false
  return keys.includes(material.customProgramCacheKey()) && material.gradientMap === toon(WHITE).gradientMap && !material.map && !material.emissiveMap && material.emissive.getHex() === 0
}

// ---------- shader patches (guarded: a renamed three chunk throws, never draws a wrong picture) ----------

/** three's instanced and batched normals assume no shear, but a head turning in a squashed body is sheared. */
export const INSTANCE_NORMAL = `mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;`
export const BATCH_NORMAL = `mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;`
// An unlit (ink) instance carries a NEGATIVE alpha in its batch colour: the toon program then outputs
// the plain colour, as MeshBasicMaterial does (no lights, no rim). Alpha is otherwise 1.
const UNLIT_VARYING = 'varying float vUnlit;\n'

interface Shaders {
  vertexShader: string
  fragmentShader: string
}

function replaceOnce(source: string, from: string, to: string): string {
  if (!source.includes(from)) throw new Error(`three changed "${from.split('\n')[0]}": update batching.ts`)
  return source.replace(from, to)
}

function exactNormal(matrix: string, three: string): string {
  return replaceOnce(THREE.ShaderChunk.defaultnormal_vertex, three, `transformedNormal = transpose( inverse( mat3( ${matrix} ) ) ) * transformedNormal;`)
}

export function patchInstanceShader<T extends Shaders>(shader: T): T {
  shader.vertexShader = replaceOnce(shader.vertexShader, '#include <defaultnormal_vertex>', exactNormal('instanceMatrix', INSTANCE_NORMAL))
  return shader
}

export function patchBatchShader<T extends Shaders>(shader: T): T {
  const vertex = replaceOnce(shader.vertexShader, '#include <defaultnormal_vertex>', exactNormal('batchingMatrix', BATCH_NORMAL))
  shader.vertexShader =
    UNLIT_VARYING + replaceOnce(vertex, '#include <color_vertex>', '#include <color_vertex>\n  vUnlit = vColor.a < 0.0 ? 1.0 : 0.0;\n  vColor.a = abs( vColor.a );')
  // Basic output = diffuse colour: skip the toon lighting and the rim.
  shader.fragmentShader =
    UNLIT_VARYING + replaceOnce(shader.fragmentShader, '#include <opaque_fragment>', 'if ( vUnlit > 0.5 ) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>')
  return shader
}

/** A white copy of the rim toon look, patched after the rim (shared by every stage). */
function whiteToon(key: string, vertexColors: boolean, patch: (shader: THREE.WebGLProgramParametersWithUniforms) => void): THREE.MeshToonMaterial {
  const base = toon(WHITE)
  const material = base.clone()
  material.vertexColors = vertexColors
  material.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer)
    patch(shader)
  }
  material.customProgramCacheKey = () => key
  return material
}

// ---------- fallback: the 003 instancing of the opaque character parts ----------

// `-vc`: vertex-coloured outfit items (007 R19), so each item geometry is one draw, not one per wearer.
type Kind = 'rim' | 'ink' | 'rim-vc' | 'ink-vc'

// White materials: per-instance colour times white is the source colour.
const instanceMaterials = new Map<Kind, THREE.Material>()

function instanceMaterial(kind: Kind): THREE.Material {
  let material = instanceMaterials.get(kind)
  if (!material) {
    if (kind === 'ink' || kind === 'ink-vc') material = new THREE.MeshBasicMaterial({ vertexColors: kind === 'ink-vc' })
    else material = whiteToon(kind === 'rim' ? 'rim-instanced' : 'rim-vc-instanced', kind === 'rim-vc', patchInstanceShader)
    instanceMaterials.set(kind, material)
  }
  return material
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

let stageMaterial: THREE.MeshToonMaterial | null = null

function batchMaterial(): THREE.MeshToonMaterial {
  return (stageMaterial ??= whiteToon('rim-batched-all', true, patchBatchShader))
}

/** position + normal (front placeholder) + colour (white placeholder), indexed: the one batch layout. */
const prepared = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>()

function prepare(source: THREE.BufferGeometry): THREE.BufferGeometry | null {
  if (prepared.has(source)) return prepared.get(source)!
  const position = source.getAttribute('position')
  const colour = source.getAttribute('color')
  let g: THREE.BufferGeometry | null = null
  if (position && position.itemSize === 3 && (!colour || colour.itemSize === 3)) {
    g = new THREE.BufferGeometry()
    g.setAttribute('position', position)
    // An unlit part has no normals: a placeholder, never lit anyway.
    g.setAttribute('normal', source.getAttribute('normal') ?? filled(position.count, 0, 0, 1))
    g.setAttribute('color', colour ?? filled(position.count, 1, 1, 1))
    g.setIndex(source.index ?? Array.from({ length: position.count }, (_, i) => i))
  }
  prepared.set(source, g)
  return g
}

function filled(count: number, x: number, y: number, z: number): THREE.BufferAttribute {
  const values = new Float32Array(count * 3)
  for (let i = 0; i < values.length; i += 3) values.set([x, y, z], i)
  return new THREE.BufferAttribute(values, 3)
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

// ---------- the choice ----------

/**
 * What draws the cast root: the stage batch and the transparent instances with multi-draw, the 003
 * instancing without it (each part then drawn the same, only the number of calls differs).
 */
export function createCastDraw(root: THREE.Object3D, multiDraw: boolean): Drawer {
  const drawers: Drawer[] = multiDraw ? [createStageBatch(root), createFxInstances(root)] : [createCharacterInstances(root)]
  const group = new THREE.Group()
  group.name = 'cast-draw'
  group.matrixAutoUpdate = false
  group.add(...drawers.map((d) => d.group))
  group.updateMatrixWorld(true)
  return {
    group,
    sync(camera) {
      for (const drawer of drawers) drawer.sync(camera)
    },
    dispose() {
      for (const drawer of drawers) drawer.dispose()
    },
  }
}
