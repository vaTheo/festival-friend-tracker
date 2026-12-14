import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { PORTRAIT_SKY, SCENE_SKIES, type SceneSky } from '@/domain/golden-hour'
import { mulberry32 } from '@/domain/seed'
import {
  createBackground,
  dust,
  DUST,
  duneSeed,
  fitCamera,
  HORIZON_Z,
  riverWater,
  stageFrame,
  UNITS_H,
  ZOOM_ANCHOR_AT,
  type BackgroundKind,
} from '@/features/scenes/engine/background'
import { CHARACTER_SCALE, CHIBI_HEIGHT } from '@/features/scenes/engine/characters'
import { skyUniforms } from '@/features/scenes/engine/shaders'

// 006 T102: the stage background moved out of build-scene and the 003 activities (camera fit, sky
// and sun, ground window, river water, dancefloor dust), so the 006 stages reuse it as is.

// A sky of the same framing kind: le cercle (dancefloor), the portrait (circus), le camp (river).
const SKY_OF: Record<BackgroundKind, SceneSky> = { dancefloor: SCENE_SKIES['dance-circle'], circus: PORTRAIT_SKY, river: SCENE_SKIES.camp }

const SIZE = { width: 180, height: 130, freeHeight: 70 }
const KINDS: BackgroundKind[] = ['dancefloor', 'circus', 'river']

function fitted(kind: BackgroundKind, size = SIZE) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
  const sky = skyUniforms(SKY_OF[kind], 0)
  fitCamera(camera, sky, kind, size, 1, SKY_OF[kind].sunLift)
  return { camera, sky }
}

/** Screen y in [0, 1] (0 = bottom) of a world point through the fitted camera. */
function screenY(camera: THREE.OrthographicCamera, point: THREE.Vector3): number {
  return (point.clone().project(camera).y + 1) / 2
}

describe('fitCamera', () => {
  test.each(KINDS)('%s: free height spans UNITS_H, the rest is sky above', (kind) => {
    const { camera } = fitted(kind)
    const upp = UNITS_H / SIZE.freeHeight
    expect(camera.bottom).toBeCloseTo(-UNITS_H / 2)
    expect(camera.top - camera.bottom).toBeCloseTo(SIZE.height * upp)
    expect(camera.right - camera.left).toBeCloseTo(SIZE.width * upp)
    expect(camera.left).toBeCloseTo(-camera.right)
  })

  test('a row with almost no free height keeps 30 % of the stage as floor', () => {
    const { camera } = fitted('dancefloor', { width: 180, height: 130, freeHeight: 5 })
    expect(camera.right - camera.left).toBeCloseTo((180 * UNITS_H) / (130 * 0.3))
  })

  test.each(KINDS)('%s: sky horizon is where the ground meets HORIZON_Z, sun sits above it', (kind) => {
    const { camera, sky } = fitted(kind)
    const horizon = screenY(camera, new THREE.Vector3(0, 0, HORIZON_Z))
    expect(sky.uHorizon.value).toBeCloseTo(horizon)
    expect(horizon).toBeGreaterThan(0)
    expect(horizon).toBeLessThan(1)
    expect(sky.uSun.value.y).toBeGreaterThan(horizon)
    expect(sky.uAspect.value).toBeCloseTo(SIZE.width / SIZE.height)
    expect(sky.uSize.value.toArray()).toEqual([SIZE.width, SIZE.height])
    expect(sky.uSunR.value).toBeCloseTo((0.19 * SIZE.freeHeight) / SIZE.height)
  })

  // Given a zoom (the picker's portrait, 007 R22)
  // When the camera is fitted with it
  // Then the world is drawn zoom times larger, a standing character's middle at ZOOM_ANCHOR_AT of the free height
  test.each(KINDS)('%s: a zoom enlarges the world and frames a standing character', (kind) => {
    const plain = fitted(kind)
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
    const sky = skyUniforms(SKY_OF[kind], 0)
    fitCamera(camera, sky, kind, SIZE, 1.6, SKY_OF[kind].sunLift)
    expect(camera.right - camera.left).toBeCloseTo((plain.camera.right - plain.camera.left) / 1.6)
    expect(camera.top - camera.bottom).toBeCloseTo((plain.camera.top - plain.camera.bottom) / 1.6)
    const anchor = new THREE.Vector3(0, (CHIBI_HEIGHT * CHARACTER_SCALE) / 2, 0)
    expect(screenY(camera, anchor)).toBeCloseTo((ZOOM_ANCHOR_AT * SIZE.freeHeight) / SIZE.height)
    const feet = new THREE.Vector3(0, 0, 0)
    const height = (c: THREE.OrthographicCamera) => screenY(c, anchor) - screenY(c, feet)
    expect(height(camera) / height(plain.camera)).toBeCloseTo(1.6)
    expect(sky.uHorizon.value).toBeCloseTo(screenY(camera, new THREE.Vector3(0, 0, HORIZON_Z)))
  })

  test('river looks lower than the dancefloor: the ground origin rises, the lagoon in front grows', () => {
    const river = fitted('river')
    const dance = fitted('dancefloor')
    const origin = new THREE.Vector3(0, 0, 0)
    expect(screenY(river.camera, origin)).toBeGreaterThan(screenY(dance.camera, origin))
  })
})

describe('stageFrame', () => {
  test.each(KINDS)('%s: ground fills the window from the horizon to the rounded bottom', (kind) => {
    const { camera, sky } = fitted(kind)
    const width = camera.right - camera.left
    const frame = stageFrame(camera, kind, width / SIZE.width, sky)
    const upp = width / SIZE.width
    expect(frame.inset).toBeCloseTo(sky.uInset.value * upp)
    // The window bottom (inset above the camera bottom) is where the ground at z = near lands.
    const bottom = screenY(camera, new THREE.Vector3(0, 0, frame.near))
    expect(bottom * (camera.top - camera.bottom) + camera.bottom).toBeCloseTo(camera.bottom + frame.inset)

    const geometry = frame.ground(HORIZON_Z)
    geometry.computeBoundingBox()
    const box = geometry.boundingBox
    expect(box).not.toBeNull()
    expect(box?.min.x).toBeCloseTo(camera.left + frame.inset)
    expect(box?.max.x).toBeCloseTo(camera.right - frame.inset)
    // Shape y is -z: from the window bottom (-near) to the horizon (-HORIZON_Z).
    expect(box?.min.y).toBeCloseTo(-frame.near)
    expect(box?.max.y).toBeCloseTo(-HORIZON_Z)
    geometry.dispose()
  })
})

describe('createBackground', () => {
  test('adds the sky quad then the ground to the root, in that order', () => {
    const root = new THREE.Group()
    const background = createBackground(root, 'circus', PORTRAIT_SKY)
    expect(root.children).toEqual([background.quad, background.ground])
    expect(background.ground.rotation.x).toBeCloseTo(-Math.PI / 2)
  })

  test('fit frames the camera, cuts the ground to the window and frees the old shape', () => {
    const background = createBackground(new THREE.Group(), 'dancefloor', SCENE_SKIES['dance-circle'])
    const first = background.fit(SIZE)
    const old = background.ground.geometry
    let freed = false
    old.addEventListener('dispose', () => {
      freed = true
    })
    const frame = background.fit({ width: 520, height: 130, freeHeight: 70 })
    expect(freed).toBe(true)
    expect(background.ground.geometry).not.toBe(old)
    expect(frame.near).toBeCloseTo(first.near)
    expect(background.camera.right - background.camera.left).toBeCloseTo((520 * UNITS_H) / 70)
  })

  test("the scene's sun place, time and dune phase reach the sky", () => {
    const sky = SCENE_SKIES.camp
    const background = createBackground(new THREE.Group(), 'river', sky)
    background.fit(SIZE)
    background.update(4.5)
    expect(background.sky.uSun.value.x).toBe(sky.sunX)
    expect(background.sky.uSun.value.y).toBeCloseTo(background.sky.uHorizon.value + sky.sunLift)
    expect(background.sky.uTime.value).toBe(4.5)
    expect(background.sky.uSeed.value).toBe(duneSeed(sky.sunX))
  })

  test('dispose frees the sky material and the ground shape only', () => {
    const background = createBackground(new THREE.Group(), 'river', SCENE_SKIES.camp)
    background.fit(SIZE)
    const freed: string[] = []
    background.quad.material.addEventListener('dispose', () => freed.push('sky'))
    background.ground.geometry.addEventListener('dispose', () => freed.push('ground'))
    background.ground.material.addEventListener('dispose', () => freed.push('toon'))
    background.dispose()
    expect(freed.sort()).toEqual(['ground', 'sky'])
  })
})

describe('skyUniforms', () => {
  // 014: the disc mode (0 retro, 1 plain, 2 moon) and the stars switch are read from the scene's sky.
  test.each([
    ['camp', 2, 1],
    ['spin-jam', 2, 1],
    ['swim', 1, 0],
    ['games', 1, 0],
    ['dance-circle', 0, 0],
  ] as const)('disc mode and stars come from the scene sky: %s', (scene, disc, stars) => {
    const sky = skyUniforms(SCENE_SKIES[scene], 0)
    expect(sky.uDisc.value).toBe(disc)
    expect(sky.uStars.value).toBe(stars)
  })

  test('the portrait keeps the retro disc without stars', () => {
    const sky = skyUniforms(PORTRAIT_SKY, 0)
    expect([sky.uDisc.value, sky.uStars.value]).toEqual([0, 0])
  })
})

describe('duneSeed', () => {
  test('is a stable phase in [0, 10) from the sun x', () => {
    for (const x of [0, 0.13, 0.5, 0.999]) {
      expect(duneSeed(x)).toBe(duneSeed(x))
      expect(duneSeed(x)).toBeGreaterThanOrEqual(0)
      expect(duneSeed(x)).toBeLessThan(10)
    }
  })
})

describe('riverWater', () => {
  test('lies on the ground from the bank to the window bottom with the glint under the sun', () => {
    const { camera, sky } = fitted('river')
    const width = camera.right - camera.left
    const frame = stageFrame(camera, 'river', width / SIZE.width, sky)
    const water = riverWater()
    expect(water.mesh.rotation.x).toBeCloseTo(-Math.PI / 2)
    water.layout(frame, -0.3, 1.25)
    const uniforms = water.mesh.material.uniforms
    expect(uniforms.uNear.value).toBe(frame.near)
    expect(uniforms.uFar.value).toBe(-0.3)
    expect(uniforms.uSunX.value).toBe(1.25)
    water.mesh.geometry.computeBoundingBox()
    expect(water.mesh.geometry.boundingBox?.max.y).toBeCloseTo(0.3)
    water.update(3)
    expect(uniforms.uTime.value).toBe(3)

    const freed: string[] = []
    water.mesh.geometry.addEventListener('dispose', () => freed.push('geometry'))
    water.mesh.material.addEventListener('dispose', () => freed.push('material'))
    water.dispose()
    expect(freed.sort()).toEqual(['geometry', 'material'])
  })
})

describe('dust', () => {
  test('seeds DUST sparkles inside the stage width, the same for the same draws', () => {
    const a = dust()
    const b = dust()
    a.seed(mulberry32(7), 6)
    b.seed(mulberry32(7), 6)
    expect(a.seeds).toEqual(b.seeds)
    expect(a.seeds.length).toBe(DUST * 4)
    for (let i = 0; i < DUST * 4; i += 4) {
      expect(Math.abs(a.seeds[i])).toBeLessThanOrEqual(3)
      expect(a.seeds[i + 1]).toBeGreaterThanOrEqual(0)
      expect(a.seeds[i + 1]).toBeLessThan(2.4)
    }
  })

  test('drifts up and wraps under 2.4 world units, never culled', () => {
    const air = dust()
    air.seed(mulberry32(3), 4)
    expect(air.points.frustumCulled).toBe(false)
    const position = air.points.geometry.getAttribute('position')
    for (const t of [0, 10, 100]) {
      air.update(t)
      for (let i = 0; i < DUST; i++) {
        expect(position.getY(i)).toBeGreaterThanOrEqual(0)
        expect(position.getY(i)).toBeLessThan(2.4)
      }
    }
    air.update(0)
    const y0 = position.getY(0)
    air.update(1)
    expect(position.getY(0)).toBeCloseTo((y0 + 0.08) % 2.4, 5)
    let freed = false
    air.points.geometry.addEventListener('dispose', () => {
      freed = true
    })
    air.dispose()
    expect(freed).toBe(true)
  })
})
