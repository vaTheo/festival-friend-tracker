// Shared toon materials and geometry table (port of the mock-up's `gradientMap`, `toon`, `mesh`,
// `stretch` and geometry table): one cached material per colour, so a scene owns no GPU resource.
import * as THREE from 'three'
import { MANGO, WHITE } from '@/domain/golden-hour'

/** Three toon steps (dark, mid, lit), nearest-filtered so the bands stay hard. */
const gradientMap = (() => {
  const texture = new THREE.DataTexture(new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1)
  texture.minFilter = THREE.NearestFilter
  texture.magFilter = THREE.NearestFilter
  texture.needsUpdate = true
  return texture
})()

// The mock-up's golden backlight vec3(1,.62,.22) is a raw linear value: mango read as linear.
const RIM = new THREE.Color().setStyle(MANGO, THREE.LinearSRGBColorSpace)
const RIM_GLSL = `vec3(${RIM.r.toFixed(3)}, ${RIM.g.toFixed(3)}, ${RIM.b.toFixed(3)})`
const RIM_STRENGTH = 0.33

function addRim(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `outgoingLight += ${RIM_GLSL} * pow(1.0 - clamp(abs(normal.z), 0.0, 1.0), 3.6) * ${RIM_STRENGTH.toFixed(2)};\n#include <opaque_fragment>`,
  )
}

const toonCache = new Map<string, THREE.MeshToonMaterial>()

/** One material per colour for every stage: toon steps plus the warm rim on each silhouette. */
export function toon(color: string): THREE.MeshToonMaterial {
  const cached = toonCache.get(color)
  if (cached) return cached
  const material = new THREE.MeshToonMaterial({ color, gradientMap })
  material.onBeforeCompile = addRim
  material.customProgramCacheKey = () => 'rim'
  toonCache.set(color, material)
  return material
}

let toonVC: THREE.MeshToonMaterial | null = null

/** The `toon` look with the colour per vertex (white × the baked linear colour): one draw for many parts. */
export function toonVertexColors(): THREE.MeshToonMaterial {
  if (toonVC) return toonVC
  toonVC = new THREE.MeshToonMaterial({ color: WHITE, gradientMap, vertexColors: true })
  toonVC.onBeforeCompile = addRim
  toonVC.customProgramCacheKey = () => 'rim-vc'
  return toonVC
}

/**
 * One geometry for `parts` (meshes under `root`, matrices baked relative to it), each part's
 * material colour (linear, as the shader reads it) in a `color` attribute. Parts keep their order,
 * so coplanar overlaps resolve as when they were drawn one after the other; `normals` false drops
 * them for unlit materials.
 */
export function bakeParts(parts: readonly THREE.Mesh[], root: THREE.Object3D, normals: boolean): THREE.BufferGeometry {
  let vertices = 0
  let indices = 0
  for (const part of parts) {
    const count = part.geometry.getAttribute('position').count
    vertices += count
    indices += part.geometry.index ? part.geometry.index.count : count
  }
  // Written straight into the merged arrays (layouts re-bake on every resize): no per-part clones.
  const position = new Float32Array(vertices * 3)
  const normal = normals ? new Float32Array(vertices * 3) : null
  const color = new Float32Array(vertices * 3)
  const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
  const relative = new THREE.Matrix4()
  const turn = new THREE.Matrix3()
  const v = new THREE.Vector3()
  let base = 0
  let at = 0
  for (const part of parts) {
    part.updateMatrix()
    relative.copy(part.matrix)
    for (let node = part.parent; node && node !== root; node = node.parent) {
      node.updateMatrix()
      relative.premultiply(node.matrix)
    }
    turn.getNormalMatrix(relative)
    const source = part.geometry
    const from = source.getAttribute('position')
    const normalFrom = source.getAttribute('normal')
    const { r, g, b } = (part.material as THREE.MeshBasicMaterial).color
    for (let i = 0; i < from.count; i++) {
      const k = (base + i) * 3
      v.fromBufferAttribute(from, i).applyMatrix4(relative)
      position[k] = v.x
      position[k + 1] = v.y
      position[k + 2] = v.z
      if (normal) {
        v.fromBufferAttribute(normalFrom, i).applyNormalMatrix(turn)
        normal[k] = v.x
        normal[k + 1] = v.y
        normal[k + 2] = v.z
      }
      color[k] = r
      color[k + 1] = g
      color[k + 2] = b
    }
    // A mirrored part would turn inside out once baked: three flips the winding per object, not per vertex.
    const flip = relative.determinant() < 0
    const count = source.index ? source.index.count : from.count
    for (let i = 0; i < count; i++) {
      const corner = flip && i % 3 ? (i % 3 === 1 ? i + 1 : i - 1) : i
      index[at + i] = base + (source.index ? source.index.getX(corner) : corner)
    }
    base += from.count
    at += count
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  if (normal) geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  return geometry
}

// Segment counts sized to what the stage shows (003 perf pass, G4): a face feature is 2–4 px wide
// at 1×, so its sphere needs few facets. Each is its own constant so one can be reverted alone.
export const EYE_SEGMENTS = [6, 4] as const
const HAND_SEGMENTS = [8, 5] as const
export const SMILE_SEGMENTS = [4, 8] as const
const BALL_SEGMENTS = [8, 6] as const
// Bushes and tree crowns keep the former head's 18 × 14: at 12 × 8 or 16 × 12 their toon band edges
// moved by a pixel (diff-gated), so they no longer share the lighter head.
const BLOB_SEGMENTS = [18, 14] as const
// Heads and hair keep their 18-segment outline: at 16 the card stage heads (~33 px wide) showed
// faint outline rings (integration review, beauty first).
const HEAD_SEGMENTS = [18, 14] as const
const HAIR_SEGMENTS = [18, 10] as const

export const G = {
  torso: new THREE.CapsuleGeometry(0.13, 0.12, 4, 10),
  head: new THREE.SphereGeometry(0.2, ...HEAD_SEGMENTS),
  hair: new THREE.SphereGeometry(0.212, ...HAIR_SEGMENTS, 0, Math.PI * 2, 0, Math.PI * 0.5),
  eye: new THREE.SphereGeometry(0.034, ...EYE_SEGMENTS),
  cheek: new THREE.SphereGeometry(0.036, ...EYE_SEGMENTS),
  smile: new THREE.TorusGeometry(0.05, 0.013, ...SMILE_SEGMENTS, Math.PI),
  limb: new THREE.CapsuleGeometry(0.048, 0.12, 3, 6),
  leg: new THREE.CapsuleGeometry(0.055, 0.1, 3, 6),
  hand: new THREE.SphereGeometry(0.052, ...HAND_SEGMENTS),
  ball: new THREE.SphereGeometry(0.055, ...BALL_SEGMENTS),
  blob: new THREE.SphereGeometry(0.2, ...BLOB_SEGMENTS),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  box: new THREE.BoxGeometry(1, 1, 1),
  circle: new THREE.CircleGeometry(1, 20),
  torus: new THREE.TorusGeometry(1, 0.16, 8, 24),
  cone: new THREE.ConeGeometry(1, 1, 12),
  dome: new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
}

/** `part` with every vertex in `color`, linear as the shader reads it (bakeParts does the same). */
export function tinted(color: string, part: THREE.BufferGeometry): THREE.BufferGeometry {
  const { r, g, b } = new THREE.Color(color)
  const colors = new Float32Array(part.getAttribute('position').count * 3)
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i)
  return part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const result = new THREE.Mesh(geometry, material)
  result.position.set(x, y, z)
  return result
}

const UP = new THREE.Vector3(0, 1, 0)
// Scratch for `stretch`, which runs per poi string and slackline every frame: no allocation there.
const span = new THREE.Vector3()

/** Places a unit cylinder mesh from `a` to `b` with radius `r` (ropes, poles, strings). */
export function stretch(target: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = span.subVectors(b, a)
  const length = d.length()
  target.position.copy(a).addScaledVector(d, 0.5)
  target.scale.set(r, length, r)
  target.quaternion.setFromUnitVectors(UP, d.normalize())
}
