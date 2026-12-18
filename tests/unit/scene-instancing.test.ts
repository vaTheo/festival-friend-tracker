import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { SCENE_SKIN, WHITE } from '@/domain/golden-hour'
import { PERSON_COLORS } from '@/domain/palette'
import { createCharacterInstances } from '@/features/scenes/engine/character-instancing'
import { createStageBatch } from '@/features/scenes/engine/stage-batch'
import { createCharacter } from '@/features/scenes/engine/characters'
import type { Character } from '@/features/scenes/engine/scenario'

// 003 perf pass G1, kept by 006 T106 as the fallback without WEBGL_multi_draw: opaque chibi parts
// drawn as InstancedMeshes outside the stage root. No WebGL: the instance buffers are read back and
// compared with the source meshes they stand for. 006 T108: the stage is a cast of living characters.

/** A root holding `n` friends side by side, matrices up to date. */
function cast(n: number): THREE.Group {
  return castWith(n).root
}

/** `skin(i)`: the chosen skin of friend i (012), none by default. */
function castWith(n: number, skin: (i: number) => string | null = () => null): { root: THREE.Group; characters: Character[] } {
  const root = new THREE.Group()
  const characters: Character[] = []
  for (let i = 0; i < n; i++) {
    const colour = PERSON_COLORS[i % PERSON_COLORS.length]
    const chosen = skin(i)
    const look = chosen ? `${colour}|none|${chosen}` : `${colour}|none`
    const character = createCharacter({ personId: `p-${i}`, colour, name: `P${i}`, look }, i)
    character.place(i * 0.8 - n * 0.4, 0)
    root.add(character.root)
    characters.push(character)
  }
  root.updateMatrixWorld()
  return { root, characters }
}

function instancedMeshes(group: THREE.Group): THREE.InstancedMesh[] {
  return group.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh)
}

function inCharacter(object: THREE.Object3D): boolean {
  for (let node = object.parent; node; node = node.parent) if (node.name === 'character') return true
  return false
}

/** Character meshes moved to layer 1 (drawn by their instance). */
function sourcesOf(root: THREE.Object3D): THREE.Mesh[] {
  const sources: THREE.Mesh[] = []
  root.traverse((child) => {
    if (child instanceof THREE.Mesh && inCharacter(child) && child.layers.isEnabled(1) && !child.layers.isEnabled(0)) sources.push(child)
  })
  return sources
}

/** Each instance with the source it stands for: matched by geometry and by position in the batch. */
function pairs(root: THREE.Object3D, group: THREE.Group): { mesh: THREE.InstancedMesh; i: number; source: THREE.Mesh }[] {
  const sources = sourcesOf(root)
  return instancedMeshes(group).flatMap((mesh) => {
    const own = sources.filter((s) => s.geometry === mesh.geometry && (s.material instanceof THREE.MeshBasicMaterial) === (mesh.material instanceof THREE.MeshBasicMaterial))
    return own.map((source, i) => ({ mesh, i, source }))
  })
}

function matrixAt(mesh: THREE.InstancedMesh, i: number): THREE.Matrix4 {
  const matrix = new THREE.Matrix4()
  mesh.getMatrixAt(i, matrix)
  return matrix
}

describe('character instances', () => {
  // Given five friends on a stage
  // When their opaque parts are instanced
  // Then each collected mesh has exactly one instance, never inside the stage root; transparent parts keep their own draw
  test('one instance per collected mesh, outside the stage root', () => {
    const root = cast(5)
    const instances = createCharacterInstances(root)
    instances.sync()
    const meshes = instancedMeshes(instances.group)
    expect(meshes.length).toBeGreaterThan(0)
    expect(meshes.reduce((sum, mesh) => sum + mesh.count, 0)).toBe(sourcesOf(root).length)
    let inside = 0
    root.traverse((child) => {
      if (child === instances.group || meshes.includes(child as THREE.InstancedMesh)) inside++
    })
    expect(inside).toBe(0)
    for (const source of sourcesOf(root)) expect((source.material as THREE.Material).transparent).toBe(false)
  })

  // Given a friend whose legs are hidden (sitting in a scene)
  // When the instances are synced
  // Then the instances of those legs have a zero scale (nothing drawn)
  test('a hidden leg is a zero-scale instance', () => {
    const { root, characters } = castWith(2)
    const instances = createCharacterInstances(root)
    characters[0].legL.visible = false
    characters[0].legR.visible = false
    const legs = sourcesOf(root).filter((source) => {
      for (let node: THREE.Object3D | null = source; node; node = node.parent) if (!node.visible) return true
      return false
    })
    expect(legs.length).toBeGreaterThan(0)
    instances.sync()
    const hidden = pairs(root, instances.group).filter(({ source }) => legs.includes(source))
    expect(hidden.length).toBe(legs.length)
    for (const { mesh, i } of hidden) expect(matrixAt(mesh, i).elements.slice(0, 12).every((value) => value === 0)).toBe(true)
  })

  // Given fifteen friends (15 meshes or so each)
  // When the cast is instanced
  // Then the characters fit in a few dozen draws instead of hundreds
  test('a big cast draws its opaque character parts in a few dozen batches', () => {
    const root = cast(15)
    const instances = createCharacterInstances(root)
    expect(instances.group.children.length).toBeLessThan(40)
    expect(sourcesOf(root).length).toBeGreaterThan(15 * 8)
  })

  // Given a source mesh whose material changes
  // When the instances are synced
  // Then its instance colour follows, without a rebuild
  test('a swapped source material recolours its instance', () => {
    const root = cast(3)
    const instances = createCharacterInstances(root)
    instances.sync()
    const all = pairs(root, instances.group).filter(({ mesh }) => mesh.material instanceof THREE.MeshToonMaterial)
    const { mesh, i, source } = all[0]
    const other = all.find(({ source: s }) => (s.material as THREE.MeshToonMaterial).color.getHex() !== (source.material as THREE.MeshToonMaterial).color.getHex())
    if (!other) throw new Error('a cast with a single toon colour')
    source.material = other.source.material
    instances.sync()
    const color = new THREE.Color()
    mesh.getColorAt(i, color)
    expect(color.getHex()).toBe((source.material as THREE.MeshToonMaterial).color.getHex())
  })

  // Given six friends, every other one with the deepest skin (one face for everyone, 012 T4b)
  // When the cast is instanced, or batched
  // Then the faces, catchlights included, share one draw with the seeded cast's count
  test('every face batches in one draw, whatever the skin', () => {
    const deep = (i: number) => (i % 2 ? SCENE_SKIN[SCENE_SKIN.length - 1] : null)
    const { root, characters } = castWith(6, deep)
    const instances = createCharacterInstances(root)
    instances.sync()
    expect(instances.group.children.length).toBe(createCharacterInstances(cast(6)).group.children.length)
    const faces = characters.map((c) => c.head.children[2] as THREE.Mesh)
    const facePairs = pairs(root, instances.group).filter(({ source }) => faces.includes(source))
    expect(facePairs).toHaveLength(6)
    expect(new Set(facePairs.map(({ mesh }) => mesh)).size).toBe(1)
    const color = new THREE.Color()
    for (const { mesh, i } of facePairs) {
      expect(mesh.geometry.getAttribute('color')).toBeDefined()
      mesh.getColorAt(i, color)
      expect('#' + color.getHexString().toUpperCase()).toBe(WHITE)
    }
    const batched: THREE.Object3D[] = []
    createStageBatch(castWith(6, deep).root).group.traverse((o) => {
      if ((o as THREE.BatchedMesh).isBatchedMesh) batched.push(o)
    })
    expect(batched).toHaveLength(1)
  })

  // Given instanced characters
  // When dispose is called
  // Then every InstancedMesh reports its release (the renderer then frees its buffers)
  test('dispose frees every instance buffer', () => {
    const instances = createCharacterInstances(cast(4))
    let freed = 0
    const meshes = instancedMeshes(instances.group)
    for (const mesh of meshes) mesh.addEventListener('dispose', () => freed++)
    instances.dispose()
    expect(freed).toBe(meshes.length)
  })
})
