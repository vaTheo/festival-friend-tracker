import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { SCENE_SKIES } from '@/domain/golden-hour'
import type { ItemKey } from '@/domain/outfit'
import type { CastMember } from '@/domain/scene-people'
import { createBackground, WATER_Y, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter } from '@/features/scenes/engine/characters'
import { dress, type DressContext } from '@/features/scenes/engine/dress'
import { backpack, cup } from '@/features/scenes/engine/hand-props'
import type { CopyRole } from '@/features/scenes/engine/outfits'
import type { Bounds, Character } from '@/features/scenes/engine/scenario'
import { overBars } from './outfit-checks'

// 007 T144 (research R12-R16): one engine pass, `dress`, runs after each scene's update and decides
// where the worn item is this frame (hand, other hand, socket), keeps the flamingo ring level, fits
// items under the bar band and moves the moving pieces from scene time only.

const member = (personId: string): CastMember => ({ personId, colour: '#2563EB', name: personId, look: '#2563EB|none' })

const WIDE: StageSize = { width: 1190, height: 150, freeHeight: 95 }

function boundsOf(size: StageSize = WIDE): Bounds {
  const background = createBackground(new THREE.Group(), 'river', SCENE_SKIES.camp)
  return makeBounds(background.camera, background.fit(size).near, size)
}

const BOUNDS = boundsOf()

function wearer(item: ItemKey, id = `w-${item}`, glow = false): Character {
  return createCharacter(member(id), 0, { outfit: { shirt: '#16A34A', item, skin: null, hair: null } }, glow).place(0, 0)
}

/** One frame as the living stage runs it: rest, the scene's pose, world matrices, then `dress`. */
function frame(c: Character, time: number, pose: (c: Character) => void = () => {}, ctx: Partial<DressContext> = {}) {
  c.rest()
  pose(c)
  c.root.updateMatrixWorld(true)
  dress(c, { time, bounds: BOUNDS, water: false, ...ctx })
}

/** Roles of the item copies drawn this frame (the copy and its ancestors visible). */
function shown(c: Character): CopyRole[] {
  return (c.wear?.copies ?? []).filter(({ node }) => drawn(node)).map(({ role }) => role)
}

function drawn(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (!n.visible) return false
  return true
}

function copy(c: Character, role: CopyRole): THREE.Object3D {
  const found = c.wear?.copies.find((k) => k.role === role)
  if (!found) throw new Error(`no ${role} copy`)
  return found.node
}

function part(c: Character, name: string): THREE.Object3D {
  const found = c.root.getObjectByName(name)
  if (!found) throw new Error(`no ${name}`)
  return found
}

/** Every local transform of the item's nodes: the same numbers mean the same picture. */
function itemPose(c: Character): number[] {
  const out: number[] = []
  for (const { node } of c.wear?.copies ?? []) {
    node.traverse((n) => out.push(...n.position.toArray(), ...n.quaternion.toArray(), ...n.scale.toArray(), n.visible ? 1 : 0))
  }
  return out
}

/** Top of the visible meshes of the worn item, world y, from each mesh's box (what the scene tests measure). */
function itemTop(c: Character): number {
  const box = new THREE.Box3()
  const piece = new THREE.Box3()
  for (const { node } of c.wear?.copies ?? []) {
    if (!drawn(node)) continue
    node.traverseVisible((n) => {
      if (!(n instanceof THREE.Mesh)) return
      n.geometry.computeBoundingBox()
      box.union(piece.copy(n.geometry.boundingBox!).applyMatrix4(n.matrixWorld))
    })
  }
  return box.max.y
}

describe('busy hands (FR-011, research R12)', () => {
  // Given a character that marked both hands busy
  // When the next frame starts with rest()
  // Then both hands are free again and no item moment is left
  test('rest() clears the busy flags and the moment', () => {
    const c = wearer('chai')
    c.busyHands('both', { plant: true })
    expect(c.itemMoment('quiet', 1)).toBe(false)
    expect(c.dressing).toMatchObject({ L: true, R: true, plant: true })
    c.rest()
    expect(c.dressing).toMatchObject({ L: false, R: false, plant: false, moment: null })
  })

  // Given a one-hand item (totem, chai)
  // When the left hand, then both hands are busy
  // Then it is held in the left hand, then the right one, then set aside in its socket
  test.each(['totem', 'chai'] as const)('%s: left hand, else right hand, else socket', (item) => {
    const c = wearer(item)
    frame(c, 1)
    expect(shown(c)).toEqual(['L'])
    frame(c, 1, (k) => k.busyHands('L'))
    expect(shown(c)).toEqual(['R'])
    frame(c, 1, (k) => k.busyHands('R'))
    expect(shown(c)).toEqual(['L'])
    frame(c, 1, (k) => k.busyHands())
    expect(shown(c)).toEqual(['socket'])
    frame(c, 1)
    expect(shown(c)).toEqual(['L'])
  })

  // Given a two-hand item (poi, didgeridoo)
  // When either hand is busy
  // Then it goes to its socket, and comes back to the hands once both are free
  test('two-hand items: in the hands only when both are free', () => {
    const poi = wearer('poi')
    frame(poi, 1)
    expect(shown(poi)).toEqual(['L', 'R'])
    frame(poi, 1, (k) => k.busyHands('R'))
    expect(shown(poi)).toEqual(['socket'])
    const didge = wearer('didgeridoo')
    frame(didge, 1)
    expect(shown(didge)).toEqual(['L'])
    frame(didge, 1, (k) => k.busyHands('L'))
    expect(shown(didge)).toEqual(['socket'])
  })

  // Given a scene prop shown in a grip (a cup), or hidden there
  // When the frame is dressed
  // Then a shown prop makes that hand busy by itself; a hidden one does not; the item itself never does
  test('a visible scene prop in a grip makes that hand busy', () => {
    const c = wearer('totem')
    const prop = c.hold(cup('#FFFFFF'), 'L')
    frame(c, 1)
    expect(shown(c)).toEqual(['R'])
    frame(c, 1, () => {
      prop.visible = false
    })
    expect(shown(c)).toEqual(['L'])
  })

  // Given a clap or an arm reaching out
  // When the frame is dressed
  // Then clap() makes both hands busy and reach(side) that hand
  test('clap() and reach() mark the hands they use', () => {
    const c = wearer('totem')
    frame(c, 1, (k) => k.clap(0.3))
    expect(shown(c)).toEqual(['socket'])
    frame(c, 1, (k) => k.reach('L'))
    expect(shown(c)).toEqual(['R'])
  })
})

describe('body posture (research R13)', () => {
  // Given a long hand item and a body bent far forward, then a cup in the same pose
  // When the frame is dressed
  // Then the long item goes to its socket, the cup stays in the hand
  test('a long item is set aside when the body is not upright; a cup stays held', () => {
    const totem = wearer('totem')
    frame(totem, 1, (k) => k.lean(1.3))
    expect(shown(totem)).toEqual(['socket'])
    const chai = wearer('chai')
    frame(chai, 1, (k) => k.lean(1.3))
    expect(shown(chai)).toEqual(['L'])
  })

  // Given a character lying face up
  // When the frame is dressed
  // Then the unicorn backpack and a slung totem are hidden (under the body) and the wings fold flat
  test('face up: back items hide or fold', () => {
    const pack = wearer('unicorn-backpack')
    frame(pack, 1, (k) => k.lieDown())
    expect(shown(pack)).toEqual([])
    frame(pack, 1)
    expect(shown(pack)).toEqual(['worn'])
    const totem = wearer('totem')
    frame(totem, 1, (k) => k.lieDown())
    expect(shown(totem)).toEqual([])
    const wings = wearer('wings')
    frame(wings, 1, (k) => k.lieDown())
    expect(copy(wings, 'worn').scale.x).toBeLessThan(0.5)
    frame(wings, 1)
    expect(copy(wings, 'worn').scale.x).toBeGreaterThanOrEqual(0.5)
  })

  // Given a scene backpack worn on the body (the "before" arrival)
  // When the frame is dressed
  // Then the outfit back item is hidden while the scene pack shows, and back after
  test("a scene's own backpack wins over the outfit back item", () => {
    const pack = backpack('#FFFFFF')
    expect(pack.userData.slot).toBe('back')
    const c = wearer('wings')
    pack.position.set(0, 0.22, -0.12)
    c.body.add(pack)
    frame(c, 1)
    expect(shown(c)).toEqual([])
    frame(c, 1, () => {
      pack.visible = false
    })
    expect(shown(c)).toEqual(['worn'])
  })
})

describe('flamingo ring (research R14)', () => {
  const upOf = (node: THREE.Object3D) => new THREE.Vector3(0, 1, 0).transformDirection(node.matrixWorld)

  // Given a ring wearer standing, leaning and lying
  // When the frame is dressed
  // Then the ring stays level in the world and around the waist
  test('stays level whatever the body does', () => {
    const c = wearer('flamingo-ring')
    c.face(0.7)
    for (const pose of [() => {}, (k: Character) => k.lean(0.6), (k: Character) => k.lieDown(), (k: Character) => k.tilt(0.3).squash(0.2)]) {
      frame(c, 1.3, pose)
      const ring = copy(c, 'worn')
      expect(upOf(ring).y).toBeGreaterThan(0.99)
      const waist = c.body.localToWorld(new THREE.Vector3(0, 0.02, 0))
      const at = ring.getWorldPosition(new THREE.Vector3())
      expect(Math.hypot(at.x - waist.x, at.z - waist.z)).toBeLessThan(0.05)
    }
  })

  // Given a stage with water and a swimmer chest-deep, then one diving deep
  // When the frame is dressed
  // Then the ring floats on the surface; deeper than 0.5 under it, it goes down with the body
  test('floats on the water, never far from the body', () => {
    const c = wearer('flamingo-ring')
    const waistY = () => c.body.localToWorld(new THREE.Vector3(0, 0.02, 0)).y
    frame(c, 1, (k) => (k.root.position.y = -0.5), { water: true })
    expect(waistY()).toBeLessThan(WATER_Y)
    expect(copy(c, 'worn').getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(WATER_Y, 3)
    frame(c, 1, (k) => (k.root.position.y = -1.2), { water: true })
    expect(waistY()).toBeLessThan(WATER_Y - 0.5)
    expect(copy(c, 'worn').getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(waistY(), 3)
    frame(c, 1, (k) => (k.root.position.y = -0.5), { water: false })
    expect(copy(c, 'worn').getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(waistY(), 3)
  })
})

describe('under the bar band (FR-009, SC-005, research R15)', () => {
  /** Root height that puts the head top (head centre + 0.33) right under the ceiling. */
  function headAtCeiling(c: Character): number {
    frame(c, 1)
    const head = c.headWorld(new THREE.Vector3())
    return BOUNDS.ceiling(head.z) - (head.y + 0.33) - 0.01
  }

  // Given a totem held high in a raised arm, the head just under the bars
  // When the frame is dressed
  // Then the totem tilts out or goes to its socket: its top stays under the ceiling
  test('a held totem tilts out, then is set aside', () => {
    const c = wearer('totem')
    const lift = headAtCeiling(c)
    for (const up of [0, 0.5, 1]) {
      frame(c, 1, (k) => {
        k.root.position.y = lift
        k.armsUp(up)
      })
      expect(itemTop(c)).toBeLessThanOrEqual(BOUNDS.ceiling(0) + 0.02)
    }
    frame(c, 1, () => {})
    expect(shown(c)).toEqual(['L'])
  })

  // Given a held totem rising over the head, the head just under the bars
  // When the scene sweeps' bar-band check measures it without, then with the dress pass
  // Then the raw pose breaks the band and the dressed one does not (the check sees items)
  test('the scene sweeps check sees the items, and dress keeps them out of the band', () => {
    const c = wearer('totem')
    const lift = headAtCeiling(c)
    const pose = (k: Character) => {
      k.root.position.y = lift
    }
    c.rest()
    pose(c)
    c.root.updateMatrixWorld(true)
    expect(overBars(c, BOUNDS, 'raw')).toHaveLength(1)
    frame(c, 1, pose)
    expect(overBars(c, BOUNDS, 'dressed')).toEqual([])
  })

  // Given each head item, the head just under the bars
  // When the frame is dressed
  // Then the item squashes under the ceiling; with room it keeps its full height
  test.each(['elf-hat', 'mushroom-hat', 'top-hat', 'alien-antennae', 'led-cat-ears', 'star-beanie'] as const)('%s squashes under the ceiling', (item) => {
    const c = wearer(item)
    const lift = headAtCeiling(c)
    frame(c, 1, (k) => (k.root.position.y = lift))
    expect(itemTop(c)).toBeLessThanOrEqual(BOUNDS.ceiling(c.root.position.z) + 0.02)
    frame(c, 1)
    expect(copy(c, 'worn').scale.y).toBeGreaterThan(0.85)
  })

  /** World x range of the visible item pieces (each mesh's box, as the scene sweeps measure). */
  function itemSides(c: Character): { min: number; max: number } {
    const box = new THREE.Box3()
    const piece = new THREE.Box3()
    for (const { node } of c.wear?.copies ?? []) {
      if (!drawn(node)) continue
      node.traverseVisible((n) => {
        if (!(n instanceof THREE.Mesh)) return
        n.geometry.computeBoundingBox()
        box.union(piece.copy(n.geometry.boundingBox!).applyMatrix4(n.matrixWorld))
      })
    }
    return { min: box.min.x, max: box.max.x }
  }

  /** Lowest screen y (CSS px from the stage top) of the drawn item's mesh corners: under the bars when >= barsPx. */
  function itemScreenTop(c: Character, b: Bounds): number {
    let top = Infinity
    const corner = new THREE.Vector3()
    for (const { node } of c.wear?.copies ?? []) {
      if (!drawn(node)) continue
      node.traverseVisible((n) => {
        if (!(n instanceof THREE.Mesh)) return
        n.geometry.computeBoundingBox()
        const { min, max } = n.geometry.boundingBox!
        for (let i = 0; i < 8; i++) {
          corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(n.matrixWorld)
          top = Math.min(top, b.project(corner.x, corner.y, corner.z).y)
        }
      })
    }
    return top
  }

  // Given a held totem, the head just under the bars, the body leaning back or forward (a camp sway)
  // When the frame is dressed
  // Then the totem's top stays under the bars on screen: the ceiling is lower at the top's depth than at the grip's (T167)
  test.each([-0.35, -0.2, 0.2, 0.35])('a held totem on a body leaning %s stays under the bars on screen', (lean) => {
    const c = wearer('totem')
    const lift = headAtCeiling(c)
    for (const time of [0, 1, 2.5]) {
      frame(c, time, (k) => {
        k.root.position.y = lift
        k.lean(lean)
      }, { still: true })
      expect(itemScreenTop(c, BOUNDS)).toBeGreaterThanOrEqual(BOUNDS.barsPx - 1e-6)
    }
  })

  // Given each head item on a head leaning back right under the bars (robustness)
  // When dressed
  // Then no corner of the item rises into the bars on screen
  test.each(['elf-hat', 'mushroom-hat', 'top-hat', 'alien-antennae', 'star-beanie'] as const)('%s on a head leaning back stays under the bars on screen', (item) => {
    const c = wearer(item)
    const lift = headAtCeiling(c)
    frame(c, 1, (k) => {
      k.root.position.y = lift
      k.lean(-0.35)
    })
    expect(itemScreenTop(c, BOUNDS)).toBeGreaterThanOrEqual(BOUNDS.barsPx - 1e-6)
  })

  // Given the star beanie with its head a little under the bars
  // When dressed
  // Then the points flatten and the beanie keeps its shape (it still covers the hair); at rest with room, nothing flattens
  test('the star beanie flattens its points first, not the beanie', () => {
    const c = wearer('star-beanie')
    // Room for the beanie (0.35 head units over the head centre) but not for the points (0.75).
    const lift = headAtCeiling(c) - 0.2 * c.root.scale.y
    frame(c, 1, (k) => (k.root.position.y = lift), { still: true })
    expect(copy(c, 'worn').visible).toBe(true)
    expect(copy(c, 'worn').scale.y).toBe(1)
    expect(part(c, 'outfit-star-beanie-points').scale.y).toBeLessThan(0.9)
    expect(itemTop(c)).toBeLessThanOrEqual(BOUNDS.ceiling(c.root.position.z) + 0.02)
  })

  // Given the star beanie (taller than the other head items, 015 owner) on the smallest phone stage, the
  // head right under the bars, upright or leaning back, its points swaying at any time
  // When dressed
  // Then no corner of the beanie or its points rises into the bars on screen (FR-005)
  test('the star beanie stays under the bars on a tiny stage, swaying, leaning back', () => {
    const tiny = boundsOf({ width: 90, height: 150, freeHeight: 95 })
    const c = wearer('star-beanie')
    frame(c, 1, () => {}, { bounds: tiny })
    const head = c.headWorld(new THREE.Vector3())
    const lift = tiny.ceiling(head.z) - (head.y + 0.33) - 0.01
    for (const lean of [0, -0.35]) {
      for (let t = 0; t < 2; t += 0.17) {
        frame(
          c,
          t,
          (k) => {
            k.root.position.y = lift
            k.lean(lean)
            k.bounce(t)
          },
          { bounds: tiny },
        )
        expect(itemScreenTop(c, tiny), `lean ${lean}, t ${t}`).toBeGreaterThanOrEqual(tiny.barsPx - 1e-6)
      }
    }
  })

  // Given a star beanie wearer dressed once near the bars (points shrunk), then once with room
  // When the second frame is dressed
  // Then the points are back at full size: a frame near the bars never leaves them small
  test('the star points grow back once there is room', () => {
    const c = wearer('star-beanie')
    const lift = headAtCeiling(c) - 0.2 * c.root.scale.y
    const points = () => part(c, 'outfit-star-beanie-points').scale
    frame(c, 1, (k) => (k.root.position.y = lift), { still: true })
    expect(points().y).toBeLessThan(0.9)
    frame(c, 1, () => {}, { still: true, bounds: boundsOf({ width: 1190, height: 600, freeHeight: 600 }) })
    expect(points().toArray()).toEqual([1, 1, 1])
  })

  // Given a star beanie wearer at the left edge of the smallest phone stage (its side points reach far out)
  // When dressed
  // Then the points shrink until the item is back inside the stage sides, the beanie unchanged (SC-005)
  test('the star points shrink to stay inside the stage sides', () => {
    const tiny = boundsOf({ width: 90, height: 150, freeHeight: 95 })
    const c = wearer('star-beanie')
    const edge = tiny.width / 2
    // The brim (0.25 head units wide each side) fits there; the side points (about 0.32) do not.
    const x = -edge + 0.28 * c.root.scale.x
    frame(c, 1, (k) => k.place(x, 0), { bounds: tiny, still: true })
    const { min, max } = itemSides(c)
    expect(min).toBeGreaterThanOrEqual(-edge - 1e-6)
    expect(max).toBeLessThanOrEqual(edge + 1e-6)
    expect(part(c, 'outfit-star-beanie-points').scale.x).toBeLessThan(1)
    expect(copy(c, 'worn').scale.y).toBe(1)
  })

  // Given a totem held high by a wearer at the side margin of the stage, the head just under the bars (T167, SC-005)
  // When the frame is dressed and the totem must tilt under the ceiling
  // Then it never tilts past the stage side: it leans the other way or goes to its socket
  test.each([
    ['left', -1, false],
    ['right', 1, true],
  ] as const)('a tilted totem stays inside the %s edge', (_edge, sign, leftBusy) => {
    const c = wearer('totem')
    const lift = headAtCeiling(c)
    const edge = BOUNDS.width / 2
    for (const up of [0, 0.5, 1]) {
      frame(c, 1, (k) => {
        k.place(sign > 0 ? BOUNDS.right : BOUNDS.left, 0)
        k.root.position.y = lift
        k.armsUp(up)
        if (leftBusy) k.busyHands('L')
      })
      const { min, max } = itemSides(c)
      expect(min, `up ${up}`).toBeGreaterThanOrEqual(-edge)
      expect(max, `up ${up}`).toBeLessThanOrEqual(edge)
      expect(itemTop(c)).toBeLessThanOrEqual(BOUNDS.ceiling(0) + 0.02)
    }
  })

  // Given the same totem on a tiny phone day (90 px) at its left edge, arms up, head at the bars
  // When dressed
  // Then it stays inside the stage too (the narrowest stage, robustness)
  test('a tilted totem stays inside a tiny stage', () => {
    const tiny = boundsOf({ width: 90, height: 150, freeHeight: 95 })
    const c = wearer('totem')
    frame(c, 1, () => {}, { bounds: tiny })
    const head = c.headWorld(new THREE.Vector3())
    const lift = tiny.ceiling(head.z) - (head.y + 0.33) - 0.01
    const edge = tiny.width / 2
    for (const up of [0.5, 1]) {
      frame(
        c,
        1,
        (k) => {
          k.place(tiny.left, 0)
          k.root.position.y = lift
          k.armsUp(up)
        },
        { bounds: tiny },
      )
      const { min, max } = itemSides(c)
      expect(min).toBeGreaterThanOrEqual(-edge)
      expect(max).toBeLessThanOrEqual(edge)
    }
  })
})

describe('motion (FR-010, research R16)', () => {
  const MOVING = ['elf-hat', 'alien-antennae', 'wings', 'poi', 'totem', 'flamingo-ring', 'star-beanie'] as const

  // Given the items with their own motion
  // When the same character is dressed at two times, then in still mode
  // Then the pieces move between the two times, and stand still (and neutral) in still mode
  test.each(MOVING)('%s moves with time and stops in still mode', (item) => {
    const c = wearer(item)
    frame(c, 1)
    const a = itemPose(c)
    frame(c, 1.37)
    expect(itemPose(c)).not.toEqual(a)
    frame(c, 1, () => {}, { still: true })
    const s = itemPose(c)
    frame(c, 1.37, () => {}, { still: true })
    expect(itemPose(c)).toEqual(s)
  })

  // Given any item and a sequence of frames
  // When a time is posed again after other times
  // Then the item is exactly where it was (poses are pure in time, 006 FR-014)
  test.each(['elf-hat', 'wings', 'poi', 'totem', 'flamingo-ring', 'didgeridoo', 'chai'] as const)('%s: same time, same pose', (item) => {
    const c = wearer(item)
    frame(c, 2.2, (k) => k.bounce(2.2))
    const first = itemPose(c)
    frame(c, 5, (k) => k.lieDown())
    frame(c, 0.4, (k) => k.busyHands())
    frame(c, 2.2, (k) => k.bounce(2.2))
    expect(itemPose(c)).toEqual(first)
  })

  // Given a unicorn backpack wearer dancing (bouncing)
  // When dressed at two times, then at the same two times in still mode (reduced motion)
  // Then the unicorn head sways on the bag, and stands still and straight in still mode (011 FR-005)
  test('unicorn head sways while dancing and is still under reduced motion', () => {
    const c = wearer('unicorn-backpack')
    const head = () => part(c, 'outfit-unicorn-backpack-head').quaternion.clone()
    frame(c, 1, (k) => k.bounce(1))
    const a = head()
    frame(c, 1.37, (k) => k.bounce(1.37))
    expect(head().angleTo(a)).toBeGreaterThan(0.02)
    frame(c, 1, (k) => k.bounce(1), { still: true })
    expect(head().angleTo(new THREE.Quaternion())).toBe(0)
    frame(c, 1.37, (k) => k.bounce(1.37), { still: true })
    expect(head().angleTo(new THREE.Quaternion())).toBe(0)
  })

  // Given a star beanie wearer dancing (bouncing)
  // When dressed at two times, then at the same two times in still mode (reduced motion)
  // Then the three points sway on the beanie, and stand still and straight in still mode (015 FR-004)
  test('star points sway while dancing and are still under reduced motion', () => {
    const c = wearer('star-beanie')
    const points = () => part(c, 'outfit-star-beanie-points').quaternion.clone()
    frame(c, 1, (k) => k.bounce(1))
    const a = points()
    frame(c, 1.37, (k) => k.bounce(1.37))
    expect(points().angleTo(a)).toBeGreaterThan(0.02)
    // A little: never more than a tilt of about 0.25 rad.
    for (let t = 0; t < 3; t += 0.13) {
      frame(c, t, (k) => k.bounce(t))
      expect(points().angleTo(new THREE.Quaternion())).toBeLessThan(0.25)
    }
    frame(c, 1, (k) => k.bounce(1), { still: true })
    expect(points().angleTo(new THREE.Quaternion())).toBe(0)
    frame(c, 1.37, (k) => k.bounce(1.37), { still: true })
    expect(points().angleTo(new THREE.Quaternion())).toBe(0)
  })

  // Given two wearers of the same item
  // When dressed at the same time
  // Then their pieces are out of phase (a per-person phase)
  test('each person has its own phase', () => {
    const a = wearer('elf-hat', 'anna')
    const b = wearer('elf-hat', 'ben')
    frame(a, 1)
    frame(b, 1)
    expect(part(a, 'outfit-elf-hat-tip').rotation.z).not.toBeCloseTo(part(b, 'outfit-elf-hat-tip').rotation.z, 3)
  })

  // Given still mode
  // When dressed
  // Then the elf-hat tip hangs straight and the wings are open
  test('still mode is the neutral pose', () => {
    const hat = wearer('elf-hat')
    frame(hat, 3, () => {}, { still: true })
    expect(part(hat, 'outfit-elf-hat-tip').rotation.z).toBe(0)
    const wings = wearer('wings')
    frame(wings, 3, () => {}, { still: true })
    expect(copy(wings, 'worn').scale.x).toBe(1)
  })
})

describe('item moments (FR-010, research R16)', () => {
  // Given items and moment kinds that do not match
  // When the scene asks for the moment
  // Then it is refused and the scene keeps its own pose
  test('a moment only for the item that has it', () => {
    expect(wearer('elf-hat').itemMoment('solo', 1)).toBe(false)
    expect(wearer('chai').itemMoment('music', 1)).toBe(false)
    expect(wearer('didgeridoo').itemMoment('quiet', 1)).toBe(false)
    expect(createCharacter(member('plain'), 0).itemMoment('solo', 1)).toBe(false)
  })

  // Given a didgeridoo wearer in the drum circle
  // When the scene asks for the music moment
  // Then the played copy shows (mouth to the ground in front), both arms hold it
  test('music: the didgeridoo is played', () => {
    const c = wearer('didgeridoo')
    let played = false
    frame(c, 1, (k) => {
      k.sit()
      played = k.itemMoment('music', 1)
    })
    expect(played).toBe(true)
    expect(shown(c)).toEqual(['play'])
    expect(c.armL.rotation.x).toBeLessThan(-0.5)
    expect(c.armR.rotation.x).toBeLessThan(-0.5)
  })

  // Given a poi wearer in a solo
  // When the scene asks for the solo moment at two times
  // Then both poi are in the hands, the arms out, and they turn round the hands
  test('solo: the poi spin', () => {
    const c = wearer('poi')
    const spin = (t: number) => {
      frame(c, t, (k) => expect(k.itemMoment('solo', t)).toBe(true))
      return copy(c, 'L').quaternion.clone()
    }
    const a = spin(1)
    expect(shown(c)).toEqual(['L', 'R'])
    expect(Math.abs(c.armL.rotation.z)).toBeGreaterThan(0.8)
    expect(spin(1.2).angleTo(a)).toBeGreaterThan(0.5)
  })

  // Given a totem wearer leading the conga
  // When the scene asks for the lead moment
  // Then the arm holding the totem is raised
  test('lead: the totem is raised', () => {
    const c = wearer('totem')
    frame(c, 1, (k) => expect(k.itemMoment('lead', 1)).toBe(true))
    expect(shown(c)).toEqual(['L'])
    expect(c.armL.rotation.z).toBeLessThan(-2)
  })

  // Given a chai wearer chatting
  // When the scene asks for the quiet moment over a few seconds
  // Then the cup is held, and raised to the mouth now and then
  test('quiet: the chai is sipped now and then', () => {
    const c = wearer('chai')
    const lifts: number[] = []
    for (let t = 0; t < 8; t += 0.25) {
      frame(c, t, (k) => expect(k.itemMoment('quiet', t)).toBe(true))
      lifts.push(c.armL.rotation.x)
    }
    expect(shown(c)).toEqual(['L'])
    expect(Math.min(...lifts)).toBeLessThan(-1.5)
    expect(Math.max(...lifts)).toBeGreaterThan(-1)
  })

  // Given hands busy before the moment is asked
  // When the scene asks for it
  // Then it is refused (the item is set aside)
  test('no moment with the hands taken', () => {
    const c = wearer('poi')
    frame(c, 1, (k) => {
      k.busyHands('L')
      expect(k.itemMoment('solo', 1)).toBe(false)
    })
    expect(shown(c)).toEqual(['socket'])
  })
})

describe('planted totem (research R12)', () => {
  // Given a seated character whose scene plants the totem
  // When the frame is dressed
  // Then the totem stands upright on the ground beside it, and goes back to the hand next frame
  test('busyHands with plant stands the totem on the ground', () => {
    const c = wearer('totem')
    frame(c, 1, (k) => k.sit().busyHands('both', { plant: true }))
    const planted = copy(c, 'socket')
    expect(shown(c)).toEqual(['socket'])
    const up = new THREE.Vector3(0, 1, 0).transformDirection(planted.matrixWorld)
    expect(up.y).toBeGreaterThan(0.99)
    const box = new THREE.Box3().setFromObject(planted)
    expect(box.min.y).toBeGreaterThanOrEqual(-0.02)
    expect(box.min.y).toBeLessThan(0.1)
    frame(c, 1)
    expect(shown(c)).toEqual(['L'])
  })
})
