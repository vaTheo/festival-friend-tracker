import * as THREE from 'three'
import { afterEach, describe, expect, test, vi } from 'vitest'
import * as goldenHour from '@/domain/golden-hour'
import { PERSON_COLORS } from '@/domain/palette'
import { sceneSpec } from '@/domain/scene-spec'
import type { Activity, Gag, SceneInput, SceneKind, SceneSpec } from '@/domain/scene-spec'
import { GAG_S, gagPlayerOf, playingGag } from '@/features/scenes/engine/activities/gags'
import { buildScene, CHARACTER_SCALE } from '@/features/scenes/engine/build-scene'
import { hippieTent, RAINBOW_CAP } from '@/features/scenes/engine/props'
import { createFrameLoop } from '@/features/scenes/engine/renderer'
import { mulberry32 } from '@/domain/seed'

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

  // Given huit festivals de chaque genre, en rangée et en carte
  // When on lit la couleur de chaque matériau de la scène
  // Then chacune est une constante de golden-hour.ts ou une couleur de personne (constitution V)
  // Eight ids already yield the same 47 distinct colours as forty (probe 2026-11-29); forty timed out the full run.
  test('every material colour is a golden-hour constant or an attendee colour', () => {
    const allowed = paletteColors()
    ATTENDEES.forEach((color) => allowed.add(color))
    const seen = new Set<string>()
    for (const festivalId of IDS.slice(0, 8)) {
      for (const kind of KINDS) {
        for (const segment of [0, -1]) {
          const spec = sceneSpec(input(festivalId, { segment, camping: kind === 'river', musicStyle: kind === 'dancefloor' ? 'Psytrance' : 'Rock' }))
          const colors = materialsOf(buildScene(spec).scene).map(colorOf)
          for (const color of colors) {
            if (color === null) continue
            expect(allowed, `${festivalId} ${kind}`).toContain(color)
            seen.add(color)
          }
        }
      }
    }
    // Coverage floor (47 measured 2026-11-29, same for 1 to 40 ids): a cut that drops a kind or variant fails here.
    expect(seen.size).toBeGreaterThanOrEqual(47)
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

  // Given un cirque avec guirlande sur deux journées (Night Owl, capture 20), la plus petite zone et une semaine à 1920 px
  // When la scène est construite à chaque taille
  // Then les poteaux et les lampions de la guirlande restent dans la fenêtre de ciel arrondie, jamais sur la marge sable (T078)
  test('the festoon and its poles stay inside the rounded sky window', () => {
    const spec = IDS.map((id) => sceneSpec(input(id, { days: 2 }))).find((s) => s.kind === 'circus' && s.props.includes('festoon'))
    if (!spec) throw new Error('no seeded id rolls a circus festoon')
    const built = buildScene(spec)
    for (const size of [{ width: 72, height: 120, freeHeight: 60 }, { width: 355, height: 125, freeHeight: 66 }, { width: 1300, height: 190, freeHeight: 110 }]) {
      built.setSize(size)
      built.update(spec.stillTime)
      built.scene.updateMatrixWorld(true)
      let insetPx = 0
      built.scene.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.ShaderMaterial && child.material.uniforms.uInset) {
          insetPx = Number(child.material.uniforms.uInset.value)
        }
      })
      expect(insetPx).toBeGreaterThan(0)
      const { left, right } = built.camera
      const inset = (insetPx * (right - left)) / size.width
      namedChildren(built.scene, 'festoon').forEach((group) =>
        group.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return
          const x = child.getWorldPosition(new THREE.Vector3()).x
          expect(x, `festoon at ${size.width}`).toBeGreaterThanOrEqual(left + inset)
          expect(x, `festoon at ${size.width}`).toBeLessThanOrEqual(right - inset)
        }),
      )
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

  // T081 (owner : « plus de danseurs ») :
  // Given une semaine de dancefloor (28 personnages) dans une rangée de 1280 px et de 1920 px
  // When la scène est construite
  // Then la foule entoure la cabine des deux côtés et couvre une bonne part de la scène, le dernier
  // rang laisse les platines visibles, et le premier rang est dessiné plus grand que le dernier
  test.each([1260, 1880])('a week of dancefloor is a crowd around the booth at %i px', (width) => {
    const spec = sceneSpec(input('hadra', { musicStyle: 'Psytrance', days: 7 }))
    expect(spec.characters).toHaveLength(28)
    const built = buildScene(spec, { width, height: 130, freeHeight: 70 })
    built.update(spec.stillTime, true)
    const boothX = namedChildren(built.scene, 'booth')[0].position.x
    const roots = built.scene.children.filter((child) => child.name === 'character')
    const crowd = spec.characters.filter((c) => c.activity !== 'dj').map((c, i) => ({ depth: c.depth, x: roots[i].position.x, scale: roots[i].scale.x }))
    expect(roots).toHaveLength(crowd.length)
    expect(crowd.filter((d) => d.x < boothX).length).toBeGreaterThanOrEqual(8)
    expect(crowd.filter((d) => d.x > boothX).length).toBeGreaterThanOrEqual(8)
    const xs = crowd.map((d) => d.x)
    const { left, right } = built.camera
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(0.4 * (right - left))
    const front = crowd.filter((d) => d.depth < 0.15)
    const back = crowd.filter((d) => d.depth > 0.5)
    // The booth stage is 1.25 × 1.05 local units wide: a back-row dancer never stands right before it.
    for (const d of back) expect(Math.abs(d.x - boothX)).toBeGreaterThan(0.66 * CHARACTER_SCALE)
    expect(Math.min(...front.map((d) => d.scale))).toBeGreaterThan(Math.max(...back.map((d) => d.scale)))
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

// 003 T071: rare gags (FR-031). The renderer drives them through the player each kind registers on
// its prop groups; these tests stand in for the renderer, so no WebGL is needed.

/** Meshes under `root` drawn now: visible themselves and through every ancestor. */
function shownMeshesIn(root: THREE.Object3D): THREE.Mesh[] {
  const shown: THREE.Mesh[] = []
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    for (let node: THREE.Object3D | null = child; node; node = node.parent) if (!node.visible) return
    shown.push(child)
  })
  return shown
}

/** Meshes drawn now under any object named `gag-<kind>` (or any gag object when `kind` is omitted). */
function shownGagMeshes(scene: THREE.Object3D, kind?: Gag): THREE.Mesh[] {
  const roots: THREE.Object3D[] = []
  scene.traverse((child) => {
    if (kind ? child.name === `gag-${kind}` : child.name.startsWith('gag-')) roots.push(child)
  })
  return [...new Set(roots.flatMap(shownMeshesIn))]
}

interface GagCase {
  name: string
  gag: Gag
  spec: SceneSpec
  /** Circus gags: the performer playing it, when the troupe has one (else a guest act pops in). */
  performer?: Activity
}

// T081: a 5-day troupe (9 acts) almost always holds every act, so a troupe without one is a short one.
function circusSpec(has: Activity, wanted: boolean): SceneSpec {
  for (const days of [5, 2]) {
    for (const festivalId of IDS) {
      const spec = sceneSpec(input(festivalId, { days }))
      if (spec.kind === 'circus' && spec.characters.some((c) => c.activity === has) === wanted) return spec
    }
  }
  throw new Error(`no seeded circus ${wanted ? 'with' : 'without'} ${has}`)
}

const GAG_CASES: GagCase[] = [
  { name: 'confetti on a dancefloor', gag: 'confetti', spec: specOfKind('dancefloor') },
  { name: 'cannonball splash on a river', gag: 'cannonballSplash', spec: specOfKind('river') },
  { name: 'juggler drop by the troupe juggler', gag: 'jugglerDrop', spec: circusSpec('juggler', true), performer: 'juggler' },
  { name: 'juggler drop by a guest juggler', gag: 'jugglerDrop', spec: circusSpec('juggler', false) },
  { name: 'slackline fall by the troupe slackliner', gag: 'slacklineFall', spec: circusSpec('slackline', true), performer: 'slackline' },
  { name: 'slackline fall by a guest slackliner', gag: 'slacklineFall', spec: circusSpec('slackline', false) },
]

const PHASES = [0.1, 0.35, 0.6, 0.85]

describe('scene gags', () => {
  // Given le calendrier de gags d'un SceneSpec
  // When on lit le gag joué à différents instants du temps moteur
  // Then il joue de at à at + GAG_S, rien avant ni après, et revient toutes les 600 s
  test('playingGag follows the schedule on the engine time modulo 600 s', () => {
    const { gags } = specOfKind('circus')
    const [first] = gags
    expect(GAG_S).toBeGreaterThan(0.5)
    expect(GAG_S).toBeLessThan(3.4)
    expect(playingGag(gags, first.at - 0.1)).toBeNull()
    expect(playingGag(gags, first.at + 0.5)).toEqual({ kind: first.kind, u: expect.closeTo(0.5 / GAG_S, 5) })
    expect(playingGag(gags, first.at + GAG_S + 0.05)).toBeNull()
    expect(playingGag(gags, 600 + first.at + 0.5)?.kind).toBe(first.kind)
    expect(playingGag(gags, 1800 + first.at + 1)?.kind).toBe(first.kind)
    for (const gag of gags) expect(playingGag(gags, gag.at + 0.2)?.kind).toBe(gag.kind)
    expect(playingGag([], first.at + 0.5)).toBeNull()
    // A player's scratch is filled in place, so the frame loop allocates nothing while a gag plays.
    const out = { kind: first.kind, u: 0 }
    expect(playingGag(gags, first.at + 0.5, out)).toBe(out)
    expect(out.u).toBeCloseTo(0.5 / GAG_S, 5)
    expect(playingGag(gags, first.at - 0.1, out)).toBeNull()
  })

  // Given une scène de chaque gag, avec ou sans l'artiste qui le joue
  // When le renderer annonce le gag à plusieurs instants puis l'arrête (null, comme en mode immobile)
  // Then le gag se voit à chaque instant, puis plus rien du gag ne se voit
  test.each(GAG_CASES)('$name shows while set and vanishes once cleared', ({ gag, spec }) => {
    const built = buildScene(spec, { width: 540, height: 130, freeHeight: 70 })
    const player = gagPlayerOf(built.scene.children)
    expect(player, 'a gag player registered on the prop groups').toBeDefined()
    expect(player?.spec).toBe(spec)
    built.update(spec.stillTime, true)
    expect(shownGagMeshes(built.scene)).toEqual([])
    for (const u of PHASES) {
      player?.set({ kind: gag, u })
      built.update(spec.gags[0].at + u * GAG_S)
      expect(shownGagMeshes(built.scene, gag).length, `${gag} at u=${u}`).toBeGreaterThan(0)
    }
    player?.set(null)
    built.update(spec.stillTime, true)
    expect(shownGagMeshes(built.scene)).toEqual([])
  })

  // Given un cirque avec ou sans jongleur (ou funambule)
  // When le gag de cet artiste joue
  // Then c'est l'artiste de la troupe qui le joue s'il existe, sinon un invité surgit (jamais les deux)
  test.each(GAG_CASES.filter((c) => c.gag !== 'confetti' && c.gag !== 'cannonballSplash'))('$name: who plays it', ({ gag, spec, performer }) => {
    const built = buildScene(spec, { width: 540, height: 130, freeHeight: 70 })
    gagPlayerOf(built.scene.children)?.set({ kind: gag, u: 0.6 })
    built.update(spec.gags[0].at + 0.6 * GAG_S)
    const guests = namedChildren(built.scene, 'gag-guest').filter((guest) => shownMeshesIn(guest).length > 0)
    const inTroupe = shownGagMeshes(built.scene, gag).filter((m) => {
      for (let node: THREE.Object3D | null = m; node; node = node.parent) if (node.name === 'character') return true
      return false
    })
    if (performer) {
      expect(guests).toEqual([])
      expect(inTroupe.length).toBeGreaterThan(0)
    } else {
      expect(guests).toHaveLength(1)
      expect(inTroupe).toEqual([])
    }
  })

  // Given chaque gag sur la plus petite zone (72 px), une journée et une semaine large à 1920 px
  // When il joue du début à la fin
  // Then chacun de ses maillages visibles reste dans la largeur et au-dessus du bas de la zone
  test.each(GAG_CASES)('$name stays inside the stage at every size', ({ gag, spec }) => {
    const built = buildScene(spec)
    const player = gagPlayerOf(built.scene.children)
    for (const size of [{ width: 72, height: 120, freeHeight: 60 }, { width: 150, height: 120, freeHeight: 60 }, { width: 1300, height: 190, freeHeight: 110 }]) {
      built.setSize(size)
      for (let u = 0.02; u < 1; u += 0.06) {
        player?.set({ kind: gag, u })
        built.update(spec.gags[0].at + u * GAG_S)
        built.scene.updateMatrixWorld(true)
        const { left, right } = built.camera
        for (const mesh of shownGagMeshes(built.scene, gag)) {
          const at = mesh.getWorldPosition(new THREE.Vector3())
          const where = `${gag} at ${size.width} px, u=${u.toFixed(2)}`
          expect(at.x, where).toBeGreaterThanOrEqual(left)
          expect(at.x, where).toBeLessThanOrEqual(right)
          expect(at.clone().project(built.camera).y, where).toBeGreaterThan(-1)
        }
      }
    }
  })
})

// 003 perf pass (lane A): how the scenes are drawn changed (baked props, shared face, cropped sky),
// never what is drawn. These pin the draw savings and that the proxies still describe every pixel.

/** A prop group's own meshes, any layer (baked parts stay on layer 1 as proxies); characters and gag
 *  extras inside it (circus guests) left out. */
function propMeshesIn(node: THREE.Object3D, found: THREE.Mesh[] = []): THREE.Mesh[] {
  if (node.name === 'character' || node.name.startsWith('gag-')) return found
  if (node instanceof THREE.Mesh) found.push(node)
  for (const child of node.children) propMeshesIn(child, found)
  return found
}

// Draws left per prop mesh after baking: lycra petals, sails and flags (two-sided, translucent) and
// mapped fabrics keep their own draws, so the dancefloor keeps more.
const DRAWN_SHARE: Record<SceneKind, number> = { dancefloor: 0.65, circus: 0.5, river: 0.5 }

/** sRGB hexes of a baked mesh's per-vertex colours (stored linear, as the materials hold them). */
function vertexColorsOf(mesh: THREE.Mesh): Set<string> {
  const colors = mesh.geometry.getAttribute('color')
  const found = new Set<string>()
  const color = new THREE.Color()
  for (let i = 0; i < colors.count; i++) found.add('#' + color.setRGB(colors.getX(i), colors.getY(i), colors.getZ(i), THREE.LinearSRGBColorSpace).getHexString().toUpperCase())
  return found
}

function vertexCount(geometry: THREE.BufferGeometry): number {
  return geometry.getAttribute('position').count
}

describe('draw cost (003 perf pass)', () => {
  // Given chaque genre de scène à la largeur d'une semaine
  // When on compare les meshes dessinés des accessoires à ceux du graphe
  // Then les pièces fixes sont fusionnées : au moins deux fois moins de draws, et chaque mesh fusionné
  //      porte exactement les couleurs et les sommets de ses pièces (proxies hors calque 0)
  test.each(KINDS)('%s props bake their rigid parts into vertex-colour meshes', (kind) => {
    const spec = specOfKind(kind, { days: 7, camping: kind === 'river' })
    const built = buildScene(spec, { width: 1300, height: 190, freeHeight: 110 })
    let all = 0
    let drawn = 0
    for (const prop of spec.props) {
      const group = namedChildren(built.scene, prop)[0]
      const own = propMeshesIn(group)
      const shown = own.filter((mesh) => mesh.layers.isEnabled(0))
      all += own.length
      drawn += shown.length
      // Nothing bakeable left: a rigid part still drawn on its own is the only one of its kind there.
      for (const type of ['MeshToonMaterial', 'MeshBasicMaterial']) {
        const alone = shown.filter((mesh) => mesh.userData.rigid === true && mesh.name !== 'baked' && (mesh.material as THREE.Material).type === type)
        expect(alone.length, `${prop} ${type}`).toBeLessThanOrEqual(1)
      }
      for (const baked of namedChildren(group, 'baked')) {
        if (!(baked instanceof THREE.Mesh)) throw new Error('baked is a mesh')
        const material = baked.material as THREE.MeshBasicMaterial
        expect(material.vertexColors, prop).toBe(true)
        expect(colorOf(material), prop).toBe(goldenHour.WHITE)
        // Its proxies: the rigid meshes of the same group taken off the camera's layer, same shading kind.
        const proxies: THREE.Mesh[] = []
        group.traverse((child) => {
          if (child instanceof THREE.Mesh && child.userData.rigid === true && !child.layers.isEnabled(0) && child.material.type === material.type) proxies.push(child)
        })
        expect(proxies.length, prop).toBeGreaterThan(1)
        expect(vertexColorsOf(baked), prop).toEqual(new Set(proxies.map((proxy) => colorOf(proxy.material as THREE.Material))))
        expect(vertexCount(baked.geometry), prop).toBe(proxies.reduce((sum, proxy) => sum + vertexCount(proxy.geometry), 0))
      }
    }
    expect(drawn, kind).toBeLessThanOrEqual(all * DRAWN_SHARE[kind])
  })

  // Given un cirque avec guirlande
  // When on l'anime
  // Then les halos sont un seul draw instancié (un par lampion), centrés sous chaque ampoule, et pulsent
  test('festoon halos are one instanced draw that pulses under each bulb', () => {
    const spec = IDS.map((id) => sceneSpec(input(id, { days: 3 }))).find((s) => s.kind === 'circus' && s.props.includes('festoon'))
    if (!spec) throw new Error('no seeded id rolls a circus festoon')
    const built = buildScene(spec, { width: 525, height: 130, freeHeight: 70 })
    const group = namedChildren(built.scene, 'festoon')[0]
    const halos: THREE.InstancedMesh[] = []
    group.traverse((child) => {
      if (child instanceof THREE.InstancedMesh) halos.push(child)
    })
    expect(halos).toHaveLength(1)
    const bulbs: THREE.Mesh[] = []
    group.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry.type === 'SphereGeometry' && child.userData.rigid === true) bulbs.push(child)
    })
    expect(halos[0].count).toBe(bulbs.length)
    const sizes = (time: number) => {
      built.update(time)
      const matrix = new THREE.Matrix4()
      const at = new THREE.Vector3()
      return bulbs.map((bulb, i) => {
        halos[0].getMatrixAt(i, matrix)
        at.setFromMatrixPosition(matrix)
        expect(at.x).toBeCloseTo(bulb.position.x, 6)
        expect(at.y).toBeCloseTo(bulb.position.y, 6)
        return matrix.elements[0]
      })
    }
    expect(sizes(1)).not.toEqual(sizes(1.4))
  })

  // Given une scène construite puis redimensionnée, puis libérée
  // When la mise en page refait les accessoires
  // Then les géométries fusionnées de la mise en page précédente sont libérées, puis les dernières au dispose
  test.each(KINDS)('%s frees its baked geometries on re-layout and dispose', (kind) => {
    const spec = specOfKind(kind, { days: 5, camping: kind === 'river' })
    const built = buildScene(spec, { width: 900, height: 130, freeHeight: 70 })
    const bakedNow = () => namedChildren(built.scene, 'baked').map((mesh) => (mesh as THREE.Mesh).geometry)
    const first = bakedNow()
    expect(first.length).toBeGreaterThan(0)
    const freed = first.map((geometry) => vi.spyOn(geometry, 'dispose'))
    built.setSize({ width: 1300, height: 190, freeHeight: 110 })
    for (const spy of freed) expect(spy).toHaveBeenCalled()
    const last = bakedNow().map((geometry) => vi.spyOn(geometry, 'dispose'))
    built.dispose()
    for (const spy of last) expect(spy).toHaveBeenCalled()
  })

  // Given les personnages d'une scène
  // When on lit les meshes de leur visage
  // Then yeux et sourire sont un seul mesh encre, les joues un seul mesh blush, partagés par tous
  test('every face is two shared draws: ink (eyes and smile) and blush (cheeks)', () => {
    const { scene } = buildScene(specOfKind('dancefloor'))
    const ink = new Set<THREE.BufferGeometry>()
    const blush = new Set<THREE.BufferGeometry>()
    for (const character of namedChildren(scene, 'character')) {
      // Any layer: the ink face may be drawn as an instance of the shared geometry (G1).
      const face: THREE.Mesh[] = []
      character.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial && child.geometry.type === 'BufferGeometry') face.push(child)
      })
      expect(face).toHaveLength(2)
      for (const mesh of face) ((mesh.material as THREE.Material).transparent ? blush : ink).add(mesh.geometry)
    }
    expect(ink.size).toBe(1)
    expect(blush.size).toBe(1)
  })

  // Given la scène de chaque genre
  // When on lit le ciel et les tissus translucides
  // Then le ciel est opaque, testé en profondeur et dessiné après tout autre opaque ; un lycra translucide
  //      est dessiné en une passe
  test.each(KINDS)('%s sky draws last among opaque objects and translucent lycra in one pass', (kind) => {
    const { scene } = buildScene(specOfKind(kind))
    const sky = namedChildren(scene, 'sky')[0] as THREE.Mesh
    const skyMaterial = sky.material as THREE.ShaderMaterial
    expect(skyMaterial.transparent).toBe(false)
    expect(skyMaterial.depthTest).toBe(true)
    expect(skyMaterial.depthWrite).toBe(false)
    scene.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || child === sky) return
      const material = child.material as THREE.Material
      if (!material.transparent) expect(child.renderOrder).toBeLessThan(sky.renderOrder)
      if (material.side === THREE.DoubleSide && material.transparent && material instanceof THREE.MeshToonMaterial) expect(material.forceSinglePass).toBe(true)
    })
  })

  // Given plus de chapiteaux aux couleurs mélangées qu'il n'en tient dans le cache
  // When on les construit l'un après l'autre
  // Then les plus anciennes textures sont libérées et le dernier chapiteau reste en cache (P17)
  test('big-top fabrics are capped: the oldest textures are freed, the latest stay cached', () => {
    const freed = vi.spyOn(THREE.DataTexture.prototype, 'dispose')
    const walls = new Set<THREE.Material>()
    let last: THREE.Material | null = null
    for (let seed = 1; seed <= 100; seed++) {
      const tent = hippieTent(mulberry32(seed * 7919))
      last = (tent.obj.children[0] as THREE.Mesh).material as THREE.Material
      walls.add(last)
    }
    // Two fabrics (walls and roof) per distinct palette order, RAINBOW_CAP kept.
    expect(freed.mock.calls.length).toBeGreaterThanOrEqual(2 * walls.size - RAINBOW_CAP)
    expect((hippieTent(mulberry32(100 * 7919)).obj.children[0] as THREE.Mesh).material).toBe(last)
    freed.mockRestore()
  })
})

describe('frame loop', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  // Given la boucle d'animation qui tourne image après image
  // When une image arrive plus d'une seconde après la précédente (onglet repris, horloge sautée)
  // Then elle est passée comme une première image (aucun écart pour le gouverneur), les suivantes non
  test('a frame gap over 1 s reaches the frame as a first frame', () => {
    const queued: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => queued.push(callback))
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const seen: [number, number | undefined][] = []
    const loop = createFrameLoop((now, gap) => seen.push([now, gap]), () => 32)
    loop.start()
    for (const now of [1000, 1040, 6040, 6080, 7080, 8081]) queued.shift()?.(now)
    loop.stop()
    expect(seen).toEqual([
      [1000, undefined],
      [1040, 40],
      [6040, undefined],
      [6080, 40],
      [7080, 1000],
      [8081, undefined],
    ])
  })
})
