// SceneSpec → THREE.Scene for one stage (003 R19 port of the mock-up's `buildScene`): a tilted
// orthographic camera that keeps UNITS_H world units over the free height under the bars, and the
// sky behind it. Characters, props and ground arrive with later tasks. No renderer here.
import * as THREE from 'three'
import type { SceneKind, SceneSpec } from '@/domain/scene-spec'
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
  scene.add(quad)

  let current: StageSize | null = null
  const setSize = (next: StageSize) => {
    if (current && current.width === next.width && current.height === next.height && current.freeHeight === next.freeHeight) return
    current = { ...next }
    fitCamera(camera, sky, spec.kind, next)
  }
  setSize(size)

  return {
    scene,
    camera,
    setSize,
    update(time) {
      sky.uTime.value = time
    },
    dispose() {
      // The quad geometry is shared by every stage: only the material is owned here.
      quad.material.dispose()
    },
  }
}
