// SceneSpec → the graph of one stage (003 R19 port of the mock-up's `buildScene`): a tilted
// orthographic camera that keeps UNITS_H world units over the free height under the bars, and the
// sky behind it, the ground, one chibi per CharacterSpec and one group per prop. The lights live in
// the renderer's one shared scene (perf pass G2). The kind's moves and prop layout live in
// `activities/<kind>.ts`. No renderer here.
import * as THREE from 'three'
import { sameSceneButOutfits, type Activity, type CharacterSpec, type Prop, type SceneKind, type SceneSpec } from '@/domain/scene-spec'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { takeJump } from '@/features/scenes/jump-request'
import { circusPiece, circusStage } from './activities/circus'
import { dancefloorPiece, dancefloorStage, type Floor } from './activities/dancefloor'
import { gagPlayerOf } from './activities/gags'
import { createJumps } from './activities/jump'
import { riverPiece, riverStage } from './activities/river'
import { chibi, toon, type Chibi } from './characters'
import { createCharacterInstances, type CharacterInstances } from './instancing'
import type { Piece, StageFrame } from './props'
import { skyMesh, skyUniforms, type SkyUniforms } from './shaders'

/** Stage size in CSS pixels; `freeHeight` is the part under the lowest bar (useStages). */
export interface StageSize {
  width: number
  height: number
  freeHeight: number
}

export interface BuiltScene {
  /** The stage's root (sky, ground, props, pieces); the renderer draws it in its shared scene. */
  scene: THREE.Group
  camera: THREE.OrthographicCamera
  /** Opaque chibi parts as instances, kept outside `scene`; synced by the renderer before each draw. */
  instances: CharacterInstances
  /** Re-fits the camera and the sky; a no-op when the size did not change. */
  setSize(size: StageSize): void
  /**
   * Scene time in seconds (rAF time while running, `spec.stillTime` when still); `still` frames
   * never play a new attendee's jump (R14).
   */
  update(time: number, still?: boolean): void
  /**
   * Wears `next`'s outfits in place when it differs only by who wears which shirt (R4), and takes
   * its jump; false when only a rebuild can show it (nothing is changed then).
   */
  retint(next: SceneSpec): boolean
  dispose(): void
}

export const UNITS_H = 3
const TILT = 0.25
const CAMERA_DISTANCE = 20
// Point on the ground plane behind the scene whose projection is the horizon line (mock-up).
const HORIZON_Z = -2.3
// Ground origin ends up ~0.36 of the free height from the bottom through this per-kind look height.
// River 0.2 → 0.3 (T052): at our 40–70 px free heights the mock-up's framing left a 6 px lagoon.
const LOOK_OFFSET: Record<SceneKind, number> = { dancefloor: 0.12, circus: 0.13, river: 0.3 }
const SUN_LIFT: Record<SceneKind, number> = { dancefloor: 0.08, circus: 0.06, river: 0.06 }
// Mock-up draws 0.17–0.21 from its stream; the spec has no such draw, so the middle is used.
const SUN_RADIUS = 0.19
// A row whose bars leave almost no room would zoom the world in absurdly: keep a floor.
const MIN_FREE_RATIO = 0.3
// Size used when the caller has none yet (unit tests): a 1280×800 day cell under two bar lanes.
const DEFAULT_SIZE: StageSize = { width: 180, height: 130, freeHeight: 70 }
// CharacterSpec.depth 0 (front) → 1 (back) as world z; at CHARACTER_SCALE the front row's feet
// must stay clear of the rounded stage bottom (checked in screenshots 24–26).
const Z_FRONT = 0.8
const Z_BACK = -1.0
// The mock-up's chibi (≈ 0.9 world units) spans ~30 % of UNITS_H; R19 asks ~40 % of the free height.
// T050 raised 1.35 → 1.55 (≈ 46 %): at 1.35 a dancer's pose did not read in a 65 px free height.
export const CHARACTER_SCALE = 1.55
// Characters keep this world margin from the stage sides (mock-up `pack()` 0.35): half a character
// with arms out or a totem held high (≈ 0.4 local units), at its scale.
const SIDE_MARGIN = 0.4 * CHARACTER_SCALE

/** Looks stream (skin, hair, pants): from the spec's own seeded values, as the spec stream is
 *  closed (R9) and the builder never sees the festival id. */
function looksSeed(spec: SceneSpec): number {
  return fnv1a(`${spec.sunX}:${spec.stillTime}:looks`)
}

/** Seed of the prop and activity draws, beside the looks stream and for the same reason. */
function propsSeed(spec: SceneSpec): number {
  return fnv1a(`${spec.sunX}:${spec.stillTime}:props`)
}

// Acts whose gear is painted in the shirt colour (circus stilts): a new outfit there needs a rebuild.
const OUTFIT_GEAR: ReadonlySet<Activity> = new Set(['stilts'])

const depthZ = (character: CharacterSpec) => Z_FRONT + (Z_BACK - Z_FRONT) * character.depth

/**
 * The stage window on the ground. The camera only tilts about x, so the ground projects to an
 * axis-aligned rectangle: its bottom corners are ellipses in x/z that land on the sky shader's window
 * corners, as a flat plane would paint over them (sand would not show). `ground(far)` is the shape
 * from z `far` (the horizon for the ground itself, the bank for the river's water) to the window.
 */
function stageFrame(camera: THREE.OrthographicCamera, kind: SceneKind, upp: number, sky: SkyUniforms): StageFrame {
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
  const scene = new THREE.Group()
  scene.name = 'stage'
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
  const sky = skyUniforms(spec.sky, duneSeed(spec))
  const quad = skyMesh(sky)
  scene.add(quad)

  // Owned by this stage (its shape follows the stage size): rebuilt on resize, freed on dispose.
  const ground = new THREE.Mesh(new THREE.BufferGeometry(), toon(spec.sky.ground))
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)

  const groups = new Map<Prop, THREE.Group>()
  for (const prop of spec.props) {
    const group = new THREE.Group()
    group.name = prop
    groups.set(prop, group)
    scene.add(group)
  }

  const seed = propsSeed(spec)
  const extras = mulberry32(seed + 2)
  const floor: Floor = { drop: 0 }
  const dj = spec.characters.find((character) => character.activity === 'dj')
  const stage =
    spec.kind === 'dancefloor'
      ? dancefloorStage(scene, spec, groups, seed, CHARACTER_SCALE, dj ? depthZ(dj) : Z_BACK, floor)
      : spec.kind === 'circus'
        ? circusStage(spec, groups, seed, CHARACTER_SCALE)
        : riverStage(spec, groups, seed, CHARACTER_SCALE)
  const looks = mulberry32(looksSeed(spec))
  const chibis: Chibi[] = []
  const pieces: Piece[] = spec.characters.map((character) => {
    const built = chibi(character, looks)
    chibis.push(built)
    const piece =
      spec.kind === 'dancefloor'
        ? dancefloorPiece(built, character, extras, floor)
        : spec.kind === 'circus'
          ? circusPiece(built, character, extras)
          : riverPiece(built, character, extras, spec)
    piece.obj.scale.setScalar(CHARACTER_SCALE * (piece.scale ?? 1))
    piece.obj.position.z = piece.z ?? depthZ(character)
    scene.add(piece.obj)
    return piece
  })

  // An attendee just added to this festival: its character jumps on the first animated frames.
  let jumps = createJumps(takeJump(spec), chibis)
  let worn = spec

  let current: StageSize | null = null
  const setSize = (next: StageSize) => {
    if (current && current.width === next.width && current.height === next.height && current.freeHeight === next.freeHeight) return
    current = { ...next }
    fitCamera(camera, sky, spec.kind, next)
    const width = camera.right - camera.left
    const usable = Math.max(0, width - 2 * SIDE_MARGIN)
    const frame = stageFrame(camera, spec.kind, width / Math.max(next.width, 1), sky)
    ground.geometry.dispose()
    ground.geometry = frame.ground(HORIZON_Z)
    stage.layout(width, usable, frame)
    sky.uSun.value.x = stage.sunX
    pieces.forEach((piece, i) => {
      piece.obj.position.x = stage.characterX(spec.characters[i], usable)
    })
  }
  setSize(size)
  const instances = createCharacterInstances(scene)

  return {
    scene,
    camera,
    instances,
    setSize,
    update(time, still = false) {
      sky.uTime.value = time
      stage.update(time)
      jumps.restore()
      for (const piece of pieces) piece.update(time)
      jumps.update(time, still)
    },
    retint(next) {
      if (!sameSceneButOutfits(worn, next)) return false
      const changed = next.characters.map((character, i) => character.outfit !== worn.characters[i].outfit)
      if (next.characters.some((character, i) => changed[i] && OUTFIT_GEAR.has(character.activity))) return false
      next.characters.forEach((character, i) => {
        if (changed[i]) for (const part of chibis[i].outfit) part.material = toon(character.outfit)
      })
      jumps.dispose()
      jumps = createJumps(takeJump(next), chibis)
      // The overlay matches a gag to its stage by spec object (gag-mirror).
      const player = gagPlayerOf(scene.children)
      if (player) player.spec = next
      worn = next
      return true
    },
    dispose() {
      jumps.dispose()
      instances.dispose()
      // Other geometries and toon materials are shared by every stage: only the sky material, the
      // ground shape and what the kind's stage owns (dancefloor dust, festoon rope, river water) are freed here.
      quad.material.dispose()
      ground.geometry.dispose()
      stage.dispose()
    },
  }
}
