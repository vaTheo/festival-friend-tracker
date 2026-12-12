import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { SCENE_HAIR, SCENE_PANTS, SCENE_SKIN } from '@/domain/golden-hour'
import type { CastMember } from '@/domain/scene-people'
import { CHARACTER_SCALE, createCharacter } from '@/features/scenes/engine/characters'

// 006 T103: the spike's character wrapper merged into engine/characters.ts. Looks (skin, hair,
// pants) are seeded by person id, so two friends in the same shirt colour still differ and a friend
// looks the same in every scene (spec edge case, research R4). 007 T145: the seeded accessories are
// gone; a character wears the outfit of its cast look key, nothing else (FR-012).

const RED = '#DC2626'
const member = (personId: string, colour = RED, look = `${colour}|none`): CastMember => ({ personId, colour, name: personId, look })

/** Colours of every toon material under the root, in graph order: the character's whole look. */
function looksOf(root: THREE.Object3D): string {
  const colours: string[] = []
  root.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshToonMaterial) colours.push(node.material.color.getHexString())
  })
  return colours.join(',')
}

describe('createCharacter', () => {
  // Given a person
  // When a character is made for them
  // Then it carries their id, index and exact shirt colour, at the stage's character scale
  test('identity, shirt and scale', () => {
    const c = createCharacter(member('p1'), 3)
    expect([c.id, c.index, c.colour]).toEqual(['p1', 3, RED])
    expect(c.root.name).toBe('character')
    expect(c.root.scale.x).toBe(CHARACTER_SCALE)
    expect(c.root.rotation.order).toBe('YXZ')
    const torso = c.body.children.find((child) => child instanceof THREE.Mesh)
    expect(torso instanceof THREE.Mesh && torso.material instanceof THREE.MeshToonMaterial && '#' + torso.material.color.getHexString().toUpperCase()).toBe(RED)
  })

  // Given the same person made twice, at another index
  // When their looks are compared
  // Then they are identical: looks follow the person, not the place in the cast
  test('same person, same looks', () => {
    expect(looksOf(createCharacter(member('p1'), 0).root)).toBe(looksOf(createCharacter(member('p1'), 7).root))
    expect(looksOf(createCharacter(member('p1'), 0, { leaver: true }).root)).toBe(looksOf(createCharacter(member('p1'), 0).root))
  })

  // Given twelve people who all wear the same shirt colour
  // When their characters are made
  // Then their looks differ (seeded by id), and skin, hair and pants come from the scene palettes
  test('same colour, different people, different looks', () => {
    const characters = Array.from({ length: 12 }, (_, i) => createCharacter(member(`person-${i}`), i))
    expect(new Set(characters.map((c) => looksOf(c.root))).size).toBeGreaterThanOrEqual(10)
    const hex = (list: readonly string[]) => list.map((s) => s.slice(1).toLowerCase())
    for (const c of characters) {
      const [skin, hair] = looksOf(c.head).split(',')
      expect(hex(SCENE_SKIN)).toContain(skin)
      expect(hex(SCENE_HAIR)).toContain(hair)
      expect(hex(SCENE_PANTS)).toContain(looksOf(c.legL))
    }
  })

  // Given a leaver
  // When made
  // Then it is marked so it is never picked
  test('options: leaver', () => {
    expect(createCharacter(member('p2'), 0, { leaver: true }).root.userData.leaver).toBe(true)
    expect(createCharacter(member('p2'), 0).root.userData.leaver).toBeUndefined()
  })

  // Given 60 people who never saved an outfit (FR-012, SC-007)
  // When their characters are made
  // Then each is plain: head, hair and face on the head, torso, head and arms on the body, nothing
  // else (no crown, bandana, top hat or fringe), no item, the shirt in the person's colour
  test('no outfit: plain character, no seeded accessory', () => {
    for (let i = 0; i < 60; i++) {
      const c = createCharacter(member(`friend-${i}`), i)
      expect(c.head.children).toHaveLength(4)
      expect(c.body.children).toHaveLength(4)
      expect(c.wear).toBeNull()
    }
  })

  // Given a cast member whose look key is topless with an elf hat
  // When the character is made
  // Then it wears that item and a skin-tone torso; Character.colour stays the person's (FR-013)
  test('the cast look key dresses the character', () => {
    const c = createCharacter(member('p4', RED, 'bare|elf-hat'), 0)
    expect(c.wear?.key).toBe('elf-hat')
    expect(c.colour).toBe(RED)
    const [skin] = looksOf(c.head).split(',')
    const torso = c.body.children.find((child) => child instanceof THREE.Mesh)
    expect(torso instanceof THREE.Mesh && torso.material instanceof THREE.MeshToonMaterial && torso.material.color.getHexString()).toBe(skin)
  })
})

describe('pose helpers', () => {
  // Given a character posed in many ways
  // When rest() is called
  // Then the pose is neutral again, while place and facing stay
  test('rest undoes every pose but keeps place and facing', () => {
    const c = createCharacter(member('p3'), 0)
    c.place(1.2, -0.4).face(0.8)
    c.hop(0.5).lean(0.3).tilt(0.2).wave(1.3, 'L').walk(1).lieDown().sit()
    c.rest()
    expect(c.root.position.toArray()).toEqual([1.2, 0, -0.4])
    expect(c.root.rotation.y).toBe(0.8)
    expect([c.root.rotation.x, c.root.rotation.z, c.root.visible]).toEqual([0, 0, true])
    for (const part of ['body', 'head', 'armL', 'armR', 'legL', 'legR'] as const) {
      expect(c[part].rotation.toArray()).toEqual(createCharacter(member('p3'), 0)[part].rotation.toArray())
      expect(c[part].position.toArray()).toEqual(createCharacter(member('p3'), 0)[part].position.toArray())
    }
  })

  // Given a hop at its middle and at its ends
  // When posed
  // Then the character is up at u = 0.5 and on the ground at 0 and 1
  test('hop lifts at the middle only', () => {
    const c = createCharacter(member('p4'), 0)
    expect(c.rest().hop(0).root.position.y).toBeCloseTo(0)
    expect(c.rest().hop(1).root.position.y).toBeCloseTo(0)
    expect(c.rest().hop(0.5, 0.5).root.position.y).toBeCloseTo(0.5)
  })

  // Given a ball held in the right hand
  // When the arm moves
  // Then the ball follows the hand, and faceTowards turns the body towards the point
  test('hold and face', () => {
    const c = createCharacter(member('p5'), 0)
    const ball = c.hold(new THREE.Object3D(), 'R')
    const hand = new THREE.Vector3()
    const at = new THREE.Vector3()
    c.root.updateMatrixWorld(true)
    c.handWorld('R', hand)
    ball.getWorldPosition(at)
    expect(at.distanceTo(hand)).toBeCloseTo(0)
    c.place(0, 0).faceTowards(1, 0)
    expect(c.root.rotation.y).toBeCloseTo(Math.PI / 2)
    c.faceTowards(1, 0, 0.5)
    expect(c.root.rotation.y).toBeCloseTo(Math.PI / 4)
  })
})
