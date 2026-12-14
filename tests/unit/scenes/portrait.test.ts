import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { ITEM_KEYS } from '@/domain/outfit'
import type { CastMember } from '@/domain/scene-people'
import { isSceneKey, SCENE_KEYS } from '@/domain/scene-pick'
import { createLivingStage, type LivingStage } from '@/features/scenes/engine/living-stage'
import { portrait, PORTRAIT_ZOOM, TURN_S } from '@/features/scenes/engine/portrait'
import { STILL_TIME, type Character, type Scenario } from '@/features/scenes/engine/scenario'

// 007 T146 (research R22): the picker preview's own scenario. One character centred, slight
// three-quarter view, gentle sway, zoomed ×1.6 through `Scenario.zoom`; when the look lands on a back
// item (wings, unicorn backpack) it turns its back for about 1.2 s. Never a festival scene.

const SIZE = { width: 320, height: 220, freeHeight: 220 }
const ANNA: CastMember = { personId: 'p-anna', colour: '#DC2626', name: 'Anna', look: '#DC2626|none' }
const look = (item: string, shirt = '#DC2626'): CastMember => ({ ...ANNA, look: `${shirt}|${item}` })

function preview(cast: readonly CastMember[] = [ANNA], scenario: Scenario = portrait): LivingStage {
  const living = createLivingStage({ scenario, seed: 'outfit-preview', ambiance: 'during', castHere: true, cast })
  living.layout(SIZE)
  return living
}

/** Yaw of the only character after a pose at `time`, in (-π, π]. */
function yawAt(living: LivingStage, time: number): number {
  living.pose(time)
  return living.characters[0].root.rotation.y
}

const facesAway = (yaw: number) => Math.cos(yaw) < -0.9
const threeQuarter = (yaw: number) => yaw > 0.25 && yaw < 0.75

/** Screen box (stage px) of every vertex of the visible meshes of `c` (shadow included), as posed last. */
function screenBox(living: LivingStage, c: Character): { top: number; bottom: number; left: number; right: number } {
  const bounds = living.bounds!
  const box = { top: Infinity, bottom: -Infinity, left: Infinity, right: -Infinity }
  const v = new THREE.Vector3()
  c.root.traverseVisible((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const position = m.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld)
      const p = bounds.project(v.x, v.y, v.z)
      box.top = Math.min(box.top, p.y)
      box.bottom = Math.max(box.bottom, p.y)
      box.left = Math.min(box.left, p.x)
      box.right = Math.max(box.right, p.x)
    }
  })
  return box
}

describe('portrait scenario', () => {
  // Given the festival form's scene list
  // When it is read
  // Then the preview-only portrait is never one of them
  test('is not a festival scene', () => {
    expect(portrait.key).toBe('portrait')
    expect(SCENE_KEYS).not.toContain('portrait')
    expect(isSceneKey('portrait')).toBe(false)
  })

  // Given the preview of one person
  // When it is posed
  // Then the character stands in the middle of the stage, in a slight three-quarter view
  test('one character, centred, three-quarter view', () => {
    const living = preview()
    expect(living.characters).toHaveLength(1)
    for (const time of [0, 0.7, 1.9, 4.3]) {
      expect(threeQuarter(yawAt(living, time))).toBe(true)
      const c = living.characters[0]
      expect(c.root.position.x).toBeCloseTo(0, 5)
      const { left, right } = screenBox(living, c)
      expect(Math.abs((left + right) / 2 - SIZE.width / 2)).toBeLessThan(SIZE.width * 0.1)
    }
  })

  // Given the same stage without the zoom
  // When both are posed
  // Then the portrait draws the character PORTRAIT_ZOOM times taller (1.6), whole on the stage
  test('zoom ×1.6: a large character, whole on the stage', () => {
    expect(PORTRAIT_ZOOM).toBe(1.6)
    expect(portrait.zoom).toBe(PORTRAIT_ZOOM)
    const zoomed = preview()
    const plain = preview([ANNA], { ...portrait, zoom: undefined, zoomFor: undefined })
    zoomed.pose(1)
    plain.pose(1)
    const height = (living: LivingStage) => {
      const { top, bottom } = screenBox(living, living.characters[0])
      return bottom - top
    }
    expect(height(zoomed) / height(plain)).toBeCloseTo(PORTRAIT_ZOOM, 1)
    expect(height(zoomed)).toBeGreaterThan(SIZE.height * 0.55)
    for (const item of ITEM_KEYS) {
      const living = preview([look(item)])
      living.pose(1)
      const box = screenBox(living, living.characters[0])
      expect(box.top, item).toBeGreaterThanOrEqual(0)
      expect(box.bottom, item).toBeLessThanOrEqual(SIZE.height)
      expect(box.left, item).toBeGreaterThanOrEqual(0)
      expect(box.right, item).toBeLessThanOrEqual(SIZE.width)
    }
  })

  // Given the preview at two times, and twice at the same time
  // When it is posed
  // Then it sways gently, and a pose depends on the time only
  test('gentle sway, pure in time', () => {
    const living = preview()
    const snapshot = (time: number) => {
      living.pose(time)
      const c = living.characters[0]
      return [c.root.position.y, c.root.rotation.y, c.body.rotation.z, c.head.rotation.z, c.armL.rotation.z]
    }
    const first = snapshot(1)
    expect(snapshot(1.8)).not.toEqual(first)
    expect(snapshot(1)).toEqual(first)
    living.pose(1.8)
    expect(Math.abs(living.characters[0].root.position.y)).toBeLessThan(0.1)
  })

  // Given the "Accessoire" row landing on a back item at scene time 10
  // When the preview is posed after it
  // Then the character shows its back for about TURN_S (1.2 s), then the three-quarter view again
  test.each(['wings', 'unicorn-backpack'])('%s: turns its back for about 1.2 s', (item) => {
    expect(TURN_S).toBeCloseTo(1.2)
    const living = preview()
    living.setCast([look(item)], 10)
    expect(threeQuarter(yawAt(living, 10))).toBe(true)
    expect(facesAway(yawAt(living, 10.6))).toBe(true)
    expect(threeQuarter(yawAt(living, 10 + TURN_S + 0.05))).toBe(true)
    expect(threeQuarter(yawAt(living, 14))).toBe(true)
  })

  // Given a head item, or a new shirt while the wings are already on
  // When the look changes
  // Then nothing new lands on the back: no turn
  test('no turn for an item not worn on the back, nor for a shirt change', () => {
    const hat = preview()
    hat.setCast([look('elf-hat')], 10)
    expect(threeQuarter(yawAt(hat, 10.6))).toBe(true)
    const wings = preview([look('wings')])
    wings.setCast([look('wings', '#2563EB')], 10)
    expect(threeQuarter(yawAt(wings, 10.6))).toBe(true)
  })

  // Given reduced motion (an instant cast change, the frozen picture at STILL_TIME)
  // When the wings land
  // Then the character stands still in its three-quarter view
  test('reduced motion: no turn', () => {
    const instant = preview()
    instant.setCast([look('wings')], 10, true)
    expect(threeQuarter(yawAt(instant, 10.6))).toBe(true)
    const frozen = preview()
    frozen.setCast([look('wings')], 10)
    expect(threeQuarter(yawAt(frozen, STILL_TIME))).toBe(true)
  })

  // Given a turn running when the stage is laid out again (a resize)
  // When it is posed at the same time
  // Then the same instant plays: the turn survives the rebuild
  test('a resize keeps the running turn', () => {
    const living = preview()
    living.setCast([look('wings')], 10)
    living.layout({ width: 280, height: 200, freeHeight: 200 })
    expect(facesAway(yawAt(living, 10.6))).toBe(true)
  })

  // Given more than one person (never in the picker, still safe)
  // When the cast changes
  // Then one character each, side by side around the middle, and the leaver is not drawn
  test('a larger cast stands side by side; a leaver is not drawn', () => {
    const ben: CastMember = { personId: 'p-ben', colour: '#2563EB', name: 'Ben', look: '#2563EB|none' }
    const living = preview([ANNA, ben])
    living.pose(1)
    const [a, b] = living.characters
    expect(a.root.position.x).toBeCloseTo(-b.root.position.x, 5)
    expect(a.root.position.x).not.toBeCloseTo(b.root.position.x, 1)
    living.setCast([ANNA], 2)
    living.pose(2.5)
    expect(living.characters).toHaveLength(1)
    let drawn = 0
    living.live.traverseVisible((o) => {
      if (o.name === 'character') drawn++
    })
    expect(drawn).toBe(1)
  })

  // Given the preview landing on the star beanie, from "Rien" or opened on it (015 owner: "grosse aussi dans le sélecteur")
  // When it is posed over a few seconds of sway, and in the still picture
  // Then the star points are drawn at full size (never shrunk under the top edge), and the whole character stays on the stage
  test('the star beanie shows at full size, the character framed to fit', () => {
    const points = (living: LivingStage) => living.characters[0].root.getObjectByName('outfit-star-beanie-points')!
    const stepped = preview()
    stepped.setCast([look('star-beanie')], 10)
    for (const living of [preview([look('star-beanie')]), stepped]) {
      for (let t = 10; t < 14; t += 0.1) {
        living.pose(t)
        expect(points(living).scale.y, `t ${t}`).toBe(1)
        const box = screenBox(living, living.characters[0])
        expect(box.top).toBeGreaterThanOrEqual(0)
        expect(box.bottom).toBeLessThanOrEqual(SIZE.height)
      }
      living.pose(STILL_TIME)
      expect(points(living).scale.y).toBe(1)
    }
  })

  // Given the preview stepping from the star beanie back to another item
  // When it is posed
  // Then the usual ×1.6 framing comes back (only the star beanie changes it)
  test('other items keep the ×1.6 framing', () => {
    const living = preview([look('star-beanie')])
    living.setCast([look('elf-hat')], 10)
    const plain = preview([look('elf-hat')])
    living.pose(11)
    plain.pose(11)
    const height = (l: LivingStage) => {
      const { top, bottom } = screenBox(l, l.characters[0])
      return bottom - top
    }
    expect(height(living)).toBeCloseTo(height(plain), 3)
  })
})
