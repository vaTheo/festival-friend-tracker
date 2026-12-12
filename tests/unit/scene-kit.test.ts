import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { STAGE_SKIES } from '@/domain/golden-hour'
import { FAREWELL_S, peopleChange } from '@/domain/scene-people'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter } from '@/features/scenes/engine/characters'
import { HAND, handProp } from '@/features/scenes/engine/hand-props'
import { EXIT_MARGIN, goodbye, goodbyeTotal, GOODBYE_WAVE_S, STRIDE, swarm, walkTo } from '@/features/scenes/engine/kit'
import { mark, markMaterial } from '@/features/scenes/engine/marks'

// 006 T103: the spike's three.js kit (walk between spots, a leaver's goodbye, hand props, comic
// marks, swarms), ported with the cast keyed by person id and the app's FAREWELL_S.

const member = (personId: string) => ({ personId, colour: '#2563EB', name: personId, look: '#2563EB|none' })

function boundsFor(size: StageSize) {
  const background = createBackground(new THREE.Group(), 'dancefloor', STAGE_SKIES.dancefloor, 0.5)
  return makeBounds(background.camera, background.fit(size).near, size)
}

describe('walkTo', () => {
  // Given a walk from (-1, 0) to (1, 0)
  // When posed at its start, middle and past its end
  // Then the character is at the start, half way (walking, turned right) and at the end (standing)
  test('places along the way and walks only while moving', () => {
    const c = createCharacter(member('w'), 0)
    const from = { x: -1, z: 0 }
    const to = { x: 1, z: 0 }
    walkTo(c.rest(), from, to, 0)
    expect(c.root.position.x).toBe(-1)
    expect(c.legL.rotation.x).toBe(0)
    walkTo(c.rest(), from, to, 0.5)
    expect(c.root.position.x).toBeCloseTo(0)
    expect(c.root.rotation.y).toBeCloseTo((Math.PI / 2) * 0.75)
    expect(c.legL.rotation.x).toBeCloseTo(Math.sin(1 * STRIDE) * 0.7)
    walkTo(c.rest(), from, to, 1.4)
    expect(c.root.position.x).toBe(1)
    expect(c.legL.rotation.x).toBe(0)
  })
})

describe('goodbye', () => {
  const bounds = boundsFor({ width: 400, height: 150, freeHeight: 95 })
  const change = peopleChange(['a', 'b'], ['b'], 10)

  // Given a leaver who stood left of the middle when the change happened at t = 10
  // When posed through the farewell
  // Then it waves on the spot, then walks off the left side and is hidden before FAREWELL_S ends
  test('waves, walks off the nearest side, gone inside the farewell', () => {
    const c = createCharacter(member('a'), 0, { leaver: true })
    const from = { x: bounds.left + 0.5, z: 0.2 }
    expect(goodbye(c.rest(), from, 10 + GOODBYE_WAVE_S / 2, change, bounds)).toBe(0)
    expect(c.root.position.x).toBe(from.x)
    // Turned towards the middle (screen right): the camera-side arm, its own left, is up.
    expect(c.armL.rotation.z).toBeLessThan(-1.5)
    const mid = goodbye(c.rest(), from, 10 + GOODBYE_WAVE_S + 0.3, change, bounds)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    expect(c.root.position.x).toBeLessThan(from.x)
    expect(goodbye(c.rest(), from, 10 + FAREWELL_S - 0.05, change, bounds)).toBe(1)
    expect(c.root.visible).toBe(false)
    expect(c.root.position.x).toBeLessThan(-bounds.width / 2)
  })

  // Given a wide stage and a leaver far from either edge, on the right half
  // When the farewell ends
  // Then it still left (by the right side) within FAREWELL_S: the walk speeds up, it never cuts
  test('a long way out still fits in the farewell', () => {
    const wide = boundsFor({ width: 1400, height: 150, freeHeight: 95 })
    const c = createCharacter(member('a'), 0, { leaver: true })
    const from = { x: 0.1, z: -0.4 }
    expect(goodbye(c.rest(), from, 10 + FAREWELL_S - 0.1, change, wide)).toBe(1)
    expect(c.root.position.x).toBeGreaterThan(wide.width / 2)
  })

  // Given a scene asking for a slow 5 s goodbye after a 1 s wave
  // When the farewell ends
  // Then the walk is still capped inside FAREWELL_S, and the wave lasts what was asked
  test('a scene timing is capped by the farewell', () => {
    const c = createCharacter(member('a'), 0, { leaver: true })
    const from = { x: 0.5, z: 0 }
    expect(goodbye(c.rest(), from, 10.9, change, bounds, { waveS: 1, totalS: 5 })).toBe(0)
    expect(goodbye(c.rest(), from, 10 + FAREWELL_S - 0.1, change, bounds, { waveS: 1, totalS: 5 })).toBe(1)
  })

  // Given the time goodbyeTotal gives for a leaver's way out (shared with scenes that mirror the path)
  // When the default goodbye is posed just before and at that time
  // Then it is still walking, then gone: the kit and the scenes agree on when the leaver is off stage
  test('goodbyeTotal is when the goodbye ends', () => {
    const c = createCharacter(member('a'), 0, { leaver: true })
    const from = { x: bounds.left + 0.5, z: 0.2 }
    const total = goodbyeTotal(from, bounds)
    expect(total).toBeLessThanOrEqual(FAREWELL_S - 0.1)
    expect(goodbye(c.rest(), from, 10 + total - 0.02, change, bounds)).toBeLessThan(1)
    expect(goodbye(c.rest(), from, 10 + total + 1e-6, change, bounds)).toBe(1)
    expect(c.root.position.x).toBeCloseTo(-(bounds.width / 2 + EXIT_MARGIN))
  })

  // Given no change (a first build)
  // When posed at any time
  // Then the leaver only stands at its spot
  test('without change it stands at its spot', () => {
    const c = createCharacter(member('a'), 0, { leaver: true })
    expect(goodbye(c.rest(), { x: 0.3, z: 0 }, 50, null, bounds)).toBe(0)
    expect(c.root.position.x).toBe(0.3)
    expect(c.root.visible).toBe(true)
  })
})

describe('hand props, marks and swarms', () => {
  // Given two props of the same kind in different colours
  // When made
  // Then they share one geometry (one instanced draw per kind) and use the toon colour asked
  test('hand props share their geometry', () => {
    const a = handProp('club', '#FFD21F')
    const b = handProp('club', '#2FA4FF')
    expect(a.geometry).toBe(HAND.club)
    expect(b.geometry).toBe(a.geometry)
    expect(a.name).toBe('prop-club')
  })

  // Given a comic mark
  // When made
  // Then it is drawn last and over everything, and its material is cached per colour
  test('marks draw over everything', () => {
    const heart = mark('heart', '#FF3EAC')
    expect(heart.renderOrder).toBe(10)
    expect(markMaterial('#FF3EAC')).toBe(heart.material)
    expect(markMaterial('#FF3EAC').depthTest).toBe(false)
  })

  // Given a swarm of 4
  // When cleared and one set (one out of range)
  // Then only the set one has a size: nothing carries over
  test('swarm clear and set', () => {
    const s = swarm(4, new THREE.MeshBasicMaterial())
    s.set(1, 1, 2, 3, 0.5)
    s.set(9, 0, 0, 0, 1)
    const m = new THREE.Matrix4()
    const scales = [0, 1, 2, 3].map((i) => (s.object.getMatrixAt(i, m), m.elements[0]))
    expect(scales).toEqual([0, 0.5, 0, 0])
    s.clear()
    expect((s.object.getMatrixAt(1, m), m.elements[0])).toBe(0)
  })
})
