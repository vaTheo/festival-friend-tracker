// SceneSpec → THREE.Scene for one stage (003 R19 port of the mock-up's `buildScene`): a tilted
// orthographic camera that keeps UNITS_H world units over the free height under the bars, and the
// sky behind it, the lights and one chibi per CharacterSpec. Ground and props arrive with later
// tasks (props are named, empty anchors until then). No renderer here.
import * as THREE from 'three'
import type { SceneKind, SceneSpec } from '@/domain/scene-spec'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { chibi, sceneLights, type Chibi } from './characters'
import { skyMesh, skyUniforms, type SkyUniforms } from './shaders'

/** Stage size in CSS pixels; `freeHeight` is the part under the lowest bar (useStages). */
export interface StageSize {
  width: number
  height: number
  freeHeight: number
}

export interface BuiltScene {
  scene: THREE.Scene
  camera: THREE.OrthographicCamera
  /** Re-fits the camera and the sky; a no-op when the size did not change. */
  setSize(size: StageSize): void
  /** Scene time in seconds (rAF time while running, `spec.stillTime` when still). */
  update(time: number): void
  dispose(): void
}

export const UNITS_H = 3
const TILT = 0.25
const CAMERA_DISTANCE = 20
// Point on the ground plane behind the scene whose projection is the horizon line (mock-up).
const HORIZON_Z = -2.3
// Ground origin ends up ~0.36 of the free height from the bottom through this per-kind look height.
const LOOK_OFFSET: Record<SceneKind, number> = { dancefloor: 0.12, circus: 0.13, river: 0.2 }
const SUN_LIFT: Record<SceneKind, number> = { dancefloor: 0.08, circus: 0.06, river: 0.06 }
// Mock-up draws 0.17–0.21 from its stream; the spec has no such draw, so the middle is used.
const SUN_RADIUS = 0.19
// A row whose bars leave almost no room would zoom the world in absurdly: keep a floor.
const MIN_FREE_RATIO = 0.3
// Size used when the caller has none yet (unit tests): a 1280×800 day cell under two bar lanes.
const DEFAULT_SIZE: StageSize = { width: 180, height: 130, freeHeight: 70 }
// Characters keep this world margin from the stage sides (mock-up `pack()`).
const SIDE_MARGIN = 0.35
// CharacterSpec.depth 0 (front) → 1 (back) as world z; at CHARACTER_SCALE the front row's feet
// must stay clear of the rounded stage bottom (checked in screenshots 24–26).
const Z_FRONT = 0.8
const Z_BACK = -1.0
// The mock-up's chibi (≈ 0.9 world units) spans ~30 % of UNITS_H; R19 asks ~40 % of the free height.
export const CHARACTER_SCALE = 1.35

/** Looks stream (skin, hair, pants): from the spec's own seeded values, as the spec stream is
 *  closed (R9) and the builder never sees the festival id. */
function looksSeed(spec: SceneSpec): number {
  return fnv1a(`${spec.sunX}:${spec.stillTime}:looks`)
}

function placeCharacters(characters: Chibi[], spec: SceneSpec, camera: THREE.OrthographicCamera) {
  const width = camera.right - camera.left
  const usable = Math.max(0, width - 2 * SIDE_MARGIN)
  characters.forEach((character, i) => {
    character.root.position.x = -usable / 2 + spec.characters[i].x * usable
  })
}

/** Dune phase from the seeded sun position: deterministic without a new draw in the spec stream. */
function duneSeed(spec: SceneSpec): number {
  return (spec.sunX * 7919) % 10
}

function fitCamera(camera: THREE.OrthographicCamera, sky: SkyUniforms, kind: SceneKind, size: StageSize) {
  const height = Math.max(size.height, 1)
  const free = Math.min(height, Math.max(size.freeHeight, height * MIN_FREE_RATIO))
  const upp = UNITS_H / free
  const halfW = (size.width * upp) / 2
  // Bottom fixed at -UNITS_H/2: the space above the free height is sky behind the bars.
  camera.left = -halfW
  camera.right = halfW
  camera.bottom = -UNITS_H / 2
  camera.top = -UNITS_H / 2 + height * upp
  const lookY = UNITS_H * (0.5 - LOOK_OFFSET[kind])
  camera.position.set(0, lookY + Math.sin(TILT) * CAMERA_DISTANCE, Math.cos(TILT) * CAMERA_DISTANCE)
  camera.lookAt(0, lookY, 0)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()

  const horizon = (new THREE.Vector3(0, 0, HORIZON_Z).project(camera).y + 1) / 2
  sky.uAspect.value = size.width / height
  sky.uHorizon.value = horizon
  sky.uSunR.value = (SUN_RADIUS * free) / height
  sky.uSun.value.y = horizon + SUN_LIFT[kind]
  sky.uSize.value.set(size.width, height)
}

export function buildScene(spec: SceneSpec, size: StageSize = DEFAULT_SIZE): BuiltScene {
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
  const sky = skyUniforms(spec.sky, duneSeed(spec))
  sky.uSun.value.x = spec.sunX
  const quad = skyMesh(sky)
  scene.add(quad, ...sceneLights())

  const looks = mulberry32(looksSeed(spec))
  const characters = spec.characters.map((character) => {
    const built = chibi(character, looks)
    built.root.scale.setScalar(CHARACTER_SCALE)
    built.root.position.z = Z_FRONT + (Z_BACK - Z_FRONT) * character.depth
    scene.add(built.root)
    return built
  })
  for (const prop of spec.props) {
    const anchor = new THREE.Group()
    anchor.name = prop
    scene.add(anchor)
  }

  let current: StageSize | null = null
  const setSize = (next: StageSize) => {
    if (current && current.width === next.width && current.height === next.height && current.freeHeight === next.freeHeight) return
    current = { ...next }
    fitCamera(camera, sky, spec.kind, next)
    placeCharacters(characters, spec, camera)
  }
  setSize(size)

  return {
    scene,
    camera,
    setSize,
    update(time) {
      sky.uTime.value = time
      for (const character of characters) character.update(time)
    },
    dispose() {
      // Quad and character geometries and toon materials are shared by every stage: only the sky
      // material is owned here.
      quad.material.dispose()
    },
  }
}
