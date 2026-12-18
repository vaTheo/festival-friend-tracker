import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { DUSK, SAND, TERRACOTTA, WHITE } from '@/domain/golden-hour'
import { ITEM_KEYS, type ItemKey } from '@/domain/outfit'
import { PERSON_COLORS } from '@/domain/palette'
import type { CastMember } from '@/domain/scene-people'
import { createCastDraw, hasMultiDraw } from '@/features/scenes/engine/batching'
import { createCharacterInstances } from '@/features/scenes/engine/character-instancing'
import { BATCH_NORMAL, INSTANCE_NORMAL, patchBatchShader, patchInstanceShader } from '@/features/scenes/engine/draw-helpers'
import { createFxInstances, createStageBatch } from '@/features/scenes/engine/stage-batch'
import { createCharacter } from '@/features/scenes/engine/characters'
import { toon, toonVertexColors } from '@/features/scenes/engine/materials'
import type { Character } from '@/features/scenes/engine/scenario'

// 006 T106 (research R7, FR-039): with WEBGL_multi_draw every plain opaque part of the cast root is
// one BatchedMesh instance (opt `batchall`) and the transparent character parts are instanced per
// (geometry, material) back to front (opt `fxinst`); without it the 003 instancing draws the opaque
// character parts. No WebGL: the batch buffers are read back and compared with their sources.

const PEOPLE: CastMember[] = [
  { personId: 'p-anna', colour: '#DC2626', name: 'Anna', look: '#DC2626|none' },
  { personId: 'p-ben', colour: '#2563EB', name: 'Ben', look: '#2563EB|none' },
  { personId: 'p-chloe', colour: '#16A34A', name: 'Chloé', look: '#16A34A|none' },
]

interface Fixture {
  root: THREE.Group
  camera: THREE.OrthographicCamera
  /** A held prop outside any character: batched with multi-draw, its own draw otherwise. */
  prop: THREE.Mesh
  /** Unlit (ink) prop. */
  ink: THREE.Mesh
  /** Vertex-colour prop (merged look). */
  baked: THREE.Mesh
  /** A swarm: three instances, the middle one cleared (zero scale), each tinted. */
  swarm: THREE.InstancedMesh
  /** Transparent, outside any character: never batched. */
  veil: THREE.Mesh
}

function fixture(): Fixture {
  const root = new THREE.Group()
  root.name = 'cast'
  PEOPLE.forEach((person, i) => {
    const c = createCharacter(person, i)
    c.root.position.set(i - 1, 0, -0.2 * i)
    c.root.rotation.y = 0.3 * i
    root.add(c.root)
  })
  const box = new THREE.BoxGeometry(0.1, 0.1, 0.1)
  const prop = new THREE.Mesh(box, toon(SAND))
  prop.position.set(0.4, 0.2, 0)
  const ink = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshBasicMaterial({ color: DUSK }))
  ink.position.set(-0.4, 0.3, 0.1)
  const bakedGeometry = new THREE.BoxGeometry(0.2, 0.1, 0.1)
  bakedGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(bakedGeometry.getAttribute('position').count * 3).fill(0.5), 3))
  const baked = new THREE.Mesh(bakedGeometry, toonVertexColors())
  baked.position.set(0, 0.5, -0.5)
  const swarm = new THREE.InstancedMesh(box, toon(TERRACOTTA), 3)
  swarm.position.set(0, 1, 0)
  const m = new THREE.Matrix4()
  swarm.setMatrixAt(0, m.makeTranslation(0.1, 0, 0))
  swarm.setMatrixAt(1, m.makeScale(0, 0, 0))
  swarm.setMatrixAt(2, m.makeTranslation(-0.1, 0.2, 0))
  for (let i = 0; i < 3; i++) swarm.setColorAt(i, new THREE.Color(0.5, 1, 0.25))
  const veil = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: SAND, transparent: true, opacity: 0.5 }))
  root.add(prop, ink, baked, swarm, veil)
  root.updateMatrixWorld(true)
  const camera = new THREE.OrthographicCamera(-2, 2, 1, -1, 0.1, 50)
  camera.position.set(0, 0, 10)
  camera.updateMatrixWorld()
  return { root, camera, prop, ink, baked, swarm, veil }
}

function inCharacter(object: THREE.Object3D): boolean {
  for (let node = object.parent; node; node = node.parent) if (node.name === 'character') return true
  return false
}

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = []
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) found.push(o as THREE.Mesh)
  })
  return found
}

function opaque(mesh: THREE.Mesh): boolean {
  return !(mesh.material as THREE.Material).transparent
}

function shown(object: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return false
  return true
}

function batchOf(group: THREE.Object3D): THREE.BatchedMesh {
  const found: THREE.BatchedMesh[] = []
  group.traverse((o) => {
    if ((o as THREE.BatchedMesh).isBatchedMesh) found.push(o as THREE.BatchedMesh)
  })
  expect(found).toHaveLength(1)
  return found[0]
}

function instancedIn(group: THREE.Object3D): THREE.InstancedMesh[] {
  const found: THREE.InstancedMesh[] = []
  group.traverse((o) => {
    if ((o as THREE.InstancedMesh).isInstancedMesh) found.push(o as THREE.InstancedMesh)
  })
  return found
}

describe('fallback choice', () => {
  // Given un renderer avec ou sans WEBGL_multi_draw
  // When le stage choisit son dessin
  // Then le lot multi-draw seulement si l'extension existe
  test('multi-draw only where the browser has WEBGL_multi_draw', () => {
    const asked: string[] = []
    const renderer = (has: boolean) => ({
      extensions: {
        has(name: string) {
          asked.push(name)
          return has
        },
      },
    })
    expect(hasMultiDraw(renderer(true))).toBe(true)
    expect(hasMultiDraw(renderer(false))).toBe(false)
    expect(asked).toEqual(['WEBGL_multi_draw', 'WEBGL_multi_draw'])
  })

  test('with multi-draw: one BatchedMesh for every opaque part, instanced transparent character parts', () => {
    const { root, camera } = fixture()
    const draw = createCastDraw(root, true)
    draw.sync(camera)
    expect(draw.group.name).toBe('cast-draw')
    const batch = batchOf(draw.group)
    // Every plain opaque mesh of the root (characters and props, swarm instances counted one by one).
    const sources = meshes(root).filter((m) => opaque(m) && !(m as THREE.InstancedMesh).isInstancedMesh)
    expect(batch.instanceCount).toBe(sources.length + 3)
    const fx = instancedIn(draw.group)
    expect(fx.length).toBeGreaterThan(0)
    for (const mesh of fx) expect((mesh.material as THREE.Material).transparent).toBe(true)
  })

  test('without multi-draw: no BatchedMesh, the opaque character parts instanced, everything else drawn by itself', () => {
    const { root, camera, prop, ink, baked, swarm, veil } = fixture()
    const draw = createCastDraw(root, false)
    draw.sync(camera)
    let batched = 0
    draw.group.traverse((o) => {
      if ((o as THREE.BatchedMesh).isBatchedMesh) batched++
    })
    expect(batched).toBe(0)
    for (const mesh of instancedIn(draw.group)) expect((mesh.material as THREE.Material).transparent).toBe(false)
    for (const mesh of [prop, ink, baked, swarm, veil]) expect(mesh.layers.isEnabled(0)).toBe(true)
  })

  // Given les deux chemins
  // When on compte qui dessine chaque maillage
  // Then chaque maillage visible est dessiné exactement une fois (même image), jamais deux
  test.each([true, false])('each mesh is drawn exactly once (multi-draw %s)', (multiDraw) => {
    const { root, camera } = fixture()
    const draw = createCastDraw(root, multiDraw)
    draw.sync(camera)
    const instanced = instancedIn(draw.group)
    const batch = multiDraw ? batchOf(draw.group) : null
    const byDrawer = batch ? batch.instanceCount : 0
    const sourceCount = meshes(root).reduce((n, m) => {
      if (m.layers.isEnabled(0)) return n
      return n + ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1)
    }, 0)
    const fromInstances = instanced.reduce((n, mesh) => n + mesh.count, 0)
    expect(byDrawer + fromInstances).toBe(sourceCount)
    for (const m of meshes(root)) expect(m.layers.isEnabled(0) !== m.layers.isEnabled(1)).toBe(true)
  })
})

describe('stage batch (batchall)', () => {
  // Given une racine avec personnages, accessoires, un essaim instancié et un voile transparent
  // When le lot est synchronisé
  // Then chaque instance porte la matrice monde et la couleur de sa source, encre en alpha négatif
  test('instances carry the source matrix and colour; unlit parts are marked with a negative alpha', () => {
    const { root, camera, prop, ink, baked, veil } = fixture()
    const drawer = createStageBatch(root)
    drawer.sync(camera)
    const batch = batchOf(drawer.group)
    expect(veil.layers.isEnabled(0)).toBe(true)
    const slots = meshes(root).filter((m) => m.layers.isEnabled(1) && !(m as THREE.InstancedMesh).isInstancedMesh)
    const matrix = new THREE.Matrix4()
    const tint = new THREE.Vector4()
    // Plain meshes come first in graph order: the slot id is the position among them (swarm last).
    slots.forEach((source, id) => {
      batch.getMatrixAt(id, matrix)
      // A hidden part (the asleep face of a chibi awake) keeps no matrix: it is not drawn.
      expect(batch.getVisibleAt(id)).toBe(shown(source))
      if (shown(source)) expect(matrix.elements).toEqual(source.matrixWorld.elements.map(Math.fround))
      batch.getColorAt(id, tint)
      const colour = (source.material as THREE.MeshBasicMaterial).color
      expect([tint.x, tint.y, tint.z]).toEqual([colour.r, colour.g, colour.b].map(Math.fround))
      expect(tint.w).toBe(source.material instanceof THREE.MeshBasicMaterial ? -1 : 1)
    })
    expect(slots).toContain(prop)
    expect(slots).toContain(ink)
    expect(slots).toContain(baked)
    expect(slots.filter(inCharacter).length).toBeGreaterThan(PEOPLE.length * 8)
  })

  test('a swarm instance is the swarm matrix times its own, tinted by its instance colour; a cleared one is not drawn', () => {
    const { root, camera, swarm } = fixture()
    const drawer = createStageBatch(root)
    drawer.sync(camera)
    const batch = batchOf(drawer.group)
    const first = batch.instanceCount - 3
    const matrix = new THREE.Matrix4()
    const own = new THREE.Matrix4()
    const tint = new THREE.Vector4()
    for (const i of [0, 2]) {
      batch.getMatrixAt(first + i, matrix)
      swarm.getMatrixAt(i, own)
      expect(matrix.elements).toEqual(own.premultiply(swarm.matrixWorld).elements.map(Math.fround))
      batch.getColorAt(first + i, tint)
      const base = (swarm.material as THREE.MeshToonMaterial).color
      expect(tint.x).toBeCloseTo(base.r * 0.5, 6)
      expect(tint.y).toBeCloseTo(base.g, 6)
      expect(tint.z).toBeCloseTo(base.b * 0.25, 6)
      expect(batch.getVisibleAt(first + i)).toBe(true)
    }
    expect(batch.getVisibleAt(first + 1)).toBe(false)
  })

  test('a hidden part is not drawn, and is drawn again when shown', () => {
    const { root, camera } = fixture()
    const drawer = createStageBatch(root)
    drawer.sync(camera)
    const batch = batchOf(drawer.group)
    const character = root.children[1]
    character.visible = false
    drawer.sync(camera)
    const slots = meshes(root).filter((m) => m.layers.isEnabled(1) && !(m as THREE.InstancedMesh).isInstancedMesh)
    slots.forEach((source, id) => expect(batch.getVisibleAt(id)).toBe(shown(source)))
    expect(slots.some((s) => !shown(s))).toBe(true)
    character.visible = true
    drawer.sync(camera)
    slots.forEach((source, id) => expect(batch.getVisibleAt(id)).toBe(shown(source)))
    expect(slots.filter((s) => !shown(s)).every((s) => s.name === 'face-asleep')).toBe(true)
  })

  test('a swapped material recolours its instance; a material the batch cannot draw sends the part back to its own draw', () => {
    const { root, camera, prop } = fixture()
    const drawer = createStageBatch(root)
    drawer.sync(camera)
    const batch = batchOf(drawer.group)
    const id = meshes(root)
      .filter((m) => m.layers.isEnabled(1) && !(m as THREE.InstancedMesh).isInstancedMesh)
      .indexOf(prop)
    prop.material = toon(TERRACOTTA)
    drawer.sync(camera)
    const tint = new THREE.Vector4()
    batch.getColorAt(id, tint)
    expect(tint.x).toBe(Math.fround(toon(TERRACOTTA).color.r))
    prop.material = new THREE.MeshBasicMaterial({ color: SAND, transparent: true, opacity: 0.5 })
    drawer.sync(camera)
    expect(prop.layers.isEnabled(0)).toBe(true)
    expect(batch.getVisibleAt(id)).toBe(false)
  })

  test('dispose frees the batch and gives every source back its own draw', () => {
    const { root, camera } = fixture()
    const drawer = createStageBatch(root)
    drawer.sync(camera)
    let freed = false
    batchOf(drawer.group).addEventListener('dispose', () => {
      freed = true
    })
    drawer.dispose()
    expect(freed).toBe(true)
    for (const m of meshes(root)) expect(m.layers.isEnabled(0)).toBe(true)
  })

  test('an empty root makes no batch', () => {
    const drawer = createStageBatch(new THREE.Group())
    drawer.sync(new THREE.OrthographicCamera())
    expect(drawer.group.children).toHaveLength(0)
    drawer.dispose()
  })
})

describe('transparent character parts (fxinst)', () => {
  // Given trois personnages à des profondeurs différentes
  // When les parties transparentes sont instanciées
  // Then une instance par partie visible, écrites du plus loin au plus près (tri de three)
  test('one instanced draw per (geometry, material), written back to front, hidden parts left out', () => {
    const { root, camera, veil } = fixture()
    const drawer = createFxInstances(root)
    drawer.sync(camera)
    expect(veil.layers.isEnabled(0)).toBe(true)
    const fx = instancedIn(drawer.group)
    const sources = meshes(root).filter((m) => inCharacter(m) && !opaque(m))
    expect(sources.length).toBeGreaterThanOrEqual(PEOPLE.length)
    expect(fx.reduce((n, mesh) => n + mesh.count, 0)).toBe(sources.length)
    const matrix = new THREE.Matrix4()
    const at = new THREE.Vector3()
    for (const mesh of fx) {
      const zs: number[] = []
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        zs.push(at.setFromMatrixPosition(matrix).z)
      }
      // The camera looks down -z: farther first is smaller world z first.
      expect(zs).toEqual([...zs].sort((a, b) => a - b))
    }
    root.children[0].visible = false
    drawer.sync(camera)
    expect(fx.reduce((n, mesh) => n + mesh.count, 0)).toBe(sources.filter(shown).length)
  })
})

describe('fallback instancing', () => {
  test('one instance per opaque character part, colour and matrix of its source', () => {
    const { root } = fixture()
    const drawer = createCharacterInstances(root)
    drawer.sync()
    const sources = meshes(root).filter((m) => inCharacter(m) && m.layers.isEnabled(1))
    expect(sources.length).toBeGreaterThan(PEOPLE.length * 8)
    const fx = instancedIn(drawer.group)
    expect(fx.reduce((n, mesh) => n + mesh.count, 0)).toBe(sources.length)
    const matrix = new THREE.Matrix4()
    const colour = new THREE.Color()
    for (const mesh of fx) {
      const own = sources.filter((s) => s.geometry === mesh.geometry && (s.material instanceof THREE.MeshBasicMaterial) === (mesh.material instanceof THREE.MeshBasicMaterial))
      own.forEach((source, i) => {
        mesh.getMatrixAt(i, matrix)
        // A hidden part (the asleep face of a chibi awake) is scaled to nothing.
        const want = shown(source) ? source.matrixWorld : new THREE.Matrix4().makeScale(0, 0, 0)
        expect(matrix.elements).toEqual(want.elements.map(Math.fround))
        mesh.getColorAt(i, colour)
        expect(colour.getHex()).toBe((source.material as THREE.MeshBasicMaterial).color.getHex())
      })
    }
  })
})

describe('three shader chunk guard', () => {
  // Given la version de three installée
  // When les chunks que draw-helpers.ts remplace sont relus
  // Then ils contiennent encore le texte remplacé ; sinon ce test échoue avant toute image fausse
  test('three still ships the normal code and the includes the patches replace', () => {
    expect(THREE.ShaderChunk.defaultnormal_vertex).toContain(BATCH_NORMAL)
    expect(THREE.ShaderChunk.defaultnormal_vertex).toContain(INSTANCE_NORMAL)
    expect(THREE.ShaderLib.toon.vertexShader).toContain('#include <defaultnormal_vertex>')
    expect(THREE.ShaderLib.toon.vertexShader).toContain('#include <color_vertex>')
    expect(THREE.ShaderLib.toon.fragmentShader).toContain('#include <opaque_fragment>')
  })

  test('the patches write the exact normal and the unlit mark into the toon program', () => {
    const batched = patchBatchShader({ vertexShader: THREE.ShaderLib.toon.vertexShader, fragmentShader: THREE.ShaderLib.toon.fragmentShader })
    expect(batched.vertexShader).not.toContain('#include <defaultnormal_vertex>')
    expect(batched.vertexShader).toContain('transpose( inverse( mat3( batchingMatrix ) ) )')
    expect(batched.vertexShader).not.toContain(BATCH_NORMAL)
    expect(batched.vertexShader).toContain('vUnlit = vColor.a < 0.0')
    expect(batched.fragmentShader).toContain('if ( vUnlit > 0.5 ) outgoingLight = diffuseColor.rgb;')
    const instanced = patchInstanceShader({ vertexShader: THREE.ShaderLib.toon.vertexShader, fragmentShader: '' })
    expect(instanced.vertexShader).toContain('transpose( inverse( mat3( instanceMatrix ) ) )')
    expect(instanced.vertexShader).not.toContain(INSTANCE_NORMAL)
  })

  test('a renamed chunk throws instead of drawing a silently wrong picture', () => {
    expect(() => patchBatchShader({ vertexShader: 'void main() {}', fragmentShader: '' })).toThrow(/three changed/)
    expect(() => patchInstanceShader({ vertexShader: 'void main() {}', fragmentShader: '' })).toThrow(/three changed/)
  })

  test('the batch material keeps the toon look in white with vertex colours', () => {
    const { root, camera } = fixture()
    const drawer = createStageBatch(root)
    drawer.sync(camera)
    const material = batchOf(drawer.group).material as THREE.MeshToonMaterial
    expect(material).toBeInstanceOf(THREE.MeshToonMaterial)
    expect(material.vertexColors).toBe(true)
    expect(material.color.getHex()).toBe(new THREE.Color(WHITE).getHex())
    expect(material.gradientMap).toBe(toon(WHITE).gradientMap)
  })
})

// 007 T146 (research R19): outfit items are vertex-coloured (lit `rim-vc`, unlit when they glow). With
// multi-draw they join the stage batch; without it each item geometry is one instanced draw per stage,
// never one per wearer. Each character holds at most six scene-graph nodes for its item.
describe('outfit items cost no draw per wearer', () => {
  const COSTLY: readonly ItemKey[] = ['wings', 'totem', 'poi']

  /** `n` people each wearing `item` (null: plain), posed and dressed as a stage does; `glow` = "after". */
  function wearing(n: number, item: ItemKey | null, glow = false): { root: THREE.Group; camera: THREE.OrthographicCamera; characters: Character[] } {
    const root = new THREE.Group()
    const characters: Character[] = []
    for (let i = 0; i < n; i++) {
      const colour = PERSON_COLORS[i % PERSON_COLORS.length]
      const outfit = { shirt: colour, item: item ?? 'none', skin: null, hair: null } as const
      const c = createCharacter({ personId: `p-${i}`, colour, name: `P${i}`, look: `${colour}|${item ?? 'none'}` }, i, { outfit }, glow)
      c.place(i * 0.5 - n * 0.25, -0.05 * i)
      root.add(c.root)
      characters.push(c)
    }
    root.updateMatrixWorld(true)
    const camera = new THREE.OrthographicCamera(-5, 5, 2, -2, 0.1, 50)
    camera.position.set(0, 0, 10)
    camera.updateMatrixWorld()
    return { root, camera, characters }
  }

  /** Draw calls of the cast: the drawer's own meshes plus every source still drawn by itself. */
  function draws(root: THREE.Object3D, group: THREE.Object3D): number {
    let n = 0
    group.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.BatchedMesh).isBatchedMesh) n++
    })
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.layers.isEnabled(0) && shown(o)) n++
    })
    return n
  }

  function drawsOf(n: number, item: ItemKey | null, multiDraw: boolean, glow = false): number {
    const { root, camera } = wearing(n, item, glow)
    const draw = createCastDraw(root, multiDraw)
    draw.sync(camera)
    return draws(root, draw.group)
  }

  /** Distinct geometries of the item's pieces (held, socket and played copies included). */
  function itemGeometries(item: ItemKey): number {
    const found = new Set<THREE.BufferGeometry>()
    wearing(1, item).root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.userData.outfit === item) found.add((o as THREE.Mesh).geometry)
    })
    return found.size
  }

  // Given 8 then 15 people each wearing wings, a totem or poi
  // When the cast is drawn with WEBGL_multi_draw
  // Then the items add no draw: the same count as the plain cast
  test.each(COSTLY.flatMap((item) => [8, 15].map((n) => [item, n] as const)))('with multi-draw: %s on %i people adds no draw', (item, n) => {
    expect(drawsOf(n, item, true)).toBe(drawsOf(n, null, true))
  })

  // Given the same casts without WEBGL_multi_draw (the 003 instancing)
  // When the cast is drawn
  // Then each item geometry adds at most one draw, whatever the number of wearers
  test.each(COSTLY.flatMap((item) => [8, 15].map((n) => [item, n] as const)))('without multi-draw: %s on %i people adds at most one draw per item geometry', (item, n) => {
    const extra = drawsOf(n, item, false) - drawsOf(n, null, false)
    expect(extra).toBeLessThanOrEqual(itemGeometries(item))
    expect(drawsOf(n, item, false)).toBe(drawsOf(1, item, false) + drawsOf(n, null, false) - drawsOf(1, null, false))
  })

  // Given the "after" ambiance (glowing pieces drawn unlit) without multi-draw
  // When fifteen people wear glow bracelets or poi
  // Then the unlit vertex-colour pieces are instanced too
  test.each(['glow-bracelets', 'poi'] as const)('without multi-draw, glowing %s pieces are instanced too', (item) => {
    expect(drawsOf(15, item, false, true) - drawsOf(15, null, false, true)).toBeLessThanOrEqual(itemGeometries(item))
  })

  // Given a fallback instance of an item piece
  // When it is synced
  // Then it draws with a white vertex-colour toon (lit) or basic (unlit) material: the baked colours as they are
  test('the fallback item instances keep the vertex colours, white per instance, lit with the rim toon', () => {
    const { root } = wearing(3, 'wings')
    const drawer = createCharacterInstances(root)
    drawer.sync()
    // Lit pieces only: the unlit vertex-coloured face (012 T4b) is checked in scene-instancing.
    const items = instancedIn(drawer.group).filter((m) => m.geometry.getAttribute('color') && m.material instanceof THREE.MeshToonMaterial)
    expect(items.length).toBeGreaterThan(0)
    for (const mesh of items) {
      const material = mesh.material as THREE.MeshToonMaterial
      expect(material.vertexColors).toBe(true)
      expect(material.color.getHex()).toBe(new THREE.Color(WHITE).getHex())
      expect(material.customProgramCacheKey()).toBe('rim-vc-instanced')
      const colour = new THREE.Color()
      mesh.getColorAt(0, colour)
      expect(colour.getHex()).toBe(new THREE.Color(WHITE).getHex())
    }
  })

  // Given every item
  // When one character wears it
  // Then the item adds at most six scene-graph nodes (held and socket copies included)
  test.each(ITEM_KEYS)('%s: at most six nodes per character', (item) => {
    let nodes = 0
    wearing(1, item).root.traverse((o) => {
      if (o.userData.outfit === item) nodes++
    })
    expect(nodes).toBeGreaterThan(0)
    expect(nodes).toBeLessThanOrEqual(6)
  })
})
