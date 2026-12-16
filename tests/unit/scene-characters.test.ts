import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { INK, SCENE_HAIR, SCENE_HAIR_CHOICES, SCENE_PANTS, SCENE_SKIN, WHITE } from '@/domain/golden-hour'
import { HAIR_NAMES, defaultHair, defaultSkin } from '@/domain/outfit'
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
    expect([c.id, c.index]).toEqual(['p1', 3])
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
      // Head, hair, awake face, blush and the hidden asleep face (2026-12-15).
      expect(c.head.children).toHaveLength(5)
      expect(c.body.children).toHaveLength(4)
      expect(c.wear).toBeNull()
    }
  })

  // Given a cast member whose look key is topless with an elf hat
  // When the character is made
  // Then it wears that item and a skin-tone torso (FR-013)
  test('the cast look key dresses the character', () => {
    const c = createCharacter(member('p4', RED, 'bare|elf-hat'), 0)
    expect(c.wear?.key).toBe('elf-hat')
    const [skin] = looksOf(c.head).split(',')
    const torso = c.body.children.find((child) => child instanceof THREE.Mesh)
    expect(torso instanceof THREE.Mesh && torso.material instanceof THREE.MeshToonMaterial && torso.material.color.getHexString()).toBe(skin)
  })
})

interface Point {
  x: number
  y: number
  z: number
  hex: string
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

/** Every face vertex with the colour it is drawn in (material colour times vertex colour). */
function facePoints(face: THREE.Mesh): Point[] {
  const position = face.geometry.getAttribute('position')
  const colour = face.geometry.getAttribute('color')
  const base = (face.material as THREE.MeshBasicMaterial).color
  const points: Point[] = []
  for (let i = 0; i < position.count; i++) {
    const c = colour ? new THREE.Color().setRGB(colour.getX(i), colour.getY(i), colour.getZ(i)).multiply(base) : base.clone()
    points.push({ x: position.getX(i), y: position.getY(i), z: position.getZ(i), hex: '#' + c.getHexString().toUpperCase() })
  }
  return points
}

describe('chosen skin (012)', () => {
  const DEEPEST = SCENE_SKIN[SCENE_SKIN.length - 1]
  const hexOf = (node: THREE.Object3D | undefined) =>
    node instanceof THREE.Mesh && node.material instanceof THREE.MeshToonMaterial ? '#' + node.material.color.getHexString().toUpperCase() : null
  const handOf = (arm: THREE.Object3D) => arm.children.filter((n) => n instanceof THREE.Mesh)[1]
  const faceOf = (c: ReturnType<typeof createCharacter>) => {
    const face = c.head.children.find((n) => n instanceof THREE.Mesh && n.material instanceof THREE.MeshBasicMaterial && !n.material.transparent)
    if (!(face instanceof THREE.Mesh)) throw new Error('no face')
    return face
  }

  // Given a member whose look carries the deepest tone, topless
  // When the character is made
  // Then head, both hands and the torso wear that tone; hair and legs are those of the unchosen same id
  test('the look key skin dresses head, hands and bare torso; hair and pants keep their draw', () => {
    const chosen = createCharacter(member('skin-1', RED, `bare|none|${DEEPEST}`), 0)
    const seeded = createCharacter(member('skin-1', RED, 'bare|none'), 0)
    const torso = chosen.body.children.find((child) => child instanceof THREE.Mesh)
    expect([hexOf(chosen.head.children[0]), hexOf(handOf(chosen.armL)), hexOf(handOf(chosen.armR)), hexOf(torso)]).toEqual([DEEPEST, DEEPEST, DEEPEST, DEEPEST])
    expect(hexOf(chosen.head.children[1])).toBe(hexOf(seeded.head.children[1]))
    expect(looksOf(chosen.legL)).toBe(looksOf(seeded.legL))
    expect(looksOf(chosen.legR)).toBe(looksOf(seeded.legR))
  })

  // Given 50 people with no chosen skin
  // When their characters are made
  // Then each head is in the seeded default tone (same stream as the picker's preview)
  test('no chosen skin: the head is the seeded default', () => {
    for (let i = 0; i < 50; i++) {
      const id = `seeded-${i}`
      expect(hexOf(createCharacter(member(id), 0).head.children[0])).toBe(defaultSkin(id))
    }
  })

  // Given a character in each of the eight tones (owner decision 2026-12-14: one face for everyone)
  // When its face is read, vertex by vertex
  // Then eyes and smile are ink whatever the skin, from one shared material
  test('one face for every skin: eyes and smile in ink, one shared material', () => {
    const faces = SCENE_SKIN.map((tone, i) => faceOf(createCharacter(member(`face-${i}`, RED, `${RED}|none|${tone}`), 0)))
    for (const face of faces) {
      expect(face.material).toBe(faces[0].material)
      expect(face.geometry).toBe(faces[0].geometry)
    }
    const ink = facePoints(faces[0]).filter((p) => p.hex === INK)
    expect(ink.some((p) => p.y < -0.04)).toBe(true) // the smile
    expect(ink.some((p) => p.x < -0.05) && ink.some((p) => p.x > 0.05)).toBe(true) // both eyes
    expect(new Set(facePoints(faces[0]).map((p) => p.hex))).toEqual(new Set([INK, WHITE]))
  })

  // Given any character (seeded or chosen skin)
  // When its face is read
  // Then each eye carries one small white catchlight, on the same side, in front of the ink
  test('two catchlights, one per eye, same side, in front of the eye', () => {
    for (const c of [createCharacter(member('light-1'), 0), createCharacter(member('deep-1', RED, `${RED}|none|${DEEPEST}`), 0)]) {
      const points = facePoints(faceOf(c))
      const eyes = [-1, 1].map((side) => points.filter((p) => p.hex === INK && p.y > -0.035 && Math.sign(p.x) === side))
      const lights = [-1, 1].map((side) => points.filter((p) => p.hex === WHITE && Math.sign(p.x) === side))
      const centre = (ps: Point[]) => ({ x: mean(ps.map((p) => p.x)), y: mean(ps.map((p) => p.y)) })
      const offsets = eyes.map((eye, k) => {
        expect(lights[k].length).toBeGreaterThan(0)
        const e = centre(eye)
        const l = centre(lights[k])
        const eyeSize = Math.max(...eye.map((p) => p.x)) - Math.min(...eye.map((p) => p.x))
        const lightSize = Math.max(...lights[k].map((p) => p.x)) - Math.min(...lights[k].map((p) => p.x))
        expect(lightSize).toBeLessThan(eyeSize * 0.4)
        expect(Math.min(...lights[k].map((p) => p.z))).toBeGreaterThan(Math.max(...eye.map((p) => p.z)))
        expect(l.y).toBeGreaterThan(e.y)
        return l.x - e.x
      })
      expect(Math.sign(offsets[0])).toBe(Math.sign(offsets[1]))
      expect(offsets[0]).not.toBe(0)
    }
  })
})

describe('chosen hair (018)', () => {
  const BLEU = SCENE_HAIR_CHOICES[HAIR_NAMES.indexOf('Bleu')]
  const ROSE = SCENE_HAIR_CHOICES[HAIR_NAMES.indexOf('Rose')]
  const hexOf = (node: THREE.Object3D | undefined) =>
    node instanceof THREE.Mesh && node.material instanceof THREE.MeshToonMaterial ? '#' + node.material.color.getHexString().toUpperCase() : null
  const hairOfChar = (c: ReturnType<typeof createCharacter>) => hexOf(c.head.getObjectByName('hair')!)

  // Given a member whose look carries Bleu hair and no chosen skin
  // When the character is made
  // Then the hair is Bleu; head, hands and legs are those of the unchosen same id
  test('the look key hair dresses the hair; skin and pants keep their draw', () => {
    const chosen = createCharacter(member('hair-1', RED, `bare|none||${BLEU}`), 0)
    const seeded = createCharacter(member('hair-1', RED, 'bare|none'), 0)
    expect(hairOfChar(chosen)).toBe(BLEU)
    expect(hexOf(chosen.head.children[0])).toBe(hexOf(seeded.head.children[0]))
    expect(looksOf(chosen.armL)).toBe(looksOf(seeded.armL))
    expect(looksOf(chosen.armR)).toBe(looksOf(seeded.armR))
    expect(looksOf(chosen.legL)).toBe(looksOf(seeded.legL))
    expect(looksOf(chosen.legR)).toBe(looksOf(seeded.legR))
  })

  // Given a member whose look carries both a skin tone and Rose hair
  // When the character is made
  // Then the head wears the tone and the hair is Rose
  test('skin and hair chosen together', () => {
    const c = createCharacter(member('hair-2', RED, `bare|none|${SCENE_SKIN[7]}|${ROSE}`), 0)
    expect(hexOf(c.head.children[0])).toBe(SCENE_SKIN[7])
    expect(hairOfChar(c)).toBe(ROSE)
  })

  // Given 50 people with no chosen hair
  // When their characters are made
  // Then each hair mesh is in defaultHair(id), the picker's seeded colour
  test('no chosen hair: the hair mesh is defaultHair(id)', () => {
    for (let i = 0; i < 50; i++) {
      const id = `seeded-${i}`
      expect(hairOfChar(createCharacter(member(id), 0))).toBe(defaultHair(id))
    }
  })
})

describe('asleep face (owner, 2026-12-15)', () => {
  const shownFaces = (c: ReturnType<typeof createCharacter>) =>
    c.head.children.filter((n): n is THREE.Mesh => n instanceof THREE.Mesh && n.visible && n.material instanceof THREE.MeshBasicMaterial && !n.material.transparent)

  // Given a character with its eyes closed
  // When its shown face is read
  // Then there is one face, both eyes are thin ink arcs curving down (no round eye), and no white catchlight
  test('closed eyes: thin arcs curving down, no catchlight', () => {
    const c = createCharacter(member('sleepy-1'), 0).eyesClosed()
    const faces = shownFaces(c)
    expect(faces).toHaveLength(1)
    const points = facePoints(faces[0])
    expect(points.some((p) => p.hex === WHITE)).toBe(false)
    for (const side of [-1, 1]) {
      const eye = points.filter((p) => p.y > -0.035 && Math.sign(p.x) === side)
      expect(eye.length).toBeGreaterThan(0)
      const height = Math.max(...eye.map((p) => p.y)) - Math.min(...eye.map((p) => p.y))
      const width = Math.max(...eye.map((p) => p.x)) - Math.min(...eye.map((p) => p.x))
      // An open eye is a round dot (height about its width); a closed one a flat arc.
      expect(height).toBeLessThan(width * 0.75)
      // Curving down: the arc's ends are higher than its middle.
      const middle = eye.filter((p) => Math.abs(p.x - side * 0.075) < 0.006)
      const ends = eye.filter((p) => Math.abs(p.x - side * 0.075) > 0.025)
      expect(mean(ends.map((p) => p.y))).toBeGreaterThan(mean(middle.map((p) => p.y)))
    }
    expect(points.some((p) => p.hex === INK && p.y < -0.04)).toBe(true) // the smile stays
  })

  // Given a character whose eyes were closed in one frame
  // When rest() runs for the next frame
  // Then it shows the awake face again (catchlights back), and an unposed character never sleeps
  test('rest opens the eyes again', () => {
    const c = createCharacter(member('sleepy-2'), 0)
    const awake = shownFaces(c)
    expect(awake).toHaveLength(1)
    expect(facePoints(awake[0]).some((p) => p.hex === WHITE)).toBe(true)
    c.eyesClosed().rest()
    expect(shownFaces(c)).toEqual(awake)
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
