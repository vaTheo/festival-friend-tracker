// Procedural chibi characters (003 R19 port of the mock-up's `gradientMap`, `toon`, `mesh`, `stretch`,
// `chibi` and geometry table): shared geometries, one cached toon material per colour, so a scene
// owns no GPU resource of its own and disposing a stage frees nothing shared.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  CORAL,
  DUSK,
  INK,
  MAGENTA,
  MANGO,
  MUTED,
  SAND,
  SCENE_HAIR,
  SCENE_OUTFITS,
  SCENE_PANTS,
  SCENE_SKIN,
  SUN,
  SUN_GLOW,
  WHITE,
} from '@/domain/golden-hour'
import type { CastMember } from '@/domain/scene-people'
import type { CharacterSpec } from '@/domain/scene-spec'
import { fnv1a, mulberry32, pick } from '@/domain/seed'
import type { Rng } from '@/domain/seed'
import type { Character, CharacterOptions, Side } from './scenario'

/** Head or body extra; the same union as the 003 spec's, owned here so the 006 engine needs no spec. */
export type Accessory = 'none' | 'crown' | 'bandana' | 'hat' | 'fringe'

// World units per chibi unit. The mock-up's chibi spans ~30 % of UNITS_H; 003 T050 raised 1.35 → 1.55
// (≈ 46 % of the free height): at 1.35 a dancer's pose did not read in a 65 px free height.
export const CHARACTER_SCALE = 1.55
/** Feet (about -0.03) to top of head (0.87) in chibi local units. */
export const CHIBI_HEIGHT = 0.9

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
const EYE_SEGMENTS = [6, 4] as const
const HAND_SEGMENTS = [8, 5] as const
const SMILE_SEGMENTS = [4, 8] as const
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
  bandana: new THREE.TorusGeometry(0.2, 0.035, 6, 18),
  cone: new THREE.ConeGeometry(1, 1, 12),
  dome: new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
}

/** `geometry` moved to a part's place in the head (position, then `rotZ` and `scaleZ`). */
function facePart(geometry: THREE.BufferGeometry, x: number, y: number, z: number, rotZ = 0, scaleZ = 1): THREE.BufferGeometry {
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rotZ), new THREE.Vector3(1, 1, scaleZ))
  const part = new THREE.BufferGeometry().setAttribute('position', geometry.getAttribute('position').clone())
  part.setIndex(geometry.index ? geometry.index.clone() : null)
  return part.applyMatrix4(matrix)
}

function faceGeometry(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts)
  if (!merged) throw new Error('face parts do not merge')
  return merged
}

// The face never moves inside the head: both eyes and the smile are one ink draw, both cheeks one
// blush draw, for every chibi (G9). Positions only: both materials are unlit.
const FACE_INK = faceGeometry([facePart(G.eye, -0.075, 0, 0.178), facePart(G.eye, 0.075, 0, 0.178), facePart(G.smile, 0, -0.055, 0.186, Math.PI)])
const FACE_BLUSH = faceGeometry([facePart(G.cheek, -0.12, -0.05, 0.15, 0, 0.4), facePart(G.cheek, 0.12, -0.05, 0.15, 0, 0.4)])

const shadowMat = new THREE.MeshBasicMaterial({ color: DUSK, transparent: true, opacity: 0.28, depthWrite: false })
const inkMat = new THREE.MeshBasicMaterial({ color: INK })
// The mock-up's pink cheeks (no palette constant): coral at a lower opacity reads the same over skin.
const blushMat = new THREE.MeshBasicMaterial({ color: CORAL, transparent: true, opacity: 0.6 })
const CROWN_FLOWERS = [SUN, CORAL, MAGENTA, WHITE, SUN_GLOW] as const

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

export interface Chibi {
  /** Named `character`; tests and the activity ports find characters by that name. */
  root: THREE.Group
  body: THREE.Group
  head: THREE.Group
  armL: THREE.Group
  armR: THREE.Group
  legL: THREE.Group
  legR: THREE.Group
  shadow: THREE.Mesh
  /** Every mesh drawn with `toon(spec.outfit)` (torso, both sleeves): an attendance change recolours them in place. */
  outfit: THREE.Mesh[]
  /** Idle bounce for now; the activity ports (T050–T052) replace it per activity. */
  update(time: number): void
}

function addAccessory(head: THREE.Group, body: THREE.Group, accessory: Accessory, rng: Rng) {
  if (accessory === 'crown') {
    const ring = mesh(G.bandana, toon(SCENE_OUTFITS[3]), 0, 0.13, 0)
    ring.rotation.x = Math.PI / 2 - 0.25
    ring.scale.setScalar(0.82)
    head.add(ring)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      head.add(mesh(G.ball, toon(pick(rng, CROWN_FLOWERS)), Math.cos(a) * 0.165, 0.14, Math.sin(a) * 0.165 - 0.02))
    }
  } else if (accessory === 'bandana') {
    const band = mesh(G.bandana, toon(pick(rng, SCENE_OUTFITS)), 0, 0.07, 0)
    band.rotation.x = Math.PI / 2 - 0.2
    head.add(band)
  } else if (accessory === 'hat') {
    const brim = mesh(G.cyl, toon(INK), 0, 0.17, 0)
    brim.scale.set(0.26, 0.02, 0.26)
    const crown = mesh(G.cyl, toon(INK), 0, 0.3, 0)
    crown.scale.set(0.15, 0.26, 0.15)
    const band = mesh(G.cyl, toon(CORAL), 0, 0.22, 0)
    band.scale.set(0.155, 0.05, 0.155)
    head.add(brim, crown, band)
  } else if (accessory === 'fringe') {
    const color = pick(rng, SCENE_OUTFITS)
    for (let i = 0; i < 11; i++) {
      const a = (i / 11 - 0.5) * Math.PI * 1.1
      const strand = mesh(G.cyl, toon(i % 2 ? color : SAND), Math.sin(a) * 0.125, 0, Math.cos(a) * 0.11)
      strand.scale.set(0.012, 0.1, 0.012)
      body.add(strand)
    }
  }
}

/** Sleeve in the shirt colour and a skin hand, pivoting at the shoulder. */
function arm(body: THREE.Group, side: number, outfit: string, skin: string): { pivot: THREE.Group; sleeve: THREE.Mesh } {
  const pivot = new THREE.Group()
  pivot.position.set(side * 0.15, 0.25, 0)
  const sleeve = mesh(G.limb, toon(outfit), 0, -0.1, 0)
  pivot.add(sleeve, mesh(G.hand, toon(skin), 0, -0.2, 0))
  pivot.rotation.z = side * 0.15
  body.add(pivot)
  return { pivot, sleeve }
}

function leg(root: THREE.Group, side: number, pants: string): THREE.Group {
  const pivot = new THREE.Group()
  pivot.position.set(side * 0.07, 0.2, 0)
  pivot.add(mesh(G.leg, toon(pants), 0, -0.12, 0))
  root.add(pivot)
  return pivot
}

/**
 * The shirt is strictly `spec.outfit` (an attendee's exact colour, FR-019); skin, hair, pants and
 * accessory colours come from `rng`, the scene's seeded stream, in a fixed draw order.
 */
export function chibi(spec: CharacterSpec, rng: Rng): Chibi {
  const skin = pick(rng, SCENE_SKIN)
  const hair = pick(rng, SCENE_HAIR)
  const pants = pick(rng, SCENE_PANTS)
  const root = new THREE.Group()
  root.name = 'character'
  root.userData.activity = spec.activity
  const body = new THREE.Group()
  body.position.y = 0.2
  root.add(body)
  const torso = mesh(G.torso, toon(spec.outfit), 0, 0.15, 0)
  torso.scale.set(1, 1, 0.85)
  body.add(torso)

  const head = new THREE.Group()
  head.position.y = 0.47
  body.add(head)
  head.add(mesh(G.head, toon(skin)))
  const hairMesh = mesh(G.hair, toon(hair), 0, 0.01, -0.012)
  hairMesh.rotation.x = -0.25
  head.add(hairMesh)
  head.add(new THREE.Mesh(FACE_INK, inkMat), new THREE.Mesh(FACE_BLUSH, blushMat))
  addAccessory(head, body, spec.accessory, rng)

  const left = arm(body, -1, spec.outfit, skin)
  const right = arm(body, 1, spec.outfit, skin)
  const armL = left.pivot
  const armR = right.pivot
  const legL = leg(root, -1, pants)
  const legR = leg(root, 1, pants)
  const shadow = mesh(G.circle, shadowMat, 0, 0.004, 0)
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(0.24, 0.16, 1)
  root.add(shadow)

  if (spec.activity === 'dj') {
    // Headphones mark the dj; the booth around it is T050's `A_dj` port.
    const dj = new THREE.Group()
    dj.name = 'dj'
    const phones = mesh(G.torus, toon(INK), 0, 0.08, 0)
    phones.scale.set(0.215, 0.215, 0.5)
    dj.add(phones)
    for (const side of [-1, 1]) dj.add(mesh(G.ball, toon(CORAL), side * 0.21, 0, 0))
    head.add(dj)
    shadow.visible = false
  }

  const update = (time: number) => {
    const beat = time * 2.4 * spec.speed + spec.phase
    const s = Math.abs(Math.sin(beat))
    root.position.y = s * 0.05
    body.scale.set(1 + (1 - s) * 0.04, 1 - (1 - s) * 0.04, 1)
    armL.rotation.z = -0.15 - Math.sin(beat) * 0.12
    armR.rotation.z = 0.15 - Math.sin(beat) * 0.12
    head.rotation.z = Math.sin(beat * 0.5) * 0.06
    shadow.scale.set(0.24 - s * 0.03, 0.16 - s * 0.02, 1)
  }
  return { root, body, head, armL, armR, legL, legR, shadow, outfit: [torso, left.sleeve, right.sleeve], update }
}

/** Warm hemisphere and a low orange key light from the front left, as in the mock-up. */
export function sceneLights(): THREE.Object3D[] {
  const key = new THREE.DirectionalLight(SUN_GLOW, 2.2)
  key.position.set(-2, 4, 6)
  return [new THREE.HemisphereLight(MUTED, MAGENTA, 1.45), key]
}

const ARM_REST = 0.15
const HEAD_TURN = 1.1
// Two in five go bare-headed, as in the spike.
const ACCESSORIES: readonly Accessory[] = ['none', 'none', 'bandana', 'crown', 'hat']

function armOf(c: Chibi, side: Side): THREE.Group {
  return side === 'L' ? c.armL : c.armR
}

/** Outward z sign per arm: + raises the right arm, - the left one. */
function outward(side: Side): number {
  return side === 'L' ? -1 : 1
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a))
}

/**
 * A scene character for `person` (006, spike shared/character.ts): world-unit root, named parts,
 * absolute pose helpers. Looks are seeded by person id only, so a friend looks the same in every
 * scene and two friends in one shirt colour still differ (R4); the shirt is the person's colour.
 */
export function createCharacter(person: CastMember, index: number, options: CharacterOptions = {}): Character {
  const accessory = options.accessory ?? pick(mulberry32(fnv1a(`person:${person.personId}:accessory`)), ACCESSORIES)
  const spec: CharacterSpec = { activity: 'stomper', x: 0, depth: 0, outfit: person.colour, attendee: index, accessory, phase: 0, speed: 1 }
  const c = chibi(spec, mulberry32(fnv1a(`person:${person.personId}:looks`)))
  const S = CHARACTER_SCALE
  c.root.scale.setScalar(S)
  // Yaw outermost, so lieDown/lean pitch happens in the character's own frame whatever it faces.
  c.root.rotation.order = 'YXZ'
  if (options.leaver) c.root.userData.leaver = true
  const grips = { L: new THREE.Group(), R: new THREE.Group() }
  grips.L.name = 'grip-L'
  grips.R.name = 'grip-R'
  grips.L.position.set(0, -0.2, 0)
  grips.R.position.set(0, -0.2, 0)
  c.armL.add(grips.L)
  c.armR.add(grips.R)

  const self: Character = {
    id: person.personId,
    index,
    colour: person.colour,
    root: c.root,
    body: c.body,
    head: c.head,
    armL: c.armL,
    armR: c.armR,
    legL: c.legL,
    legR: c.legR,
    shadow: c.shadow,
    rest() {
      c.root.position.y = 0
      c.root.rotation.x = 0
      c.root.rotation.z = 0
      c.root.visible = true
      c.body.position.set(0, 0.2, 0)
      c.body.rotation.set(0, 0, 0)
      c.body.scale.set(1, 1, 1)
      c.head.position.set(0, 0.47, 0)
      c.head.rotation.set(0, 0, 0)
      c.armL.rotation.set(0, 0, -ARM_REST)
      c.armR.rotation.set(0, 0, ARM_REST)
      c.legL.rotation.set(0, 0, 0)
      c.legR.rotation.set(0, 0, 0)
      c.shadow.position.set(0, 0.004, 0)
      c.shadow.scale.set(0.24, 0.16, 1)
      c.shadow.visible = true
      return self
    },
    place(x, z) {
      c.root.position.x = x
      c.root.position.z = z
      return self
    },
    face(angle) {
      c.root.rotation.y = angle
      return self
    },
    faceTowards(x, z, towardCamera = 0) {
      // Blend towards 0 (the camera): a pure profile hides the far arm behind the big head.
      c.root.rotation.y = Math.atan2(x - c.root.position.x, z - c.root.position.z) * (1 - towardCamera)
      return self
    },
    faceCharacter(other, towardCamera = 0) {
      return self.faceTowards(other.root.position.x, other.root.position.z, towardCamera)
    },
    lookAt(x, z) {
      const want = Math.atan2(x - c.root.position.x, z - c.root.position.z)
      c.head.rotation.y = THREE.MathUtils.clamp(wrapAngle(want - c.root.rotation.y), -HEAD_TURN, HEAD_TURN)
      return self
    },
    walk(phase, amount = 1) {
      const s = Math.sin(phase)
      c.legL.rotation.x = s * 0.7 * amount
      c.legR.rotation.x = -s * 0.7 * amount
      c.armL.rotation.x = -s * 0.6 * amount
      c.armR.rotation.x = s * 0.6 * amount
      c.root.position.y += Math.abs(Math.cos(phase)) * 0.035 * amount * S
      return self
    },
    bounce(time, speed = 1, amount = 1) {
      const beat = time * 2.4 * speed
      const s = Math.abs(Math.sin(beat))
      c.root.position.y += s * 0.05 * amount * S
      c.body.scale.set(1 + (1 - s) * 0.04 * amount, 1 - (1 - s) * 0.04 * amount, 1)
      c.armL.rotation.z -= Math.sin(beat) * 0.12 * amount
      c.armR.rotation.z -= Math.sin(beat) * 0.12 * amount
      c.head.rotation.z += Math.sin(beat * 0.5) * 0.06 * amount
      return self
    },
    stomp(time, speed = 1) {
      const s = Math.sin(time * 2.4 * speed * Math.PI)
      const hit = Math.abs(s)
      c.legL.rotation.x = -Math.max(0, s) * 0.9
      c.legR.rotation.x = -Math.max(0, -s) * 0.9
      c.root.position.y += hit * 0.04 * S
      c.body.rotation.x = 0.15
      c.armL.rotation.x = -0.7 - hit * 0.3
      c.armR.rotation.x = -0.7 - hit * 0.3
      c.head.rotation.x = 0.1 + hit * 0.08
      return self
    },
    armsUp(amount = 1, side = 'both') {
      const lift = amount * 2.75
      if (side !== 'R') c.armL.rotation.z = -ARM_REST - lift
      if (side !== 'L') c.armR.rotation.z = ARM_REST + lift
      return self
    },
    wave(time, side = 'R') {
      self.armsUp(0.9, side)
      armOf(c, side).rotation.z += Math.sin(time * 12) * 0.3 * outward(side)
      return self
    },
    clap(time, speed = 1) {
      const closed = 0.5 + 0.5 * Math.cos(time * Math.PI * 4 * speed)
      c.armL.rotation.x = -1.25
      c.armR.rotation.x = -1.25
      c.armL.rotation.z = -ARM_REST + 0.85 * closed
      c.armR.rotation.z = ARM_REST - 0.85 * closed
      return self
    },
    reach(side, amount = 1) {
      armOf(c, side).rotation.x = (-Math.PI / 2) * amount
      armOf(c, side).rotation.z = outward(side) * 0.05
      return self
    },
    armsOut(amount = 1) {
      const a = ARM_REST + amount * (Math.PI / 2 - ARM_REST)
      c.armL.rotation.z = -a
      c.armR.rotation.z = a
      return self
    },
    sit() {
      c.legL.rotation.x = -Math.PI / 2
      c.legR.rotation.x = -Math.PI / 2
      c.root.position.y -= 0.15 * S
      c.shadow.position.y += 0.15
      return self
    },
    lieDown() {
      c.root.rotation.x = -Math.PI / 2
      c.root.position.y += 0.13 * S
      c.shadow.visible = false
      return self
    },
    hop(u, height = 0.5) {
      const k = THREE.MathUtils.clamp(u, 0, 1)
      const lift = 4 * k * (1 - k) * height
      c.root.position.y += lift
      const ground = k < 0.12 ? 1 - k / 0.12 : k > 0.88 ? (k - 0.88) / 0.12 : 0
      self.squash(ground * 0.12 - (1 - ground) * 0.06)
      self.armsUp(0.55 * Math.sin(Math.PI * k))
      c.shadow.scale.multiplyScalar(1 - 0.5 * Math.sin(Math.PI * k))
      c.shadow.position.y -= lift / S
      return self
    },
    lean(angle) {
      c.body.rotation.x = angle
      return self
    },
    tilt(angle) {
      c.head.rotation.z = angle
      return self
    },
    squash(amount) {
      c.body.scale.set(1 + amount * 0.5, 1 - amount, 1 + amount * 0.5)
      return self
    },
    hold(object, side = 'R') {
      grips[side].add(object)
      return object
    },
    handWorld(side, target) {
      return grips[side].getWorldPosition(target)
    },
    headWorld(target) {
      return c.head.getWorldPosition(target)
    },
  }
  return self.rest()
}
