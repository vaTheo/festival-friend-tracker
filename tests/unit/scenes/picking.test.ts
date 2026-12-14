import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { SCENE_SKIES } from '@/domain/golden-hour'
import type { CastMember } from '@/domain/scene-people'
import { createBackground } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter } from '@/features/scenes/engine/characters'
import { createLivingStage } from '@/features/scenes/engine/living-stage'
import { CARD_PICK_RADIUS, characterTarget, pick, type PickTarget } from '@/features/scenes/engine/picking'
import { danceCircle } from '@/features/scenes/scenarios/dance-circle'

// 006 T120 (FR-019, research R10): a click hits a character when it lands in its head + torso box
// (calendar) or within 34 px of its head (card). The front-most character wins an overlap; a hidden
// character is never hit. Boxes come from the last pose, projected through the stage bounds.

const SIZE = { width: 600, height: 150, freeHeight: 100 }
const ANNA: CastMember = { personId: 'p-anna', colour: '#DC2626', name: 'Anna', look: '#DC2626|none' }
const BEN: CastMember = { personId: 'p-ben', colour: '#2563EB', name: 'Ben', look: '#2563EB|none' }

function boundsOf() {
  const background = createBackground(new THREE.Group(), 'dancefloor', SCENE_SKIES['dance-circle'])
  const frame = background.fit(SIZE)
  return makeBounds(background.camera, frame.near, SIZE)
}

function target(personId: string, left: number, top: number, depth: number, head = { x: left + 10, y: top + 10 }): PickTarget {
  return { personId, head, box: { left, top, right: left + 20, bottom: top + 40 }, depth }
}

describe('characterTarget', () => {
  // Given a standing character at x = 0 on the front row
  // When its target is read through the stage bounds
  // Then its head point sits inside its box, the box spans head to hips, and its depth is its z
  test('a standing character: head inside a head + torso box', () => {
    const bounds = boundsOf()
    const c = createCharacter(ANNA, 0).place(0, 0.5)
    const t = characterTarget(c, bounds)!
    const feet = bounds.project(0, 0, 0.5)
    const top = bounds.project(0, bounds.characterHeight, 0.5)
    expect(t.personId).toBe(ANNA.personId)
    expect(t.depth).toBeCloseTo(0.5)
    expect(t.head.x).toBeCloseTo(feet.x, 0)
    expect(t.head.y).toBeGreaterThan(t.box.top)
    expect(t.head.y).toBeLessThan(t.box.bottom)
    // From about the top of the head down to the hips, never to the feet.
    expect(t.box.top).toBeLessThanOrEqual(top.y + 2)
    expect(t.box.bottom).toBeLessThan(feet.y)
    expect(t.box.left).toBeLessThan(feet.x)
    expect(t.box.right).toBeGreaterThan(feet.x)
  })

  // Given a character toppled on its side (head beside the hips)
  // When its target is read
  // Then the box is wider and lower than standing: it follows the head and torso wherever they are
  test('a toppled character: the box follows the body', () => {
    const bounds = boundsOf()
    const standing = characterTarget(createCharacter(ANNA, 0).place(0, 0), bounds)!
    const toppled = createCharacter(ANNA, 0).place(0, 0)
    toppled.root.rotation.z = Math.PI / 2
    const lying = characterTarget(toppled, bounds)!
    const w = (t: PickTarget) => t.box.right - t.box.left
    const h = (t: PickTarget) => t.box.bottom - t.box.top
    expect(w(lying)).toBeGreaterThan(w(standing))
    expect(h(lying)).toBeLessThan(h(standing))
  })

  // Given a character hidden by its scene (root or an ancestor not visible)
  // When its target is read
  // Then there is none
  test('a hidden character has no target', () => {
    const bounds = boundsOf()
    const c = createCharacter(ANNA, 0)
    c.root.visible = false
    expect(characterTarget(c, bounds)).toBeNull()
    const parent = new THREE.Group()
    const d = createCharacter(BEN, 1)
    parent.add(d.root)
    parent.visible = false
    expect(characterTarget(d, bounds)).toBeNull()
  })
})

describe('pick', () => {
  // Given two characters' boxes
  // When a point lands in one, between them, or outside both
  // Then that character, then nobody
  test('box hit or nothing', () => {
    const targets = [target('a', 0, 0, 0), target('b', 100, 0, 0)]
    expect(pick(targets, 5, 20)?.personId).toBe('a')
    expect(pick(targets, 110, 39)?.personId).toBe('b')
    expect(pick(targets, 50, 20)).toBeNull()
    expect(pick(targets, 5, 41)).toBeNull()
    expect(pick([], 5, 20)).toBeNull()
  })

  // Given two overlapping boxes, the second nearer the camera
  // When the overlap is clicked
  // Then the front one wins, whatever the list order
  test('the front-most character wins an overlap', () => {
    const back = target('back', 0, 0, -0.5)
    const front = target('front', 10, 0, 0.6)
    expect(pick([back, front], 15, 20)?.personId).toBe('front')
    expect(pick([front, back], 15, 20)?.personId).toBe('front')
  })

  // Given the card stage's radius rule
  // When a point lies 33 px, then 35 px from a head (outside its box)
  // Then the first hits, the second does not; the nearer head wins between two
  test('card: within 34 px of the head', () => {
    expect(CARD_PICK_RADIUS).toBe(34)
    const t = target('a', 0, 0, 0, { x: 10, y: 10 })
    expect(pick([t], 10 + 33, 10, CARD_PICK_RADIUS)?.personId).toBe('a')
    expect(pick([t], 10 + 35, 10, CARD_PICK_RADIUS)).toBeNull()
    const u = target('b', 40, 0, 0, { x: 50, y: 10 })
    expect(pick([t, u], 35, 10, CARD_PICK_RADIUS)?.personId).toBe('b')
  })
})

describe('living stage targets', () => {
  // Given Le cercle with Anna and Ben, posed at some time
  // When the stage's targets are read
  // Then there is one per cast member, each head point picks that member
  test('one target per drawn cast member, each head picks its own', () => {
    const view = createLivingStage({ scenario: danceCircle, seed: 'fest', ambiance: 'during', castHere: true, cast: [ANNA, BEN] })
    view.layout(SIZE)
    view.pose(3.2)
    const targets = view.targets()
    expect(targets.map((t) => t.personId).sort()).toEqual([ANNA.personId, BEN.personId])
    for (const t of targets) expect(pick(targets, t.head.x, t.head.y)?.personId).toBe(t.personId)
    view.dispose()
  })

  // Given a decor-only stage and a stage nobody comes to
  // When their targets are read
  // Then there are none
  test('no cast, no target', () => {
    const decor = createLivingStage({ scenario: danceCircle, seed: 'fest', ambiance: 'during', castHere: false, cast: [ANNA] })
    decor.layout(SIZE)
    expect(decor.targets()).toEqual([])
    const empty = createLivingStage({ scenario: danceCircle, seed: 'fest', ambiance: 'during', castHere: true, cast: [] })
    empty.layout(SIZE)
    expect(empty.targets()).toEqual([])
  })
})
