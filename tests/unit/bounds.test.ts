import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { PORTRAIT_SKY, SCENE_SKIES, type SceneSky } from '@/domain/golden-hour'
import { createBackground, HORIZON_Z, type BackgroundKind, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds, SIDE_MARGIN, Z_BACK, Z_FRONT } from '@/features/scenes/engine/bounds'
import { CHARACTER_SCALE, CHIBI_HEIGHT } from '@/features/scenes/engine/characters'

// 006 T103: a scene places everything from its Bounds (spike stage.ts makeBounds), read from the
// fitted background camera and the ground window's bottom, never from a child index.

// A sky of the same framing kind: le cercle (dancefloor), the portrait (circus), le camp (river).
const SKY_OF: Record<BackgroundKind, SceneSky> = { dancefloor: SCENE_SKIES['dance-circle'], circus: PORTRAIT_SKY, river: SCENE_SKIES.camp }

const KINDS: BackgroundKind[] = ['dancefloor', 'circus', 'river']

function boundsOf(kind: BackgroundKind, size: StageSize) {
  const background = createBackground(new THREE.Group(), kind, SKY_OF[kind])
  const frame = background.fit(size)
  return { bounds: makeBounds(background.camera, frame.near, size), background, frame }
}

describe('makeBounds', () => {
  // Given a fitted background of each kind on a 180 × 150 stage with 95 px under the bars
  // When the scene bounds are read
  // Then widths, depths and the bars band match the camera, and characters keep side margins
  test.each(KINDS)('%s: width, margins, rows and bars band', (kind) => {
    const size = { width: 180, height: 150, freeHeight: 95 }
    const { bounds, background, frame } = boundsOf(kind, size)
    const width = background.camera.right - background.camera.left
    expect(bounds.width).toBeCloseTo(width)
    expect(bounds.left).toBeCloseTo(-width / 2 + SIDE_MARGIN)
    expect(bounds.right).toBeCloseTo(width / 2 - SIDE_MARGIN)
    expect(bounds.pxPerUnit * bounds.width).toBeCloseTo(180)
    expect([bounds.front, bounds.back, bounds.horizon]).toEqual([Z_FRONT, Z_BACK, HORIZON_Z])
    expect(bounds.near).toBe(frame.near)
    expect(bounds.barsPx).toBe(55)
    expect([bounds.widthPx, bounds.heightPx, bounds.freeHeightPx]).toEqual([180, 150, 95])
    expect(bounds.characterScale).toBe(CHARACTER_SCALE)
    expect(bounds.characterHeight).toBeCloseTo(CHIBI_HEIGHT * CHARACTER_SCALE)
  })

  // Given the same fitted camera
  // When world points are projected through the bounds
  // Then the horizon lands on the sky's horizon line, the front row inside the stage and below the bars
  test.each(KINDS)('%s: projection matches the sky and keeps rows on screen', (kind) => {
    const size = { width: 400, height: 150, freeHeight: 95 }
    const { bounds, background } = boundsOf(kind, size)
    const horizonPx = (1 - Number(background.sky.uHorizon.value)) * size.height
    expect(bounds.project(0, 0, HORIZON_Z).y).toBeCloseTo(horizonPx, 3)
    expect(bounds.project(0, 0, 0).x).toBeCloseTo(200)
    for (const z of [bounds.front, 0, bounds.back]) {
      const feet = bounds.project(0, 0, z).y
      expect(feet).toBeGreaterThan(bounds.barsPx)
      expect(feet).toBeLessThanOrEqual(size.height)
    }
    expect(bounds.project(0, 0, bounds.near).y).toBeGreaterThan(bounds.project(0, 0, bounds.front).y)
    expect(bounds.depthPx).toBeCloseTo(bounds.project(0, 0, 0).y - bounds.project(0, 0, -1).y)
    expect(bounds.depthPx).toBeGreaterThan(0)
  })

  // Given any depth on the ground
  // When a scene asks how tall something may be there
  // Then its top lands exactly on the bottom of the bars band
  test.each([Z_FRONT, 0, Z_BACK])('ceiling at z %s ends at the bars', (z) => {
    const { bounds } = boundsOf('dancefloor', { width: 300, height: 150, freeHeight: 95 })
    const ceiling = bounds.ceiling(z)
    expect(ceiling).toBeGreaterThan(bounds.characterHeight)
    expect(bounds.project(0, ceiling, z).y).toBeCloseTo(bounds.barsPx, 3)
  })

  // Given stages of 120, 400 and 900 px
  // When bounded
  // Then the width class follows R12 (narrow < 260 ≤ medium < 700 ≤ wide)
  test('width class from the stage width', () => {
    const classOf = (width: number) => boundsOf('circus', { width, height: 150, freeHeight: 95 }).bounds.widthClass
    expect([classOf(120), classOf(259), classOf(260), classOf(699), classOf(700), classOf(900)]).toEqual([
      'narrow',
      'narrow',
      'medium',
      'medium',
      'wide',
      'wide',
    ])
  })

  // Given the same camera and size twice
  // When bounded twice
  // Then every number is the same (a scene's layout is deterministic)
  test('deterministic', () => {
    const size = { width: 520, height: 120, freeHeight: 60 }
    const a = boundsOf('river', size).bounds
    const b = boundsOf('river', size).bounds
    expect({ ...a, ceiling: null, project: null }).toEqual({ ...b, ceiling: null, project: null })
    expect(a.ceiling(-0.5)).toBe(b.ceiling(-0.5))
  })
})
