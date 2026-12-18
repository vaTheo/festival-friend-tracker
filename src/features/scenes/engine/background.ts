// Background of a stage (006 T102, moved as is from build-scene and the 003 activities): the tilted
// orthographic camera that keeps UNITS_H world units over the free height under the bars, the sky
// with its sun, the ground cut to the stage's rounded window, the river's water and the dancefloor's
// dust. Shared by the 003 builder and the 006 stages; no renderer here.
import * as THREE from 'three'
import { SAND, SUN_GLOW, type SceneSky } from '@/domain/golden-hour'
import { clamp } from '@/domain/motion'
import { range, type Rng } from '@/domain/seed'
import { CHARACTER_SCALE, CHIBI_HEIGHT } from './characters'
import { toon } from './materials'
import { skyMesh, skyUniforms, waterMaterial, type SkyUniforms, type WaterUniforms } from './shaders'

/** Framing of a background: each kind looks at its ground from its own height. */
export type BackgroundKind = 'dancefloor' | 'circus' | 'river'

/** Stage size in CSS pixels; `freeHeight` is the part under the lowest bar (useStages). */
export interface StageSize {
  width: number
  height: number
  freeHeight: number
}

/** The stage's window on the ground plane, in world units, for props that must follow its shape. */
export interface StageFrame {
  /** Width of the window's side insets. */
  inset: number
  /** Ground z of the window bottom. */
  near: number
  /** Ground shape from z `far` to the window bottom with its rounded corners; the caller owns it. */
  ground(far: number): THREE.BufferGeometry
}

export const UNITS_H = 3
const TILT = 0.25
const CAMERA_DISTANCE = 20
/** Point on the ground plane behind the scene whose projection is the horizon line (mock-up). */
export const HORIZON_Z = -2.3
// Ground origin ends up ~0.36 of the free height from the bottom through this per-kind look height.
// River 0.2 → 0.3 (T052): at our 40–70 px free heights the mock-up's framing left a 6 px lagoon.
const LOOK_OFFSET: Record<BackgroundKind, number> = { dancefloor: 0.12, circus: 0.13, river: 0.3 }
// Mock-up draws 0.17–0.21 from its stream; the spec has no such draw, so the middle is used.
const SUN_RADIUS = 0.19
/** A zoomed stage puts the middle of a standing character at this fraction of the free height from the bottom (a little low: hats need the room above, 007 R22). */
export const ZOOM_ANCHOR_AT = 0.45
// A row whose bars leave almost no room would zoom the world in absurdly: keep a floor.
const MIN_FREE_RATIO = 0.3

/**
 * The stage window on the ground. The camera only tilts about x, so the ground projects to an
 * axis-aligned rectangle: its bottom corners are ellipses in x/z that land on the sky shader's window
 * corners, as a flat plane would paint over them (sand would not show). `ground(far)` is the shape
 * from z `far` (the horizon for the ground itself, the bank for the river's water) to the window.
 */
export function stageFrame(camera: THREE.OrthographicCamera, kind: BackgroundKind, upp: number, sky: SkyUniforms): StageFrame {
  const inset = Number(sky.uInset.value) * upp
  const radius = Number(sky.uRadius.value) * upp
  const lookY = UNITS_H * (0.5 - LOOK_OFFSET[kind])
  // View-space height of ground point z is -lookY·cos(TILT) - z·sin(TILT); solve it for the window bottom.
  const near = (-lookY * Math.cos(TILT) - (camera.bottom + inset)) / Math.sin(TILT)
  const left = camera.left + inset
  const right = camera.right - inset
  return {
    inset,
    near,
    ground(far) {
      const rz = Math.max(0.001, Math.min(radius / Math.sin(TILT), (near - far) / 2))
      // Shape y is -z (the mesh lies down with rotation.x = -π/2).
      const shape = new THREE.Shape()
      shape.moveTo(left, -far)
      shape.lineTo(left, -near + rz)
      shape.absellipse(left + radius, -near + rz, radius, rz, Math.PI, Math.PI * 1.5, false)
      shape.lineTo(right - radius, -near)
      shape.absellipse(right - radius, -near + rz, radius, rz, Math.PI * 1.5, Math.PI * 2, false)
      shape.lineTo(right, -far)
      shape.closePath()
      return new THREE.ShapeGeometry(shape, 6)
    },
  }
}

/** Dune phase from the seeded sun position: deterministic without a new draw in the spec stream. */
export function duneSeed(sunX: number): number {
  return (sunX * 7919) % 10
}

/** Height the world is fitted to: the free height under the bars, never under MIN_FREE_RATIO of the stage. */
function freeHeight(height: number, free: number): number {
  return clamp(free, height * MIN_FREE_RATIO, height)
}

/** Radius of the sun or moon disc in CSS px: a share of the fitted free height (decor keeps clear of it, 014). */
export function sunRadiusPx(height: number, free: number): number {
  return SUN_RADIUS * freeHeight(Math.max(height, 1), free)
}

/**
 * Fits the camera to the stage and puts the horizon, the sun's size and height in the sky. `zoom`
 * draws the world that many times larger, a standing character's middle at ZOOM_ANCHOR_AT; `lift`
 * is the sun's height above the horizon in stage-height fractions (the scene's sky).
 */
export function fitCamera(camera: THREE.OrthographicCamera, sky: SkyUniforms, kind: BackgroundKind, size: StageSize, zoom = 1, lift: number) {
  const height = Math.max(size.height, 1)
  const free = freeHeight(height, size.freeHeight)
  const upp = UNITS_H / free
  const halfW = (size.width * upp) / 2
  // Bottom fixed at -UNITS_H/2: the space above the free height is sky behind the bars.
  camera.left = -halfW
  camera.right = halfW
  camera.bottom = -UNITS_H / 2
  camera.top = -UNITS_H / 2 + height * upp
  const lookY = UNITS_H * (0.5 - LOOK_OFFSET[kind])
  if (zoom !== 1) {
    // View-space height of the character's middle (the camera only tilts about x). Read here, not at
    // module level: characters.ts reaches this module back through dress.ts.
    const anchor = ((CHIBI_HEIGHT * CHARACTER_SCALE) / 2 - lookY) * Math.cos(TILT)
    camera.left /= zoom
    camera.right /= zoom
    camera.bottom = anchor - (ZOOM_ANCHOR_AT * free * upp) / zoom
    camera.top = camera.bottom + (height * upp) / zoom
  }
  camera.position.set(0, lookY + Math.sin(TILT) * CAMERA_DISTANCE, Math.cos(TILT) * CAMERA_DISTANCE)
  camera.lookAt(0, lookY, 0)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()

  const horizon = (new THREE.Vector3(0, 0, HORIZON_Z).project(camera).y + 1) / 2
  sky.uAspect.value = size.width / height
  sky.uHorizon.value = horizon
  sky.uSunR.value = sunRadiusPx(height, size.freeHeight) / height
  sky.uSun.value.y = horizon + lift
  sky.uSize.value.set(size.width, height)
}

export interface Background {
  camera: THREE.OrthographicCamera
  sky: SkyUniforms
  quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  ground: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
  /** Fits camera and sky to `size` (`zoom`: see fitCamera) and re-cuts the ground to the window; the frame for the props. */
  fit(size: StageSize, zoom?: number): StageFrame
  update(time: number): void
  /** Frees the sky material and the ground shape (the toon material is shared). */
  dispose(): void
}

/** Sky quad then ground, added to `root` in that order (draw order of equal-depth ties); the scene's sky places the sun. */
export function createBackground(root: THREE.Object3D, kind: BackgroundKind, colors: SceneSky): Background {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
  const sky = skyUniforms(colors, duneSeed(colors.sunX))
  sky.uSun.value.x = colors.sunX
  const quad = skyMesh(sky)
  root.add(quad)
  // Owned by this stage (its shape follows the stage size): rebuilt on fit, freed on dispose.
  const ground = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), toon(colors.ground))
  ground.rotation.x = -Math.PI / 2
  root.add(ground)
  return {
    camera,
    sky,
    quad,
    ground,
    fit(size, zoom) {
      fitCamera(camera, sky, kind, size, zoom, colors.sunLift)
      const frame = stageFrame(camera, kind, (camera.right - camera.left) / Math.max(size.width, 1), sky)
      ground.geometry.dispose()
      ground.geometry = frame.ground(HORIZON_Z)
      return frame
    },
    update(time) {
      sky.uTime.value = time
    },
    dispose() {
      quad.material.dispose()
      ground.geometry.dispose()
    },
  }
}

export interface RiverWater {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial & { uniforms: WaterUniforms }>
  /** Cuts the water from bank z `far` to the window bottom; `sunX` is the glint's world x. */
  layout(frame: StageFrame, far: number, sunX: number): void
  update(time: number): void
  dispose(): void
}

/** World height of the lagoon's surface (the flamingo ring floats on it, 007 R14). */
export const WATER_Y = 0.015

/** The lagoon: a ground shape lifted just above the sand, owned by its stage. */
export function riverWater(): RiverWater {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), waterMaterial())
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = WATER_Y
  return {
    mesh,
    layout(frame, far, sunX) {
      mesh.geometry.dispose()
      mesh.geometry = frame.ground(far)
      mesh.material.uniforms.uNear.value = frame.near
      mesh.material.uniforms.uFar.value = far
      mesh.material.uniforms.uSunX.value = sunX
    },
    update(time) {
      mesh.material.uniforms.uTime.value = time
    },
    dispose() {
      mesh.geometry.dispose()
      mesh.material.dispose()
    },
  }
}

export const DUST = 40

const dustMat = new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })

export interface Dust {
  points: THREE.Points
  /** x, y, z, phase per sparkle; typed (64-bit) so the frame loop reads it without iterators. */
  seeds: Float64Array
  /** Spreads the sparkles over a stage `width` world units wide, from the caller's stream. */
  seed(rng: Rng, width: number): void
  update(time: number): void
  dispose(): void
}

/** Sparkles drifting up over the floor: the one geometry a dancefloor stage owns. */
export function dust(): Dust {
  const geometry = new THREE.BufferGeometry()
  const positions = new THREE.BufferAttribute(new Float32Array(DUST * 3), 3)
  const colors = new THREE.BufferAttribute(new Float32Array(DUST * 3), 3)
  const color = new THREE.Color()
  for (let i = 0; i < DUST; i++) {
    color.set(i % 2 ? SAND : SUN_GLOW)
    colors.setXYZ(i, color.r, color.g, color.b)
  }
  geometry.setAttribute('position', positions).setAttribute('color', colors)
  const points = new THREE.Points(geometry, dustMat)
  points.frustumCulled = false
  const seeds = new Float64Array(DUST * 4)
  return {
    points,
    seeds,
    seed(rng, width) {
      // Same draw order as the seeds' former [x, y, z, phase] tuples.
      for (let i = 0; i < DUST * 4; i += 4) {
        seeds[i] = range(rng, -width / 2, width / 2)
        seeds[i + 1] = range(rng, 0, 2.4)
        seeds[i + 2] = range(rng, -1, 0.6)
        seeds[i + 3] = rng() * 6
      }
    },
    update(t) {
      for (let i = 0; i < DUST; i++) {
        const k = i * 4
        positions.setXYZ(i, seeds[k] + Math.sin(t * 0.3 + seeds[k + 3]) * 0.2, (seeds[k + 1] + t * 0.08) % 2.4, seeds[k + 2])
      }
      positions.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
    },
  }
}
