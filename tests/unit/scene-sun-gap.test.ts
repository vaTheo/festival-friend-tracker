import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { SCENE_SKIES } from '@/domain/golden-hour'
import type { SceneKey } from '@/domain/scene-pick'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { createBackground, HORIZON_Z, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { G, mesh, stretch, toon } from '@/features/scenes/engine/materials'
import { flat } from '@/features/scenes/engine/prop-materials'
import { STILL_TIME, type Scenario } from '@/features/scenes/engine/scenario'
import { SUN_GAP_MAX_SHARE, sunGap } from '@/features/scenes/engine/treeline'
import { camp } from '@/features/scenes/scenarios/camp'
import { games } from '@/features/scenes/scenarios/games'
import { livingFestival } from '@/features/scenes/scenarios/living-festival'
import { parade } from '@/features/scenes/scenarios/parade'
import { spinJam } from '@/features/scenes/scenarios/spin-jam'
import { swim } from '@/features/scenes/scenarios/swim'

// 014 T3: tall back decor keeps out of the sun's clearing (`sunGap`), and the clearing never takes more
// than SUN_GAP_MAX_SHARE of the stage (R5), so narrow day cells keep most of their back decor.

const SCENES: [SceneKey, Scenario, number][] = [
  ['camp', camp, 0.5],
  ['games', games, 0.5],
  ['living-festival', livingFestival, 0.5],
  ['parade', parade, 0.3],
  ['spin-jam', spinJam, 0.5],
  ['swim', swim, 0.5],
]

/** A ~90 px phone day cell, a 4-day calendar stage at 1280 px, the same at 1920 px. */
const SIZES: StageSize[] = [
  { width: 90, height: 120, freeHeight: 80 },
  { width: 710, height: 158, freeHeight: 104 },
  { width: 1075, height: 233, freeHeight: 180 },
]

const SEEDS = ['f-a', 'f-b', 'f-c']

function stageOf(scenario: Scenario, size: StageSize) {
  const background = createBackground(new THREE.Group(), scenario.background.kind, scenario.background.sky)
  const frame = background.fit(size, scenario.zoom)
  return { background, bounds: makeBounds(background.camera, frame.near, size) }
}

function backdropOf(scenario: Scenario, size: StageSize, seed: string): { root: THREE.Group; bounds: ReturnType<typeof makeBounds> } {
  const { background, bounds } = stageOf(scenario, size)
  const root = new THREE.Group()
  scenario.backdrop?.({
    key: scenario.key,
    seed,
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`${scenario.key}:${seed}:${label}`)),
    toon,
    flat,
    G,
    mesh,
    stretch,
    stillTime: STILL_TIME,
    root,
  })
  background.dispose()
  return { root, bounds }
}

describe('sun clearing (014 T3)', () => {
  // Given each scene with a movable sun, at a phone day cell, 1280 and 1920 px, three festival seeds
  // When son décor de fond est construit
  // Then back decor stands, none of it inside the clearing in front of the disc
  test.each(SCENES)('%s: no back decor inside the clearing', (key, scenario, margin) => {
    for (const size of SIZES) {
      for (const seed of SEEDS) {
        const { root, bounds } = backdropOf(scenario, size, seed)
        const gap = sunGap(bounds, SCENE_SKIES[key], margin)
        const back = root.children.filter((c) => c.userData.sunClear)
        expect(back.length, `${key} ${size.width}px ${seed}: back decor`).toBeGreaterThan(0)
        const inside = back.filter((c) => c.position.x >= gap[0] && c.position.x <= gap[1])
        expect(inside.map((c) => c.position.x), `${key} ${size.width}px ${seed}`).toEqual([])
      }
    }
  })

  // Given the clearing at every size
  // When on mesure sa largeur
  // Then it never takes more than 40 % of the stage: 60 % at least keeps its back decor (R5)
  test.each(SCENES)('%s: the clearing leaves 60 percent of the width', (key, scenario, margin) => {
    for (const size of SIZES) {
      const { background, bounds } = stageOf(scenario, size)
      const gap = sunGap(bounds, SCENE_SKIES[key], margin)
      expect(gap[1] - gap[0]).toBeLessThanOrEqual(bounds.width * SUN_GAP_MAX_SHARE + 1e-9)
      background.dispose()
    }
  })

  // Given the clearing's centre on the far ground and the shader's disc centre
  // When both are put in CSS px
  // Then they are the same x: the clearing sits right under the disc
  test.each(SCENES)('%s: clearing centred on the disc', (key, scenario, margin) => {
    for (const size of SIZES) {
      const { background, bounds } = stageOf(scenario, size)
      const gap = sunGap(bounds, SCENE_SKIES[key], margin)
      const centre = bounds.project((gap[0] + gap[1]) / 2, 0, HORIZON_Z).x
      expect(centre).toBeCloseTo(background.sky.uSun.value.x * size.width, 3)
      background.dispose()
    }
  })

  // Given a wide stage where the clearing is not capped
  // When on le compare au disque
  // Then it is wider than the disc by the margin on each side
  test('uncapped clearing spans the disc plus its margin', () => {
    const size = SIZES[1]
    const { background, bounds } = stageOf(camp, size)
    const gap = sunGap(bounds, SCENE_SKIES.camp)
    const discPx = background.sky.uSunR.value * size.height
    expect((gap[1] - gap[0]) * bounds.pxPerUnit).toBeCloseTo(2 * discPx + 2 * 0.5 * bounds.pxPerUnit, 3)
    background.dispose()
  })
})
