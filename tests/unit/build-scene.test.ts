import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import * as goldenHour from '@/domain/golden-hour'
import { PERSON_COLORS } from '@/domain/palette'
import { sceneSpec } from '@/domain/scene-spec'
import type { SceneInput, SceneKind, SceneSpec } from '@/domain/scene-spec'
import { buildScene } from '@/features/scenes/engine/build-scene'

// 003 T048: the scene graph built from a SceneSpec (no renderer, jsdom). Characters and props are
// found by name so the activity and prop ports (T050–T052) can change their insides freely.

const IDS = Array.from({ length: 40 }, (_, i) => `festival-${i}`)
const ATTENDEES = PERSON_COLORS.slice(0, 3).map((color) => color.toUpperCase())

function input(festivalId: string, overrides: Partial<SceneInput> = {}): SceneInput {
  return {
    festivalId,
    camping: false,
    musicStyle: 'Rock',
    attendeeColors: ATTENDEES,
    segment: 0,
    days: 7,
    ...overrides,
  }
}

/** One spec per kind: river and dancefloor by rule, circus by scanning seeded ids. */
function specOfKind(kind: SceneKind, overrides: Partial<SceneInput> = {}): SceneSpec {
  if (kind === 'river') return sceneSpec(input('hadra', { camping: true, ...overrides }))
  if (kind === 'dancefloor') return sceneSpec(input('hadra', { musicStyle: 'Psytrance', ...overrides }))
  for (const festivalId of IDS) {
    const spec = sceneSpec(input(festivalId, overrides))
    if (spec.kind === kind) return spec
  }
  throw new Error(`no seeded id rolls ${kind}`)
}

/** Every string colour exported by golden-hour.ts, palettes and sky objects included. */
function paletteColors(): Set<string> {
  const colors = new Set<string>()
  const visit = (value: unknown) => {
    if (typeof value === 'string' && /^#[0-9A-F]{6}$/i.test(value)) colors.add(value.toUpperCase())
    else if (Array.isArray(value)) value.forEach(visit)
    else if (value && typeof value === 'object') Object.values(value).forEach(visit)
  }
  Object.values(goldenHour).forEach(visit)
  return colors
}

function materialsOf(object: THREE.Object3D): THREE.Material[] {
  const materials: THREE.Material[] = []
  object.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Points) {
      materials.push(...(Array.isArray(child.material) ? child.material : [child.material]))
    }
  })
  return materials
}

/** sRGB hex of a material's `color`, or null for a material without one (the sky shader). */
function colorOf(material: THREE.Material): string | null {
  const color: unknown = (material as THREE.Material & { color?: unknown }).color
  return color instanceof THREE.Color ? '#' + color.getHexString().toUpperCase() : null
}

function namedChildren(root: THREE.Object3D, name: string): THREE.Object3D[] {
  const found: THREE.Object3D[] = []
  root.traverse((child) => {
    if (child.name === name) found.push(child)
  })
  return found
}

const KINDS: SceneKind[] = ['dancefloor', 'circus', 'river']

describe('buildScene characters', () => {
  // Given un SceneSpec de chaque genre avec trois personnes qui viennent
  // When buildScene construit la scène
  // Then il y a exactement un groupe « character » par personnage du spec
  test.each(KINDS)('one character group per CharacterSpec (%s)', (kind) => {
    const spec = specOfKind(kind)
    const { scene } = buildScene(spec)
    expect(spec.characters.length).toBeGreaterThan(0)
    expect(namedChildren(scene, 'character')).toHaveLength(spec.characters.length)
  })

  // Given des scènes d'une, quatre et huit journées, en rangée et en carte, et un plafond à 0
  // When buildScene les construit
  // Then le nombre de groupes « character » suit toujours le spec, zéro compris
  test('the character count follows the spec at every size, zero included', () => {
    const specs = IDS.slice(0, 12).flatMap((id) => [
      sceneSpec(input(id, { days: 1 })),
      sceneSpec(input(id, { days: 4, attendeeColors: [] })),
      sceneSpec(input(id, { days: 8, segment: -1 })),
      sceneSpec(input(id, { maxCharacters: 0 })),
    ])
    for (const spec of specs) {
      expect(namedChildren(buildScene(spec).scene, 'character')).toHaveLength(spec.characters.length)
    }
  })

  // Given un SceneSpec dancefloor
  // When buildScene construit la scène
  // Then un groupe « dj » existe, un seul, et il appartient à un personnage
  test('a dancefloor has exactly one dj group, inside a character', () => {
    const { scene } = buildScene(specOfKind('dancefloor'))
    const djs = namedChildren(scene, 'dj')
    expect(djs).toHaveLength(1)
    let owner: THREE.Object3D | null = djs[0]
    while (owner && owner.name !== 'character') owner = owner.parent
    expect(owner).not.toBeNull()
  })

  // Given des SceneSpec circus et river
  // When buildScene construit la scène
  // Then aucun groupe « dj » n'y figure
  test.each(['circus', 'river'] as const)('no dj group on %s', (kind) => {
    expect(namedChildren(buildScene(specOfKind(kind)).scene, 'dj')).toHaveLength(0)
  })

  // Given quarante festivals de chaque genre avec trois personnes qui viennent
  // When on lit la couleur de chaque matériau de chaque personnage
  // Then une couleur de personne n'apparaît que sur le personnage qui porte cette personne (FR-019)
  test('a person colour appears only on the character that carries that attendee', () => {
    for (const festivalId of IDS) {
      for (const kind of KINDS) {
        const spec = sceneSpec(input(festivalId, { camping: kind === 'river', musicStyle: kind === 'dancefloor' ? 'Psytrance' : 'Rock' }))
        const { scene } = buildScene(spec)
        const groups = namedChildren(scene, 'character')
        groups.forEach((group, i) => {
          const character = spec.characters[i]
          const allowed = character.attendee === null ? null : ATTENDEES[character.attendee]
          for (const color of materialsOf(group).map(colorOf)) {
            if (color !== null && ATTENDEES.includes(color)) expect(color).toBe(allowed)
          }
        })
        // Outside characters (props, ground, sky), no person colour at all.
        const inCharacters = new Set(groups.flatMap(materialsOf))
        const others = materialsOf(scene).filter((m) => !inCharacters.has(m)).map(colorOf)
        expect(others.filter((color) => color !== null && ATTENDEES.includes(color))).toEqual([])
      }
    }
  })

  // Given un SceneSpec dont un personnage porte une personne
  // When buildScene construit la scène
  // Then ce personnage porte exactement la couleur de sa personne sur son tee-shirt
  test('an attendee character wears its person colour', () => {
    const spec = specOfKind('river')
    const { scene } = buildScene(spec)
    const groups = namedChildren(scene, 'character')
    const index = spec.characters.findIndex((c) => c.attendee !== null)
    expect(index).toBeGreaterThanOrEqual(0)
    const colors = materialsOf(groups[index]).map(colorOf)
    expect(colors).toContain(ATTENDEES[spec.characters[index].attendee ?? 0])
  })

  // Given quarante festivals de chaque genre, en rangée et en carte
  // When on lit la couleur de chaque matériau de la scène
  // Then chacune est une constante de golden-hour.ts ou une couleur de personne (constitution V)
  test('every material colour is a golden-hour constant or an attendee colour', () => {
    const allowed = paletteColors()
    ATTENDEES.forEach((color) => allowed.add(color))
    for (const festivalId of IDS) {
      for (const kind of KINDS) {
        for (const segment of [0, -1]) {
          const spec = sceneSpec(input(festivalId, { segment, camping: kind === 'river', musicStyle: kind === 'dancefloor' ? 'Psytrance' : 'Rock' }))
          const colors = materialsOf(buildScene(spec).scene).map(colorOf)
          for (const color of colors) if (color !== null) expect(allowed, `${festivalId} ${kind}`).toContain(color)
        }
      }
    }
  })

  // Given le même SceneSpec construit deux fois
  // When on compare les couleurs des personnages
  // Then elles sont identiques (peau, cheveux, pantalon tirés du flux seedé, FR-014)
  test('character looks are deterministic', () => {
    const spec = specOfKind('circus')
    const looks = () => namedChildren(buildScene(spec).scene, 'character').map((g) => materialsOf(g).map(colorOf).join(','))
    expect(looks()).toEqual(looks())
  })
})

describe('buildScene props', () => {
  // Given un SceneSpec de chaque genre
  // When buildScene construit la scène
  // Then chaque accessoire du spec a exactement un objet nommé d'après lui
  test.each(KINDS)('one object per spec.props entry (%s)', (kind) => {
    const spec = specOfKind(kind)
    const { scene } = buildScene(spec)
    for (const prop of spec.props) expect(namedChildren(scene, prop), prop).toHaveLength(1)
  })
})

// Skin, hair and pants are drawn at random: a person colour among them would put that person on a
// stranger, whatever the draw (FR-019). Guarded on the palettes, not on a lucky sample.
test('no person colour is in the skin, hair, pants or decorative outfit palettes', () => {
  const persons = new Set(PERSON_COLORS.map((color) => color.toLowerCase()))
  const looks = [...goldenHour.SCENE_SKIN, ...goldenHour.SCENE_HAIR, ...goldenHour.SCENE_PANTS, ...goldenHour.SCENE_OUTFITS]
  expect(looks.filter((color) => persons.has(color.toLowerCase()))).toEqual([])
})
