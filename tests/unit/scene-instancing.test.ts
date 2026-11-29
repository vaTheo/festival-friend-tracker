import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { sceneSpec, type SceneInput, type SceneSpec } from '@/domain/scene-spec'
import { buildScene, type BuiltScene } from '@/features/scenes/engine/build-scene'

// 003 perf pass G1: opaque chibi parts drawn as InstancedMeshes outside the stage root. No WebGL:
// the instance buffers are read back and compared with the source meshes they stand for.

const IDS = Array.from({ length: 40 }, (_, i) => `festival-${i}`)

function input(festivalId: string, overrides: Partial<SceneInput> = {}): SceneInput {
  return { festivalId, camping: false, musicStyle: 'Rock', attendeeColors: ['#E63946'], segment: 0, days: 7, ...overrides }
}

function circusSpec(): SceneSpec {
  for (const id of IDS) {
    const spec = sceneSpec(input(id, { days: 5 }))
    if (spec.kind === 'circus' && spec.characters.some((c) => c.activity === 'stilts')) return spec
  }
  throw new Error('no seeded circus with stilts')
}

const SPECS: [string, () => SceneSpec][] = [
  ['dancefloor', () => sceneSpec(input('hadra', { musicStyle: 'Psytrance' }))],
  ['circus', circusSpec],
  ['river', () => sceneSpec(input('hadra', { camping: true }))],
]

function instancedMeshes(built: BuiltScene): THREE.InstancedMesh[] {
  return built.instances.group.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh)
}

function inCharacter(object: THREE.Object3D): boolean {
  for (let node = object.parent; node; node = node.parent) if (node.name === 'character') return true
  return false
}

/** Character meshes moved to layer 1, in the order each instance stands for them (one batch per geometry and class). */
function sourcesOf(built: BuiltScene): THREE.Mesh[] {
  const sources: THREE.Mesh[] = []
  built.scene.traverse((child) => {
    if (child instanceof THREE.Mesh && inCharacter(child) && child.layers.isEnabled(1) && !child.layers.isEnabled(0)) sources.push(child)
  })
  return sources
}

function matrixAt(mesh: THREE.InstancedMesh, i: number): THREE.Matrix4 {
  const matrix = new THREE.Matrix4()
  mesh.getMatrixAt(i, matrix)
  return matrix
}

/** Each instance with the source it stands for: matched by geometry and by position in the batch. */
function pairs(built: BuiltScene): { mesh: THREE.InstancedMesh; i: number; source: THREE.Mesh }[] {
  const sources = sourcesOf(built)
  return instancedMeshes(built).flatMap((mesh) => {
    const own = sources.filter((s) => s.geometry === mesh.geometry && (s.material instanceof THREE.MeshBasicMaterial) === (mesh.material instanceof THREE.MeshBasicMaterial))
    return own.map((source, i) => ({ mesh, i, source }))
  })
}

function synced(spec: SceneSpec, time: number): BuiltScene {
  const built = buildScene(spec, { width: 540, height: 130, freeHeight: 70 })
  built.update(time)
  built.scene.updateMatrixWorld()
  built.instances.sync()
  return built
}

describe('character instances', () => {
  // Given une scène de chaque genre
  // When ses parties opaques de personnages sont instanciées
  // Then chaque maillage collecté a exactement une instance, et l'instance n'est jamais dans la racine de la scène
  test.each(SPECS)('one instance per collected mesh, outside the stage root (%s)', (_, make) => {
    const built = synced(make(), 2)
    const meshes = instancedMeshes(built)
    expect(meshes.length).toBeGreaterThan(0)
    expect(meshes.reduce((sum, mesh) => sum + mesh.count, 0)).toBe(sourcesOf(built).length)
    const mine = new Set<THREE.Object3D>(meshes)
    let inside = 0
    built.scene.traverse((child) => {
      if (mine.has(child) || child === built.instances.group) inside++
    })
    expect(inside).toBe(0)
    // Each chibi keeps its transparent cheeks and shadow as its own meshes: only opaque parts move.
    for (const source of sourcesOf(built)) expect((source.material as THREE.Material).transparent).toBe(false)
  })

  // Given une scène de chaque genre animée à deux instants
  // When les instances sont synchronisées
  // Then chaque instance visible porte la matrice monde de son maillage source et sa couleur
  test.each(SPECS)('instances carry the source world matrix and colour (%s)', (_, make) => {
    const spec = make()
    for (const time of [spec.stillTime, spec.stillTime + 3.7]) {
      const built = synced(spec, time)
      let checked = 0
      for (const { mesh, i, source } of pairs(built)) {
        let shown = true
        for (let node: THREE.Object3D | null = source; node; node = node.parent) shown &&= node.visible
        if (!shown) continue
        // The instance buffer is a Float32Array: the same matrix, rounded to 32 bits.
        expect(matrixAt(mesh, i).elements).toEqual(source.matrixWorld.elements.map(Math.fround))
        const color = new THREE.Color()
        mesh.getColorAt(i, color)
        expect(color.getHex()).toBe((source.material as THREE.MeshBasicMaterial).color.getHex())
        checked++
      }
      expect(checked).toBeGreaterThan(20)
    }
  })

  // Given un échassier dont les jambes sont cachées
  // When les instances sont synchronisées
  // Then les instances de ses jambes ont une échelle nulle (rien n'est dessiné)
  test('a hidden leg is a zero-scale instance', () => {
    const built = synced(circusSpec(), 2)
    const hidden = pairs(built).filter(({ source }) => {
      for (let node: THREE.Object3D | null = source; node; node = node.parent) if (!node.visible) return true
      return false
    })
    expect(hidden.length).toBeGreaterThan(0)
    for (const { mesh, i } of hidden) expect(matrixAt(mesh, i).elements.slice(0, 12).every((value) => value === 0)).toBe(true)
  })

  // Given une semaine de dancefloor (28 personnages, 15 maillages chacun)
  // When la scène est construite
  // Then les personnages tiennent en quelques dizaines d'appels de dessin au lieu de centaines
  test('a full dancefloor draws its opaque character parts in a few dozen batches', () => {
    const built = synced(SPECS[0][1](), 2)
    expect(built.instances.group.children.length).toBeLessThan(40)
    expect(sourcesOf(built).length).toBeGreaterThan(28 * 10)
  })

  // Given un maillage source dont le matériau change (recoloration d'un participant)
  // When les instances sont synchronisées
  // Then la couleur de son instance suit, sans reconstruire la scène
  test('a swapped source material recolours its instance', () => {
    const built = synced(SPECS[2][1](), 2)
    const [{ mesh, i, source }] = pairs(built).filter(({ mesh }) => mesh.material instanceof THREE.MeshToonMaterial)
    const other = pairs(built).find(({ source: s }) => (s.material as THREE.MeshToonMaterial).color.getHex() !== (source.material as THREE.MeshToonMaterial).color.getHex())
    if (!other) throw new Error('a river with a single toon colour')
    source.material = other.source.material
    built.instances.sync()
    const color = new THREE.Color()
    mesh.getColorAt(i, color)
    expect(color.getHex()).toBe((source.material as THREE.MeshToonMaterial).color.getHex())
  })

  // Given des scènes construites puis libérées
  // When dispose est appelé
  // Then chaque InstancedMesh signale sa libération (le renderer libère alors ses tampons)
  test('dispose frees every instance buffer', () => {
    const built = synced(SPECS[0][1](), 2)
    let freed = 0
    for (const mesh of instancedMeshes(built)) mesh.addEventListener('dispose', () => freed++)
    built.dispose()
    expect(freed).toBe(instancedMeshes(built).length)
  })
})
