import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import * as goldenHour from '@/domain/golden-hour'
import { FLOWER_COLOURS } from '@/domain/golden-hour'
import { mulberry32 } from '@/domain/seed'
import { flag, swayingBunting } from '@/features/scenes/engine/accent-cloth'
import { flame, smoke } from '@/features/scenes/engine/accent-fire'
import { animalAccent, swayingFlower } from '@/features/scenes/engine/accent-living'
import { riverStrip, waterfall } from '@/features/scenes/engine/accent-water'
import { animal, ANIMAL_KINDS } from '@/features/scenes/engine/animals'
import { flower, flowerPatch } from '@/features/scenes/engine/flowers'
import { WOOD } from '@/features/scenes/engine/props'
import {
  bigTop,
  bunting,
  domeTent,
  fence,
  flagPole,
  lanternPost,
  lanterns,
  mandalaFrame,
  mushroom,
  patch,
  place,
  pole,
  ridgeTent,
  rock,
  rockWall,
  sail,
  shrub,
  speakerStack,
  stall,
  tipiTent,
  totem,
  tree,
} from '@/features/scenes/engine/scenery'
import { mergeStatic } from '@/features/scenes/engine/static-merge'
import { treeline } from '@/features/scenes/engine/treeline'

// 006 T103: the still-picture kit (scenery, flowers, animals) and the moving accents ported from
// the spike: colours only from golden-hour.ts, seeded and deterministic, accents pure in time.

/** Every string colour exported by golden-hour.ts, palettes and sky objects included. */
function paletteColours(): Set<string> {
  const colours = new Set<string>()
  const visit = (value: unknown) => {
    if (typeof value === 'string' && /^#[0-9A-F]{6}$/i.test(value)) colours.add(value.toUpperCase())
    else if (Array.isArray(value)) value.forEach(visit)
    else if (value && typeof value === 'object') Object.values(value).forEach(visit)
  }
  Object.values(goldenHour).forEach(visit)
  return colours
}

/** sRGB hex of every coloured material under `root`, vertex colours excluded. */
function materialColours(root: THREE.Object3D): string[] {
  const found: string[] = []
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      const colour: unknown = (material as THREE.Material & { color?: unknown }).color
      if (colour instanceof THREE.Color && !(material as THREE.MeshBasicMaterial).vertexColors) found.push('#' + colour.getHexString().toUpperCase())
    }
  })
  return found
}

/** Positions of every mesh under `root`, rounded: a picture of the graph. */
function layoutOf(root: THREE.Object3D): string {
  const parts: string[] = []
  root.updateMatrixWorld(true)
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) parts.push(node.matrixWorld.elements.map((v) => v.toFixed(4)).join(' '))
  })
  return parts.join('|')
}

function backdrop(seed: number): THREE.Group {
  const rng = mulberry32(seed)
  const root = new THREE.Group()
  treeline(root, rng, -4, 4, undefined, undefined, undefined, goldenHour.SCENE_SKIES['dance-circle'].hills)
  root.add(
    place(domeTent(rng), -2, -1),
    place(ridgeTent(rng), -1, -1.2),
    place(tipiTent(rng), 0, -1.3),
    place(bigTop(rng, 0.6), 1, -1.6),
    place(flagPole(rng, goldenHour.TANGERINE, goldenHour.SAND), 2, -1.4),
    place(mandalaFrame(), -3, -1),
    sail(1, 0.5, 1.2, goldenHour.LAGOON),
    lanterns(rng, -2, 2, 1.4),
    place(speakerStack(2, 2), 3, -1),
    place(mushroom(rng), -2.5, 0.2),
    place(totem(rng), 2.5, -0.8),
    place(fence(-1, 1), 0, -0.9),
    place(stall(rng), -1.5, -0.6),
    place(lanternPost(), 1.5, -0.4),
    place(patch(1, 0.4), 0, 0),
    place(pole(1), 0.5, -0.5),
    bunting(-2, 2, 1.1),
    place(rock(rng), 3.2, 0.3),
    place(rockWall(rng, 1, 0.6), -3.2, -1.5),
    place(shrub(rng), 3.5, -0.2),
    place(tree(rng), -3.6, -0.5),
    place(flowerPatch(rng, { count: 9 }), -1.5, 0.7),
    place(flowerPatch(rng, { count: 9 }), 1.5, 0.7),
  )
  for (const [i, kind] of ANIMAL_KINDS.entries()) root.add(place(animal(kind), -3 + i * 0.8, 0.4))
  return root
}

describe('still-picture kit', () => {
  // Given a dense backdrop with every scenery piece, flower patches and every animal
  // When its materials are listed
  // Then every colour is a golden-hour constant (no person colour, no literal)
  test('colours come from golden-hour only', () => {
    const allowed = paletteColours()
    allowed.add(WOOD.toUpperCase())
    const colours = materialColours(backdrop(7))
    expect(colours.length).toBeGreaterThan(200)
    expect(colours.filter((c) => !allowed.has(c))).toEqual([])
  })

  // Given the same seed twice and another seed
  // When the backdrop is built
  // Then the same seed gives the same picture and another seed another one
  test('seeded and deterministic', () => {
    expect(layoutOf(backdrop(7))).toBe(layoutOf(backdrop(7)))
    expect(layoutOf(backdrop(8))).not.toBe(layoutOf(backdrop(7)))
  })

  // Given a flower patch of 12 flowers
  // When its head colours are read in order
  // Then two neighbours never share a colour, and every head is a flower colour
  test('flower patch neighbours differ', () => {
    const patchGroup = flowerPatch(mulberry32(3), { count: 12, leaves: false })
    const heads = patchGroup.children.map((f) => materialColours(f).find((c) => (FLOWER_COLOURS as readonly string[]).includes(c)))
    expect(heads.every(Boolean)).toBe(true)
    for (let i = 1; i < heads.length; i++) expect(heads[i]).not.toBe(heads[i - 1])
    expect(flower(mulberry32(1), 'tulip', FLOWER_COLOURS[2]).children.length).toBe(4)
  })

  // Given a backdrop
  // When its plain opaque meshes are merged
  // Then one toon and one flat mesh remain on layer 0 and every part is a hidden proxy on layer 1
  test('mergeStatic leaves two draws', () => {
    const root = backdrop(7)
    const before: THREE.Mesh[] = []
    root.traverse((node) => {
      if (node instanceof THREE.Mesh) before.push(node)
    })
    const made = mergeStatic(root)
    expect(made.length).toBe(2)
    const shown: string[] = []
    root.traverse((node) => {
      if (node instanceof THREE.Mesh && node.layers.isEnabled(0)) shown.push(node.name)
    })
    expect(shown).toContain('merged-toon')
    expect(shown).toContain('merged-flat')
    // Transparent lantern halos, the striped tipi and other special materials stay as they are.
    expect(shown.length).toBeLessThan(before.length / 10)
    for (const geometry of made) geometry.dispose()
  })
})

describe('accents', () => {
  const all = () => [
    riverStrip({ x0: -2, x1: 2, z0: -1.4, z1: -0.9 }),
    waterfall({ x: 1, z: -1.5, width: 0.6, top: 1.2, foam: true }),
    flag({ x: -1, z: -1 }),
    swayingBunting({ x0: -2, x1: 2, y: 1.2, z: -1 }),
    smoke({ x: 0, y: 0.3, z: -0.5 }),
    flame({ x: 0, z: -0.5 }),
    swayingFlower({ x: 0.4, z: 0.5, count: 3 }),
    animalAccent({ kind: 'duck', x: -1, z: -1.1, x1: 1, motion: ['slide', 'bob'] }),
    animalAccent({ kind: 'owl', x: 2, z: -1, motion: ['turn', 'rock'] }),
  ]

  // Given every accent kind
  // When posed at 3.7 s directly, and at 3.7 s after other times
  // Then the picture is the same: an accent is a pure function of time
  test('pure in time', () => {
    for (const accent of all()) {
      const direct = new THREE.Group().add(accent.object)
      accent.update(3.7)
      const once = layoutOf(direct) + geometryOf(accent.object) + textureOffsetOf(accent.object)
      accent.update(11.2)
      accent.update(0.4)
      accent.update(3.7)
      expect(layoutOf(direct) + geometryOf(accent.object) + textureOffsetOf(accent.object), accent.object.name).toBe(once)
      accent.dispose?.()
    }
  })

  // Given a river strip
  // When its texture is read
  // Then its texels hold the water colours' sRGB bytes as written (the texture is tagged sRGB)
  test('water texels are the colours as written', () => {
    const river = riverStrip({ x0: -1, x1: 1, z0: -1, z1: -0.5 })
    const map = river.object instanceof THREE.Mesh && river.object.material instanceof THREE.MeshBasicMaterial ? river.object.material.map : null
    const data = map instanceof THREE.DataTexture ? map.image.data : null
    const hex = (i: number) => '#' + [0, 1, 2].map((c) => (data?.[i * 4 + c] ?? 0).toString(16).padStart(2, '0')).join('').toUpperCase()
    // Row 0 is a light row; row 1, x 0 is deep water.
    expect(hex(0)).toBe(goldenHour.WATER_B)
    expect(hex(24)).toBe(goldenHour.WATER_A)
    expect(map?.colorSpace).toBe(THREE.SRGBColorSpace)
    river.dispose?.()
  })

  // Given every accent kind
  // When built
  // Then each is one draw (the waterfall with foam two), named accent-*
  test('one draw each', () => {
    for (const accent of all()) {
      let meshes = 0
      accent.object.traverse((node) => {
        if (node instanceof THREE.Mesh) meshes++
      })
      expect(meshes, accent.object.name).toBeLessThanOrEqual(accent.object.name === 'accent-waterfall' ? 2 : 1)
      accent.dispose?.()
    }
  })
})

function geometryOf(object: THREE.Object3D): string {
  let text = ''
  object.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return
    const position = node.geometry.getAttribute('position')
    for (let i = 0; i < Math.min(20, position.count); i++) text += `${position.getX(i).toFixed(4)} ${position.getY(i).toFixed(4)} ${position.getZ(i).toFixed(4)} `
  })
  return text
}

function textureOffsetOf(object: THREE.Object3D): string {
  let text = ''
  object.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshBasicMaterial && node.material.map) text += node.material.map.offset.toArray().join(',')
  })
  return text
}
