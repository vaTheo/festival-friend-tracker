import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { OUTFIT_ITEM_COLOURS, SCENE_SKIN } from '@/domain/golden-hour'
import { defaultSkin, ITEMS, type ItemKey, type ItemPlace } from '@/domain/outfit'
import type { CastMember } from '@/domain/scene-people'
import { createCharacter } from '@/features/scenes/engine/characters'
import { wear, type WornItem } from '@/features/scenes/engine/outfits'
import type { Character } from '@/features/scenes/engine/scenario'

// 007 T143: the 18 items hang on body anchors (research R9-R11), so every pose moves them for free.
// The engine pass that hides, swaps and animates them (`dress`) is T144.

const member = (personId: string, colour = '#2563EB'): CastMember => ({ personId, colour, name: personId, look: `${colour}|none` })

function dressed(key: ItemKey | 'none', glow = false): { c: Character; worn: WornItem | null } {
  const c = createCharacter(member(`wearer-${key}`), 0)
  const grips = { L: c.armL.getObjectByName('grip-L')!, R: c.armR.getObjectByName('grip-R')! }
  return { c, worn: wear({ head: c.head, body: c.body, armL: c.armL, armR: c.armR, grips }, key, glow) }
}

function meshesOf(node: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = []
  node.traverse((n) => {
    if (n instanceof THREE.Mesh) found.push(n)
  })
  return found
}

/** The body part each place hangs on (research R9 table). */
function parentsOf(c: Character, place: ItemPlace): THREE.Object3D[] {
  const grips = [c.armL.getObjectByName('grip-L')!, c.armR.getObjectByName('grip-R')!]
  return {
    head: [c.head],
    face: [c.head],
    hand: [...grips, c.body],
    hands: [...grips, c.body],
    back: [c.body],
    waist: [c.body],
    wrists: [c.armL, c.armR],
  }[place]
}

/** A node's position in its parent's frame, read through world matrices (what the renderer sees). */
function inParent(node: THREE.Object3D): THREE.Vector3 {
  node.parent!.updateWorldMatrix(true, false)
  const at = node.getWorldPosition(new THREE.Vector3())
  return node.parent!.worldToLocal(at)
}

const POSES: readonly ((c: Character) => void)[] = [
  (c) => c.bounce(0.7),
  (c) => c.walk(1.3).lean(0.3),
  (c) => c.armsUp(1).tilt(0.25),
  (c) => c.lieDown(),
  (c) => c.hop(0.5).wave(0.4, 'L'),
  (c) => c.clap(0.2).squash(0.1),
]

const linear = new Set(Object.values(OUTFIT_ITEM_COLOURS).map((hex) => new THREE.Color(hex).getHexString()))

describe('outfit items (FR-003, FR-009)', () => {
  // Given each of the 18 items of the catalogue
  // When a character wears it
  // Then every copy hangs on the part of the item's place, named and tagged as an outfit item
  test.each(ITEMS.map((i) => i.key))('%s hangs on its body place', (key) => {
    const { c, worn } = dressed(key)
    const place = ITEMS.find((i) => i.key === key)!.place
    expect(worn).not.toBeNull()
    expect(worn!.key).toBe(key)
    expect(worn!.copies.length).toBeGreaterThan(0)
    for (const { node } of worn!.copies) {
      expect(parentsOf(c, place)).toContain(node.parent)
      expect(node.name).toBe(`outfit-${key}`)
      for (const m of meshesOf(node)) expect(m.userData.outfit).toBe(key)
    }
  })

  // Given each item worn
  // When its meshes are counted
  // Then each copy has 1 to 3 meshes and the whole item at most 6 (cost guard, research R19)
  test.each(ITEMS.map((i) => i.key))('%s stays within its mesh budget', (key) => {
    const { worn } = dressed(key)
    for (const { node } of worn!.copies) expect(meshesOf(node).length).toBeGreaterThanOrEqual(1)
    for (const { node } of worn!.copies) expect(meshesOf(node).length).toBeLessThanOrEqual(3)
    expect(worn!.copies.flatMap(({ node }) => meshesOf(node)).length).toBeLessThanOrEqual(6)
  })

  // Given each item worn
  // When the character takes sample poses
  // Then every copy keeps its offset to the part it hangs on, and moves in the world with it
  test.each(ITEMS.map((i) => i.key))('%s follows its anchor in every pose', (key) => {
    const { c, worn } = dressed(key)
    c.place(0.4, -0.2).face(0.6)
    c.root.updateMatrixWorld(true)
    const rest = worn!.copies.map(({ node }) => inParent(node))
    const restWorld = worn!.copies.map(({ node }) => node.getWorldPosition(new THREE.Vector3()))
    let moved = false
    for (const pose of POSES) {
      c.rest()
      pose(c)
      c.root.updateMatrixWorld(true)
      worn!.copies.forEach(({ node }, i) => {
        expect(inParent(node).distanceTo(rest[i])).toBeLessThan(1e-6)
        if (node.getWorldPosition(new THREE.Vector3()).distanceTo(restWorld[i]) > 0.01) moved = true
      })
    }
    expect(moved).toBe(true)
  })

  // Given the head items
  // When their box is read in the head's frame
  // Then none rises more than 0.36 above the head centre (bar band, research R15)
  test('head items stay low', () => {
    for (const { key } of ITEMS.filter((i) => i.place === 'head' || i.place === 'face')) {
      const { c, worn } = dressed(key)
      c.root.updateMatrixWorld(true)
      const box = new THREE.Box3()
      for (const { node } of worn!.copies) box.expandByObject(node, true)
      // At rest the head is unrotated and unscaled inside the root: world height / scale = head units.
      const top = (box.max.y - c.head.getWorldPosition(new THREE.Vector3()).y) / c.root.scale.y
      // 015 owner: longer star points; the R15 squash keeps it out of the bar band.
      expect(top, key).toBeLessThanOrEqual((key === 'star-beanie' ? 0.6 : 0.36) + 1e-6)
    }
  })

  // Given every item geometry
  // When its vertex colours are read
  // Then each is one of OUTFIT_ITEM_COLOURS, stored linear as three reads them
  test('items are painted only with OUTFIT_ITEM_COLOURS', () => {
    for (const { key } of ITEMS) {
      const { worn } = dressed(key)
      for (const m of worn!.copies.flatMap(({ node }) => meshesOf(node))) {
        const colour = m.geometry.getAttribute('color')
        expect(colour, key).toBeDefined()
        const seen = new Set<string>()
        for (let i = 0; i < colour.count; i++) seen.add(new THREE.Color(colour.getX(i), colour.getY(i), colour.getZ(i)).getHexString())
        for (const hex of seen) expect(linear, `${key} #${hex}`).toContain(hex)
      }
    }
  })

  // Given two characters wearing the same item
  // When their meshes are compared
  // Then they share geometries and materials (one batch slot kind per piece, research R10)
  test('wearers share geometries and materials', () => {
    for (const { key } of ITEMS) {
      const a = dressed(key).worn!.copies.flatMap(({ node }) => meshesOf(node))
      const b = createCharacter(member('other'), 1)
      const grips = { L: b.armL.getObjectByName('grip-L')!, R: b.armR.getObjectByName('grip-R')! }
      const other = wear({ head: b.head, body: b.body, armL: b.armL, armR: b.armR, grips }, key)!.copies.flatMap(({ node }) => meshesOf(node))
      expect(other.map((m) => m.geometry)).toEqual(a.map((m) => m.geometry))
      expect(other.map((m) => m.material)).toEqual(a.map((m) => m.material))
    }
  })

  // Given a hand item
  // When worn
  // Then it has held copies and one socket copy on the body; at first a one-hand item shows in the left hand only
  test('hand items have held and socket copies', () => {
    const roles = (key: ItemKey) => dressed(key).worn!.copies.map(({ role }) => role)
    expect(roles('totem')).toEqual(['L', 'R', 'socket'])
    expect(roles('chai')).toEqual(['L', 'R', 'socket'])
    expect(roles('poi')).toEqual(['L', 'R', 'socket'])
    expect(roles('didgeridoo')).toEqual(['L', 'socket', 'play'])
    const shown = (key: ItemKey) => dressed(key).worn!.copies.filter(({ node }) => node.visible).map(({ role }) => role)
    expect(shown('totem')).toEqual(['L'])
    expect(shown('chai')).toEqual(['L'])
    expect(shown('poi')).toEqual(['L', 'R'])
    expect(shown('didgeridoo')).toEqual(['L'])
    expect(roles('glow-bracelets')).toEqual(['worn', 'worn'])
  })

  // Given the glowing pieces (LED ears, bracelets, poi ball)
  // When built for the day and for "after"
  // Then the LED and the bracelets are lit by day and unlit in "after"; the poi ball is always unlit
  test('glow pieces are unlit in "after"', () => {
    const unlit = (key: ItemKey, glow: boolean) =>
      dressed(key, glow).worn!.copies.flatMap(({ node }) => meshesOf(node)).filter((m) => m.material instanceof THREE.MeshBasicMaterial).length
    expect(unlit('led-cat-ears', false)).toBe(0)
    expect(unlit('led-cat-ears', true)).toBe(1)
    expect(unlit('glow-bracelets', false)).toBe(0)
    expect(unlit('glow-bracelets', true)).toBe(2)
    expect(unlit('poi', false)).toBe(3)
    expect(unlit('elf-hat', true)).toBe(0)
  })

  // Given "Rien" or an item this version does not know
  // When worn
  // Then nothing is added to the character
  test('no item, nothing added', () => {
    const plain = meshesOf(createCharacter(member('wearer-none'), 0).root).length
    const { c, worn } = dressed('none')
    expect(worn).toBeNull()
    expect(meshesOf(c.root).length).toBe(plain)
  })
})

describe('shirt (FR-002, research R11)', () => {
  const colourOf = (m: THREE.Object3D) => '#' + ((m as THREE.Mesh).material as THREE.MeshToonMaterial).color.getHexString().toUpperCase()
  const torsoOf = (c: Character) => c.body.children.find((n) => n instanceof THREE.Mesh)!
  const sleeveOf = (arm: THREE.Object3D) => arm.children.find((n) => n instanceof THREE.Mesh)!

  // Given a forced outfit with a palette shirt and an item
  // When the character is made
  // Then torso and sleeves wear that colour, the item is on
  test('a chosen shirt colour and item', () => {
    const c = createCharacter(member('p1', '#DC2626'), 0, { outfit: { shirt: '#16A34A', item: 'elf-hat', skin: null, hair: null } })
    expect([colourOf(torsoOf(c)), colourOf(sleeveOf(c.armL)), colourOf(sleeveOf(c.armR))]).toEqual(['#16A34A', '#16A34A', '#16A34A'])
    expect(c.head.getObjectByName('outfit-elf-hat')).toBeDefined()
  })

  // Given "Torse nu"
  // When the character is made
  // Then torso and sleeves are in the character's skin tone, nothing else is added
  test('topless torso in the skin tone', () => {
    const c = createCharacter(member('p2'), 0, { outfit: { shirt: null, item: 'none', skin: null, hair: null } })
    const skin = colourOf(c.head.children[0])
    expect(skin).toBe(defaultSkin('p2'))
    expect([colourOf(torsoOf(c)), colourOf(sleeveOf(c.armL)), colourOf(sleeveOf(c.armR))]).toEqual([skin, skin, skin])
    const shirted = createCharacter(member('p2'), 0, { outfit: { shirt: '#2563EB', item: 'none', skin: null, hair: null } })
    expect(meshesOf(c.root).length).toBe(meshesOf(shirted.root).length)
  })

  // Given a forced topless outfit with a chosen skin (012)
  // When the character is made
  // Then head, torso and hands are in that tone, the same parts as with the seeded skin
  test('a chosen skin overrides the seeded one', () => {
    const deep = SCENE_SKIN[6]
    const c = createCharacter(member('p2'), 0, { outfit: { shirt: null, item: 'none', skin: deep, hair: null } })
    const handOf = (arm: THREE.Object3D) => arm.children.filter((n) => n instanceof THREE.Mesh)[1]
    expect([colourOf(c.head.children[0]), colourOf(torsoOf(c)), colourOf(handOf(c.armL)), colourOf(handOf(c.armR))]).toEqual([deep, deep, deep, deep])
    expect(meshesOf(c.root).length).toBe(meshesOf(createCharacter(member('p2'), 0).root).length)
  })

  // Given a forced outfit
  // When the character is made
  // Then it is the plain character plus its item: nothing seeded on top of it (FR-012)
  test('a forced outfit adds only its item', () => {
    for (let i = 0; i < 12; i++) {
      const c = createCharacter(member(`p-${i}`), 0, { outfit: { shirt: '#2563EB', item: 'none', skin: null, hair: null } })
      expect(meshesOf(c.root).length).toBe(meshesOf(createCharacter(member(`p-${i}`), 0).root).length)
    }
  })
})

describe('unicorn backpack seen from the front (011 FR-001..FR-003, FR-007)', () => {
  /** The world box of `node`'s own mesh, read in the body frame (head centre at (0, 0.47, 0), radius 0.2). */
  function inBody(c: Character, node: THREE.Object3D): THREE.Box3 {
    const mesh = node as THREE.Mesh
    mesh.geometry.computeBoundingBox()
    const toBody = c.body.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
    return mesh.geometry.boundingBox!.clone().applyMatrix4(toBody)
  }

  function gap(a: THREE.Box3, b: THREE.Box3): number {
    const axis = (k: 'x' | 'y' | 'z') => Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k])
    return Math.hypot(axis('x'), axis('y'), axis('z'))
  }

  function unicorn() {
    const { c, worn } = dressed('unicorn-backpack')
    c.root.updateMatrixWorld(true)
    const bag = worn!.copies[0].node
    const head = c.root.getObjectByName('outfit-unicorn-backpack-head')
    if (!head) throw new Error('no unicorn head part')
    return { c, bag: inBody(c, bag), head: inBody(c, head) }
  }

  // Given a character wearing the unicorn backpack, at rest
  // When the unicorn head's box is read in the body frame
  // Then it sits beside the character's head above the right shoulder, not behind it, clear of the face and shirt
  test('the unicorn head shows beside the head, above the right shoulder', () => {
    const { c, head } = unicorn()
    const centre = head.getCenter(new THREE.Vector3())
    const headCentre = c.head.position
    expect(centre.z).toBeGreaterThanOrEqual(headCentre.z - 0.05)
    expect(centre.x).toBeGreaterThan(0.15)
    expect(centre.y).toBeGreaterThan(c.armR.position.y)
    expect(centre.y).toBeLessThan(headCentre.y + 0.2)
    // The face and the shirt front lie within |x| <= 0.15: the unicorn hides neither (FR-007).
    expect(head.min.x).toBeGreaterThanOrEqual(0.15)
  })

  // Given the same character
  // When the unicorn head is measured against the character's head (radius 0.2)
  // Then its radius is about a third of it, 0.065 to 0.075
  test('the unicorn head is about a third of the head', () => {
    const { head } = unicorn()
    const radius = (head.max.x - head.min.x) / 2
    expect(radius).toBeGreaterThanOrEqual(0.065)
    expect(radius).toBeLessThanOrEqual(0.075)
  })

  // Given the same character
  // When the unicorn head and the bag are compared
  // Then the head touches the bag (no gap) and sits on its top, not under it
  test('the unicorn head is attached on top of the bag', () => {
    const { bag, head } = unicorn()
    expect(gap(head, bag)).toBeLessThanOrEqual(0.005)
    expect(head.max.y).toBeGreaterThan(bag.max.y)
  })
})

describe('star beanie (015 FR-002, FR-005)', () => {
  /** The three points (one geometry, three cones of the same primitive, left, middle, right) in the beanie's frame. */
  function points() {
    const { c, worn } = dressed('star-beanie')
    c.root.updateMatrixWorld(true)
    const beanie = worn!.copies[0].node
    const tips = c.root.getObjectByName('outfit-star-beanie-points') as THREE.Mesh | undefined
    if (!tips) throw new Error('no star points part')
    beanie.geometry.computeBoundingBox()
    const position = tips.geometry.getAttribute('position')
    expect(position.count % 3).toBe(0)
    const per = position.count / 3
    const cones = [0, 1, 2].map((k) => {
      const apex = new THREE.Vector3(0, -Infinity, 0)
      const centre = new THREE.Vector3()
      const p = new THREE.Vector3()
      for (let i = k * per; i < (k + 1) * per; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(tips.matrix)
        centre.add(p)
        if (p.y > apex.y) apex.copy(p)
      }
      centre.divideScalar(per)
      // The cone's lean from the beanie's up axis, signed: < 0 towards -x, > 0 towards +x.
      const axis = apex.clone().sub(centre).normalize()
      // Length along the axis, and base radius (the farthest vertex from the axis).
      let low = Infinity
      let radius = 0
      for (let i = k * per; i < (k + 1) * per; i++) {
        const d = p.fromBufferAttribute(position, i).applyMatrix4(tips.matrix).sub(apex)
        const along = d.dot(axis)
        low = Math.min(low, along)
        radius = Math.max(radius, d.sub(axis.clone().multiplyScalar(along)).length())
      }
      return { apex, lean: Math.atan2(axis.x, axis.y), length: -low, radius }
    })
    return { c, beanie: beanie.geometry.boundingBox!, cones }
  }

  // Given a character wearing the star beanie, at rest
  // When the beanie's box is read in the head's frame
  // Then it sits snugly over the hair (radius 0.212): no wider than a beanie, its brim around the head
  test('the beanie sits snugly on the head', () => {
    const { beanie } = points()
    expect(beanie.max.x).toBeGreaterThanOrEqual(0.212)
    expect(beanie.max.x).toBeLessThanOrEqual(0.26)
    expect(beanie.min.x).toBeLessThanOrEqual(-0.212)
  })

  // When the three points are read in the beanie's frame
  // Then they rise above the beanie top: the middle one upright, the two others leaning outwards on each side
  test('three points above the beanie: the middle upright, the sides leaning out', () => {
    const { beanie, cones } = points()
    const [left, middle, right] = cones
    for (const cone of cones) expect(cone.apex.y).toBeGreaterThan(beanie.max.y)
    expect(Math.abs(middle.lean)).toBeLessThan(0.05)
    // Owner feedback: 4× the first lengths (0.11, 0.13), then a third less, wide apart (about ±0.95 rad), thick enough to read as a star in a calendar row.
    expect(left.lean).toBeLessThan(-0.85)
    expect(left.lean).toBeGreaterThan(-1.05)
    expect(right.lean).toBeGreaterThan(0.85)
    expect(right.lean).toBeLessThan(1.05)
    expect(right.apex.x - left.apex.x).toBeGreaterThan(0.4)
    for (const side of [left, right]) expect(side.length).toBeCloseTo(0.29, 2)
    expect(middle.length).toBeCloseTo(0.35, 2)
    for (const cone of cones) expect(cone.radius).toBeGreaterThanOrEqual(0.055)
    expect(left.apex.x).toBeLessThan(middle.apex.x)
    expect(right.apex.x).toBeGreaterThan(middle.apex.x)
    expect(middle.apex.y).toBeGreaterThan(Math.max(left.apex.y, right.apex.y))
  })

  // When the dome's triangles are read from its bottom edge up (the brim ring left out)
  // Then they start white, never get darker going up (white, sand, glow, sun) and end in the item yellow
  test('the dome turns from white to yellow going up, never darker', () => {
    const { worn } = dressed('star-beanie')
    const g = worn!.copies[0].node.geometry
    const position = g.getAttribute('position')
    const colour = g.getAttribute('color')
    const steps = [OUTFIT_ITEM_COLOURS.white, OUTFIT_ITEM_COLOURS.sand, OUTFIT_ITEM_COLOURS.glow, OUTFIT_ITEM_COLOURS.sun].map((hex) => new THREE.Color(hex).getHexString())
    // The dome is the half ellipsoid centred 0.05 under the anchor, 0.218 wide and 0.16 high; the ring is off it.
    const onDome = (i: number) => {
      const y = position.getY(i) + 0.05
      return y >= -1e-6 && Math.abs((position.getX(i) / 0.218) ** 2 + (y / 0.16) ** 2 + (position.getZ(i) / 0.218) ** 2 - 1) < 1e-3
    }
    const dome: { y: number; step: number }[] = []
    for (let t = 0; t < position.count; t += 3) {
      if (![t, t + 1, t + 2].every(onDome)) continue
      const hex = new THREE.Color(colour.getX(t), colour.getY(t), colour.getZ(t)).getHexString()
      dome.push({ y: position.getY(t) + position.getY(t + 1) + position.getY(t + 2), step: steps.indexOf(hex) })
    }
    expect(dome.length).toBeGreaterThan(100)
    dome.sort((a, b) => a.y - b.y)
    expect(dome.every(({ step }) => step >= 0)).toBe(true)
    expect(dome[0].step).toBe(0)
    expect(dome.at(-1)!.step).toBe(steps.length - 1)
    for (let k = 1; k < dome.length; k++) expect(dome[k].step).toBeGreaterThanOrEqual(dome[k - 1].step)
  })
})
