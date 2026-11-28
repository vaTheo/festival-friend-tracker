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

function meshesIn(object: THREE.Object3D): number {
  let count = 0
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) count++
  })
  return count
}

function namedChildren(root: THREE.Object3D, name: string): THREE.Object3D[] {
  const found: THREE.Object3D[] = []
  root.traverse((child) => {
    if (child.name === name) found.push(child)
  })
  return found
}

/** Meshes of an act's gear: a group named after the activity, either wrapping the character or inside it. */
function gearMeshes(character: THREE.Object3D, activity: string): number {
  let wrapper = character.parent
  while (wrapper && wrapper.name !== activity) wrapper = wrapper.parent
  if (wrapper) return meshesIn(wrapper) - meshesIn(character)
  const inner = namedChildren(character, activity)[0]
  return inner ? meshesIn(inner) : 0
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

  // Given quarante festivals psytrance, en rangée et en carte
  // When buildScene construit leur dancefloor
  // Then chaque accessoire a au moins un maillage, et les cinq accessoires du genre apparaissent
  // (circus et river ont leur propre test ci-dessous)
  test('every dancefloor prop group holds meshes, and all five props show up', () => {
    const seen = new Set<string>()
    for (const festivalId of IDS) {
      for (const segment of [0, -1]) {
        const spec = sceneSpec(input(festivalId, { segment, musicStyle: 'Psytrance' }))
        const { scene } = buildScene(spec)
        for (const prop of spec.props) {
          seen.add(prop)
          expect(meshesIn(namedChildren(scene, prop)[0]), `${festivalId} ${prop}`).toBeGreaterThan(0)
        }
      }
    }
    expect([...seen].sort()).toEqual(['canopy', 'flags', 'mandala', 'sails', 'speakers'])
  })

  // Given quarante festivals tirés circus, en rangée et en carte
  // When buildScene construit leur cirque
  // Then chaque accessoire a au moins un maillage, et chapiteau, piste et guirlande apparaissent
  test('every circus prop group holds meshes, and all three props show up', () => {
    const seen = new Set<string>()
    for (const festivalId of IDS) {
      for (const segment of [0, -1]) {
        const spec = sceneSpec(input(festivalId, { segment }))
        if (spec.kind !== 'circus') continue
        const { scene } = buildScene(spec)
        for (const prop of spec.props) {
          seen.add(prop)
          expect(meshesIn(namedChildren(scene, prop)[0]), `${festivalId} ${prop}`).toBeGreaterThan(0)
        }
      }
    }
    expect([...seen].sort()).toEqual(['bigTop', 'festoon', 'ring'])
  })

  // Given quarante festivals tirés circus
  // When buildScene construit leurs artistes
  // Then chaque artiste tient son agrès (objet nommé d'après son activité, avec des maillages,
  // dans ou autour de son personnage), et les sept activités du cirque apparaissent
  test('every circus performer holds its apparatus, and all seven acts show up', () => {
    const seen = new Set<string>()
    for (const festivalId of IDS) {
      const spec = sceneSpec(input(festivalId, { days: 5 }))
      if (spec.kind !== 'circus') continue
      const { scene } = buildScene(spec)
      namedChildren(scene, 'character').forEach((character, i) => {
        const { activity } = spec.characters[i]
        seen.add(activity)
        let owner: THREE.Object3D | null = character
        while (owner && owner.name !== activity) owner = owner.parent
        const apparatus = owner ?? namedChildren(character, activity)[0]
        expect(apparatus, `${festivalId} ${activity}`).toBeDefined()
        expect(meshesIn(apparatus) - (owner ? meshesIn(character) : 0), `${festivalId} ${activity}`).toBeGreaterThan(0)
      })
    }
    expect([...seen].sort()).toEqual(['drums', 'hoop', 'juggler', 'lyra', 'poi', 'slackline', 'stilts'])
  })

  // Given quarante festivals tirés circus avec trois personnes qui viennent
  // When un des artistes joue des percussions
  // Then le second percussionniste (« drummer ») existe et ne porte aucune couleur de personne (FR-019)
  test('the extra drummer never wears a person colour', () => {
    let drums = 0
    for (const festivalId of IDS) {
      const spec = sceneSpec(input(festivalId, { days: 5 }))
      if (spec.kind !== 'circus') continue
      const drummers = namedChildren(buildScene(spec).scene, 'drummer')
      const acts = spec.characters.filter((c) => c.activity === 'drums').length
      expect(drummers, festivalId).toHaveLength(acts)
      drums += acts
      for (const drummer of drummers) {
        expect(materialsOf(drummer).map(colorOf).filter((color) => color !== null && ATTENDEES.includes(color))).toEqual([])
      }
    }
    expect(drums).toBeGreaterThan(0)
  })

  // Given un cirque de cinq journées, sur la plus petite zone (72 px), une journée et une semaine à 1920 px
  // When la scène est construite puis redimensionnée
  // Then chaque personnage, agrès et accessoire reste dans la largeur, et aucun accessoire ne disparaît
  test('circus performers and props stay inside the stage from the smallest area to a wide week', () => {
    const spec = IDS.map((id) => sceneSpec(input(id, { days: 5 }))).find((s) => s.kind === 'circus' && s.props.length === 3)
    if (!spec) throw new Error('no seeded id rolls every circus prop')
    const built = buildScene(spec, { width: 150, height: 120, freeHeight: 60 })
    for (const size of [{ width: 72, height: 120, freeHeight: 60 }, { width: 150, height: 120, freeHeight: 60 }, { width: 1300, height: 190, freeHeight: 110 }]) {
      built.setSize(size)
      for (const time of [spec.stillTime, spec.stillTime + 3.7]) {
        built.update(time)
        built.scene.updateMatrixWorld(true)
        const { left, right } = built.camera
        const placed = [...new Set(spec.characters.map((c) => c.activity))].flatMap((a) => namedChildren(built.scene, a))
        placed.push(...namedChildren(built.scene, 'character'), ...spec.props.map((p) => namedChildren(built.scene, p)[0]))
        for (const object of placed) {
          object.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return
            const x = child.getWorldPosition(new THREE.Vector3()).x
            expect(x, `${object.name} at ${size.width}`).toBeGreaterThanOrEqual(left)
            expect(x, `${object.name} at ${size.width}`).toBeLessThanOrEqual(right)
          })
        }
      }
      for (const prop of spec.props) expect(meshesIn(namedChildren(built.scene, prop)[0]), `${prop} at ${size.width}`).toBeGreaterThan(0)
    }
  })

  // Given quarante festivals en camping, en rangée et en carte
  // When buildScene construit leur rivière
  // Then chaque accessoire a au moins un maillage, et les cinq accessoires du genre apparaissent
  test('every river prop group holds meshes, and all five props show up', () => {
    const seen = new Set<string>()
    for (const festivalId of IDS) {
      for (const segment of [0, -1]) {
        const spec = sceneSpec(input(festivalId, { segment, camping: true }))
        const { scene } = buildScene(spec)
        for (const prop of spec.props) {
          seen.add(prop)
          expect(meshesIn(namedChildren(scene, prop)[0]), `${festivalId} ${prop}`).toBeGreaterThan(0)
        }
      }
    }
    expect([...seen].sort()).toEqual(['bushes', 'campfire', 'jetty', 'tipis', 'water'])
  })

  // Given un SceneSpec river
  // When buildScene construit la scène
  // Then l'eau est peinte par son shader (vagues et reflet du soleil), pas par un aplat
  test('the river water is drawn by the water shader', () => {
    const { scene } = buildScene(specOfKind('river'))
    const water: THREE.Material[] = materialsOf(namedChildren(scene, 'water')[0])
    expect(water.some((material) => material instanceof THREE.ShaderMaterial)).toBe(true)
  })

  // Given quarante festivals en camping
  // When buildScene construit leurs campeurs
  // Then chacun a son équipement (objet nommé d'après son activité, avec des maillages, dans ou
  // autour de son personnage), et les six activités de la rivière apparaissent
  test('every river camper has its gear, and all six activities show up', () => {
    const seen = new Set<string>()
    for (const festivalId of IDS) {
      const spec = sceneSpec(input(festivalId, { days: 5, camping: true }))
      const { scene } = buildScene(spec)
      namedChildren(scene, 'character').forEach((character, i) => {
        const { activity } = spec.characters[i]
        seen.add(activity)
        expect(gearMeshes(character, activity), `${festivalId} ${activity}`).toBeGreaterThan(0)
      })
    }
    expect([...seen].sort()).toEqual(['cannonball', 'guitar', 'hammock', 'paddle', 'swimmer', 'tent'])
  })

  // Given des rivières avec un plongeon et un ponton, ou un guitariste et un feu de camp
  // When buildScene les construit
  // Then le plongeur saute du ponton du spec et le guitariste joue près du feu du spec (un seul de chaque)
  test('the cannonball jumps from the jetty prop and the guitarist plays by the campfire prop', () => {
    const pairs: [string, string][] = [['cannonball', 'jetty'], ['guitar', 'campfire']]
    const met = new Set<string>()
    for (const festivalId of IDS) {
      const spec = sceneSpec(input(festivalId, { days: 5, camping: true }))
      const built = buildScene(spec, { width: 900, height: 130, freeHeight: 70 })
      built.scene.updateMatrixWorld(true)
      for (const [activity, prop] of pairs) {
        if (!spec.props.includes(prop as SceneSpec['props'][number])) continue
        const act = namedChildren(built.scene, activity)[0]
        if (!act) continue
        met.add(activity)
        const dx = namedChildren(built.scene, prop)[0].getWorldPosition(new THREE.Vector3()).x - act.getWorldPosition(new THREE.Vector3()).x
        expect(Math.abs(dx), `${festivalId} ${prop}`).toBeLessThan(1.2)
      }
    }
    expect([...met].sort()).toEqual(['cannonball', 'guitar'])
  })

  // Given une rivière avec tous ses accessoires, sur la plus petite zone (72 px), une journée et une semaine à 1920 px
  // When la scène est construite, redimensionnée et animée
  // Then chaque campeur, son équipement et chaque accessoire restent dans la largeur, et aucun accessoire ne disparaît
  test('river campers and props stay inside the stage from the smallest area to a wide week', () => {
    const spec = IDS.map((id) => sceneSpec(input(id, { days: 5, camping: true }))).find((s) => s.props.length === 5)
    if (!spec) throw new Error('no seeded id rolls every river prop')
    const built = buildScene(spec, { width: 150, height: 120, freeHeight: 60 })
    for (const size of [{ width: 72, height: 120, freeHeight: 60 }, { width: 150, height: 120, freeHeight: 60 }, { width: 1300, height: 190, freeHeight: 110 }]) {
      built.setSize(size)
      for (const time of [spec.stillTime, spec.stillTime + 3.7, spec.stillTime + 11.3]) {
        built.update(time)
        built.scene.updateMatrixWorld(true)
        const { left, right } = built.camera
        const placed = [...new Set(spec.characters.map((c) => c.activity))].flatMap((a) => namedChildren(built.scene, a))
        placed.push(...namedChildren(built.scene, 'character'), ...spec.props.filter((p) => p !== 'water').map((p) => namedChildren(built.scene, p)[0]))
        for (const object of placed) {
          object.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return
            const x = child.getWorldPosition(new THREE.Vector3()).x
            expect(x, `${object.name} at ${size.width}`).toBeGreaterThanOrEqual(left)
            expect(x, `${object.name} at ${size.width}`).toBeLessThanOrEqual(right)
          })
        }
      }
      for (const prop of spec.props) expect(meshesIn(namedChildren(built.scene, prop)[0]), `${prop} at ${size.width}`).toBeGreaterThan(0)
    }
  })

  // Given quarante rivières sur une rangée presque remplie de barres (plus petite hauteur libre)
  // When on anime chaque scène sur un cycle de plongeon
  // Then aucun maillage visible d'un campeur ne passe sous le bas de la zone (rien ne le cache hors de l'eau)
  test('no visible camper mesh drops below the stage bottom', () => {
    for (const festivalId of IDS) {
      const spec = sceneSpec(input(festivalId, { days: 3, camping: true }))
      const built = buildScene(spec, { width: 540, height: 130, freeHeight: 20 })
      for (let time = 0; time < 9; time += 0.25) {
        built.update(time)
        built.scene.updateMatrixWorld(true)
        for (const character of namedChildren(built.scene, 'character')) {
          character.traverse((child) => {
            let shown = child instanceof THREE.Mesh
            for (let node: THREE.Object3D | null = child; node && shown; node = node.parent) shown = node.visible
            if (!shown) return
            const y = child.getWorldPosition(new THREE.Vector3()).project(built.camera).y
            expect(y, `${festivalId} ${spec.characters[namedChildren(built.scene, 'character').indexOf(character)].activity} at ${time}`).toBeGreaterThan(-1)
          })
        }
      }
    }
  })

  // Given un SceneSpec dancefloor
  // When buildScene construit la scène
  // Then une seule cabine DJ existe, avec ses maillages, et le personnage dj se tient dedans
  test('a dancefloor has one dj booth holding the dj character', () => {
    const spec = specOfKind('dancefloor')
    const { scene } = buildScene(spec)
    expect(spec.characters.filter((c) => c.activity === 'dj')).toHaveLength(1)
    const booths = namedChildren(scene, 'booth')
    expect(booths).toHaveLength(1)
    expect(meshesIn(booths[0])).toBeGreaterThan(0)
    expect(namedChildren(booths[0], 'dj')).toHaveLength(1)
    expect(namedChildren(booths[0], 'character')).toHaveLength(1)
  })

  // Given des SceneSpec circus et river
  // When buildScene construit la scène
  // Then aucune cabine DJ n'y figure
  test.each(['circus', 'river'] as const)('no dj booth on %s', (kind) => {
    expect(namedChildren(buildScene(specOfKind(kind)).scene, 'booth')).toHaveLength(0)
  })

  // Given un dancefloor avec ses cinq accessoires, sur la plus petite zone (72 px), une journée et une semaine à 1920 px
  // When la scène est construite puis redimensionnée
  // Then la cabine, chaque personnage et chaque accessoire restent dans la largeur, et aucun accessoire ne disparaît
  test('booth, crowd and props stay inside the stage from the smallest area to a wide week', () => {
    const spec = IDS.map((id) => sceneSpec(input(id, { musicStyle: 'Psytrance', days: 5 }))).find((s) => s.props.length === 5)
    if (!spec) throw new Error('no seeded id rolls every dancefloor prop')
    const built = buildScene(spec, { width: 150, height: 120, freeHeight: 60 })
    for (const size of [{ width: 72, height: 120, freeHeight: 60 }, { width: 150, height: 120, freeHeight: 60 }, { width: 1300, height: 190, freeHeight: 110 }]) {
      built.setSize(size)
      built.update(spec.stillTime)
      built.scene.updateMatrixWorld(true)
      const { left, right } = built.camera
      const placed = [...namedChildren(built.scene, 'character'), ...namedChildren(built.scene, 'booth'), ...spec.props.map((p) => namedChildren(built.scene, p)[0])]
      for (const object of placed) {
        object.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return
          const x = child.getWorldPosition(new THREE.Vector3()).x
          expect(x, `${object.name} at ${size.width}`).toBeGreaterThanOrEqual(left)
          expect(x, `${object.name} at ${size.width}`).toBeLessThanOrEqual(right)
        })
      }
      for (const prop of spec.props) expect(meshesIn(namedChildren(built.scene, prop)[0]), `${prop} at ${size.width}`).toBeGreaterThan(0)
    }
  })

  // Given la même scène de chaque genre construite deux fois
  // When on compare les positions et couleurs des accessoires
  // Then elles sont identiques (accessoires tirés d'un flux seedé, FR-014)
  test.each(KINDS)('%s props are deterministic', (kind) => {
    const spec = specOfKind(kind)
    const layout = () => {
      const { scene } = buildScene(spec)
      scene.updateMatrixWorld(true)
      return spec.props.map((prop) => {
        const parts: string[] = []
        namedChildren(scene, prop)[0].traverse((child) => {
          if (child instanceof THREE.Mesh) parts.push(child.getWorldPosition(new THREE.Vector3()).toArray().map((v) => v.toFixed(4)).join(':') + materialsOf(child).map(colorOf).join(''))
        })
        return parts.join('|')
      })
    }
    expect(layout()).toEqual(layout())
  })
})

// Skin, hair and pants are drawn at random: a person colour among them would put that person on a
// stranger, whatever the draw (FR-019). Guarded on the palettes, not on a lucky sample.
test('no person colour is in the skin, hair, pants or decorative outfit palettes', () => {
  const persons = new Set(PERSON_COLORS.map((color) => color.toLowerCase()))
  const looks = [...goldenHour.SCENE_SKIN, ...goldenHour.SCENE_HAIR, ...goldenHour.SCENE_PANTS, ...goldenHour.SCENE_OUTFITS]
  expect(looks.filter((color) => persons.has(color.toLowerCase()))).toEqual([])
})
