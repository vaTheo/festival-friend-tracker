import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { OLIVE_DEEP, PORTRAIT_SKY, SCENE_SKIES } from '@/domain/golden-hour'
import { PERSON_COLORS } from '@/domain/palette'
import { SCENE_KEYS, type SceneKey } from '@/domain/scene-pick'
import { createBackground } from '@/features/scenes/engine/background'
import type { Scenario } from '@/features/scenes/engine/scenario'
import { camp } from '@/features/scenes/scenarios/camp'
import { danceCircle } from '@/features/scenes/scenarios/dance-circle'
import { games } from '@/features/scenes/scenarios/games'
import { livingFestival } from '@/features/scenes/scenarios/living-festival'
import { parade } from '@/features/scenes/scenarios/parade'
import { spinJam } from '@/features/scenes/scenarios/spin-jam'
import { swim } from '@/features/scenes/scenarios/swim'

// 014 T1: each scene owns its sky (owner's table, 2026-12-14); le cercle and the portrait keep theirs.

const SCENARIOS: Record<SceneKey, Scenario> = {
  camp,
  'dance-circle': danceCircle,
  games,
  'living-festival': livingFestival,
  parade,
  'spin-jam': spinJam,
  swim,
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function distance(a: string, b: string): number {
  const [ar, ag, ab] = rgb(a)
  const [br, bg, bb] = rgb(b)
  return Math.hypot(ar - br, ag - bg, ab - bb)
}

const APPROVED: [SceneKey, string, string, string, string, string, string][] = [
  ['camp', '#15123A', '#3E3478', '#E0907A', '#FFF1C4', '#2A2250', '#7A6248'],
  ['games', '#9ED2E6', '#FBE7B0', '#FFCF8F', '#FFF4C8', '#8FA05A', '#D6C483'],
  ['living-festival', '#7A3A6A', '#F28CA0', '#FFD6A8', '#FFF0B8', '#9A4A78', '#D9A27A'],
  ['parade', '#4A0F18', '#E25A3A', '#FFB347', '#FFE066', '#6A1A30', '#D9925A'],
  ['spin-jam', '#1A0F3A', '#4A2A86', '#C0559A', '#FFB0DA', '#2E1A5A', '#6E3E70'],
  ['swim', '#5FBFE0', '#B4E8EE', '#FFF2CC', '#FFFBE6', '#4F9A88', '#F0D59C'],
]

const NIGHT: SceneKey[] = ['camp', 'spin-jam']
const DAY: SceneKey[] = ['games', 'swim']

describe('scene skies (014)', () => {
  test('every scene key has a sky', () => {
    expect(SCENE_KEYS.every((k) => SCENE_SKIES[k])).toBe(true)
  })

  // Given le cercle, the approved 003 sunset
  // When on lit son ciel
  // Then it is today's dancefloor set with the sun in the middle: the scene stays pixel-identical
  test("le cercle keeps today's sunset", () => {
    expect(SCENE_SKIES['dance-circle']).toEqual({
      top: '#3D1A3A',
      mid: '#B5179E',
      low: '#FF8A4C',
      sun: '#FFC93C',
      hill: '#5B1E4E',
      ground: '#A84A3E',
      disc: 'retro',
      stars: false,
      sunX: 0.5,
      sunLift: 0.08,
      hills: [OLIVE_DEEP, '#6E2B55', '#5B1E4E'],
    })
  })

  test.each(APPROVED)('%s: approved colours, disc and stars', (key, top, mid, low, sun, hill, ground) => {
    const sky = SCENE_SKIES[key]
    expect({ top: sky.top, mid: sky.mid, low: sky.low, sun: sky.sun, hill: sky.hill, ground: sky.ground }).toEqual({ top, mid, low, sun, hill, ground })
    expect(sky.disc).toBe(NIGHT.includes(key) ? 'moon' : DAY.includes(key) ? 'plain' : 'retro')
    expect(sky.stars).toBe(NIGHT.includes(key))
  })

  // Given every scene's ground, hill and treeline hills
  // When on les compare aux 21 couleurs de personnes
  // Then aucune n'est à moins de 40 RGB : une chemise ou un point reste lisible sur le sol
  test('ground, hill and treeline hills stay readable', () => {
    const tooClose = SCENE_KEYS.flatMap((key) => {
      const sky = SCENE_SKIES[key]
      return [sky.ground, sky.hill, ...sky.hills].flatMap((c) =>
        PERSON_COLORS.filter((p) => distance(c, p) < 40).map((p) => `${key} ${c} ~ ${p}`),
      )
    })
    expect(tooClose).toEqual([])
  })

  // Given each scene with its own framing and zoom, at the smallest phone stage and a very wide one
  // When le fond est ajusté
  // Then the whole sun or moon sits inside the window and under the festival bars; a moon or plain sun
  // also stays above the dunes (a retro sunset sun sinks into them, as le cercle's always has)
  test.each(SCENE_KEYS)('%s: sun place stays in the free sky', (key) => {
    const scenario = SCENARIOS[key]
    const sizes = [
      { width: 375, height: 120, freeHeight: 40 },
      { width: 1920, height: 200, freeHeight: 120 },
    ]
    for (const size of sizes) {
      const background = createBackground(new THREE.Group(), scenario.background.kind, scenario.background.sky)
      background.fit(size, scenario.zoom)
      const { uSun, uSunR, uAspect, uHorizon, uInset } = background.sky
      const rx = uSunR.value / uAspect.value
      const edge = Number(uInset.value) / size.width
      const freeTop = Math.min(size.height, Math.max(size.freeHeight, size.height * 0.3)) / size.height
      expect(uSun.value.x - rx).toBeGreaterThanOrEqual(edge)
      expect(uSun.value.x + rx).toBeLessThanOrEqual(1 - edge)
      expect(uSun.value.y + uSunR.value).toBeLessThanOrEqual(freeTop)
      if (scenario.background.sky.disc !== 'retro') expect(uSun.value.y - uSunR.value).toBeGreaterThanOrEqual(uHorizon.value - 0.02)
      background.dispose()
    }
  })

  test('portrait keeps the circus sky', () => {
    expect(PORTRAIT_SKY).toEqual({
      top: '#4A1A45',
      mid: '#E0457B',
      low: '#FFB25B',
      sun: '#FFD166',
      hill: '#7A2E52',
      ground: '#D2924A',
      disc: 'retro',
      stars: false,
      sunX: 0.5,
      sunLift: 0.06,
      hills: [OLIVE_DEEP, '#6E2B55', '#5B1E4E'],
    })
  })
})
