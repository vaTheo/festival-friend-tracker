// Shared by the cast drawers (006 research R7, ADR-0007): the source-layer convention, mesh lookups,
// the guarded shader patches, and the module state that must stay single: the white instance and
// batch materials, the prepared batch geometries, and the scratch objects the per-frame syncs reuse.
import * as THREE from 'three'
import { WHITE } from '@/domain/golden-hour'
import { toon } from './materials'

export const SOURCE_LAYER = 1

export interface Drawer {
  /** Never inside the stage root: drawn next to it, the tests never see it. */
  readonly group: THREE.Group
  /** After the stage's pose and updateMatrixWorld: matrices, visibility and changed materials. */
  sync(camera: THREE.Camera): void
  dispose(): void
}

/** Drawn now: visible itself and through every ancestor up to the stage root (detached: hidden). */
export function shown(mesh: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = mesh; node; node = node.parent) {
    if (!node.visible) return false
    if (node === root) return true
  }
  return false
}

export function isBatched(object: THREE.Object3D): boolean {
  return (object as THREE.BatchedMesh).isBatchedMesh === true
}

export function isInstanced(object: THREE.Object3D): object is THREE.InstancedMesh {
  return (object as THREE.InstancedMesh).isInstancedMesh === true
}

/** Plain meshes under an ancestor named `character` (the chibis), still on layer 0. */
export function characterMeshes(root: THREE.Object3D, keep: (mesh: THREE.Mesh) => boolean): THREE.Mesh[] {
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

export function colorOf(material: THREE.Material): THREE.Color {
  return (material as THREE.MeshBasicMaterial).color
}

/** The rim toon look of `toon()`, no texture: a white copy times a per-instance colour draws the same. */
export function plainToon(material: THREE.Material, keys: readonly string[]): boolean {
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
  if (!source.includes(from)) throw new Error(`three changed "${from.split('\n')[0]}": update draw-helpers.ts`)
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
export function whiteToon(key: string, vertexColors: boolean, patch: (shader: THREE.WebGLProgramParametersWithUniforms) => void): THREE.MeshToonMaterial {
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

// `-vc`: vertex-coloured outfit items (007 R19), so each item geometry is one draw, not one per wearer.
export type Kind = 'rim' | 'ink' | 'rim-vc' | 'ink-vc'

// White materials: per-instance colour times white is the source colour.
const instanceMaterials = new Map<Kind, THREE.Material>()

export function instanceMaterial(kind: Kind): THREE.Material {
  let material = instanceMaterials.get(kind)
  if (!material) {
    if (kind === 'ink' || kind === 'ink-vc') material = new THREE.MeshBasicMaterial({ vertexColors: kind === 'ink-vc' })
    else material = whiteToon(kind === 'rim' ? 'rim-instanced' : 'rim-vc-instanced', kind === 'rim-vc', patchInstanceShader)
    instanceMaterials.set(kind, material)
  }
  return material
}

let stageMaterial: THREE.MeshToonMaterial | null = null

export function batchMaterial(): THREE.MeshToonMaterial {
  return (stageMaterial ??= whiteToon('rim-batched-all', true, patchBatchShader))
}

/** position + normal (front placeholder) + colour (white placeholder), indexed: the one batch layout. */
const prepared = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>()

export function prepare(source: THREE.BufferGeometry): THREE.BufferGeometry | null {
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

// Scratch objects of the per-frame syncs in stage-batch.ts: one each, each used by one sync only.
export const projScreen = new THREE.Matrix4()
export const at = new THREE.Vector3()
export const order: { z: number; i: number }[] = []
export const tint = new THREE.Vector4()
export const instanceTint = new THREE.Color()
export const composed = new THREE.Matrix4()
