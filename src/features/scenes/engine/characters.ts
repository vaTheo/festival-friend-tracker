// Procedural chibi characters (003 R19 port of the mock-up's `gradientMap`, `toon`, `mesh`, `stretch`,
// `chibi` and geometry table): shared geometries, one cached toon material per colour, so a scene
// owns no GPU resource of its own and disposing a stage frees nothing shared.
import * as THREE from 'three'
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
import type { Accessory, CharacterSpec } from '@/domain/scene-spec'
import { pick } from '@/domain/seed'
import type { Rng } from '@/domain/seed'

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

export const G = {
  torso: new THREE.CapsuleGeometry(0.13, 0.12, 4, 10),
  head: new THREE.SphereGeometry(0.2, 18, 14),
  hair: new THREE.SphereGeometry(0.212, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  eye: new THREE.SphereGeometry(0.034, 8, 6),
  cheek: new THREE.SphereGeometry(0.036, 8, 6),
  smile: new THREE.TorusGeometry(0.05, 0.013, 4, 10, Math.PI),
  limb: new THREE.CapsuleGeometry(0.048, 0.12, 3, 6),
  leg: new THREE.CapsuleGeometry(0.055, 0.1, 3, 6),
  hand: new THREE.SphereGeometry(0.052, 8, 6),
  ball: new THREE.SphereGeometry(0.055, 10, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  box: new THREE.BoxGeometry(1, 1, 1),
  circle: new THREE.CircleGeometry(1, 20),
  torus: new THREE.TorusGeometry(1, 0.16, 8, 24),
  bandana: new THREE.TorusGeometry(0.2, 0.035, 6, 18),
  cone: new THREE.ConeGeometry(1, 1, 12),
  dome: new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
}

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

/** Places a unit cylinder mesh from `a` to `b` with radius `r` (ropes, poles, strings). */
export function stretch(target: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = new THREE.Vector3().subVectors(b, a)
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
function arm(body: THREE.Group, side: number, outfit: string, skin: string): THREE.Group {
  const pivot = new THREE.Group()
  pivot.position.set(side * 0.15, 0.25, 0)
  pivot.add(mesh(G.limb, toon(outfit), 0, -0.1, 0), mesh(G.hand, toon(skin), 0, -0.2, 0))
  pivot.rotation.z = side * 0.15
  body.add(pivot)
  return pivot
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
  head.add(mesh(G.eye, inkMat, -0.075, 0, 0.178), mesh(G.eye, inkMat, 0.075, 0, 0.178))
  const cheekL = mesh(G.cheek, blushMat, -0.12, -0.05, 0.15)
  const cheekR = mesh(G.cheek, blushMat, 0.12, -0.05, 0.15)
  cheekL.scale.z = cheekR.scale.z = 0.4
  head.add(cheekL, cheekR)
  const smile = mesh(G.smile, inkMat, 0, -0.055, 0.186)
  smile.rotation.z = Math.PI
  head.add(smile)
  addAccessory(head, body, spec.accessory, rng)

  const armL = arm(body, -1, spec.outfit, skin)
  const armR = arm(body, 1, spec.outfit, skin)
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
  return { root, body, head, armL, armR, legL, legR, shadow, update }
}

/** Warm hemisphere and a low orange key light from the front left, as in the mock-up. */
export function sceneLights(): THREE.Object3D[] {
  const key = new THREE.DirectionalLight(SUN_GLOW, 2.2)
  key.position.set(-2, 4, 6)
  return [new THREE.HemisphereLight(MUTED, MAGENTA, 1.45), key]
}
