import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { sceneSpec, type SceneInput } from '@/domain/scene-spec'
import { buildScene, type BuiltScene } from '@/features/scenes/engine/build-scene'
import { sampleSpecs } from '@/features/scenes/engine/scene-engine'

// T061 + 003 perf pass (integration review): the engine compiles the shader programs of its three
// sample stages at creation, so a kind scrolled into view never compiles mid-scroll. The perf pass
// added program variants (baked vertex-colour props, instanced characters and halos, cropped sky):
// every variant any festival can draw must already be drawn by the samples.

const LAYER_0 = new THREE.Layers()

/** What makes three pick a different program for a drawable object (lights are shared). */
function programOf(object: THREE.Mesh | THREE.Points | THREE.Line, material: THREE.Material): string {
  const parts: (string | number | boolean)[] = [object.type, material.type, material.customProgramCacheKey(), material.side, material.vertexColors]
  if (object instanceof THREE.InstancedMesh) parts.push('instanced', object.instanceColor !== null)
  if ('map' in material) parts.push(material.map !== null)
  if ('gradientMap' in material) parts.push(material.gradientMap !== null)
  if (material instanceof THREE.ShaderMaterial) parts.push(material.vertexShader, material.fragmentShader)
  if (material.alphaTest > 0) parts.push('alphaTest')
  return parts.join('|')
}

/** Every program `built` can draw, hidden parts included (a gag or an activity shows them later). */
function programsOf(built: BuiltScene): Set<string> {
  const programs = new Set<string>()
  const visit = (object: THREE.Object3D) => {
    if (!object.layers.test(LAYER_0)) return
    if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) programs.add(programOf(object, material))
    }
  }
  built.scene.traverse(visit)
  built.instances.group.traverse(visit)
  return programs
}

const STYLES = ['', 'Psytrance', 'Rock', 'Techno', 'Jazz', 'Reggae', 'Pop']
const COLORS = ['#E63946', '#2A9D8F', '#F4A261', '#264653', '#8338EC']

function inputs(): SceneInput[] {
  const all: SceneInput[] = []
  for (let i = 0; i < 120; i++) {
    all.push({
      festivalId: `cover-${i}`,
      camping: i % 3 === 0,
      musicStyle: STYLES[i % STYLES.length],
      attendeeColors: COLORS.slice(0, i % (COLORS.length + 1)),
      segment: i % 4 === 3 ? -1 : i % 2,
      days: 1 + (i % 7),
    })
  }
  return all
}

describe('scene engine prewarm', () => {
  // Given les trois scènes témoins que le moteur compile à sa création
  // When on construit les scènes de 120 festivals variés (genre, camping, participants, durée, fiche)
  // Then chaque programme qu'une de ces scènes peut dessiner est déjà dessiné par les témoins
  test('the sample stages draw every program variant a festival can draw', () => {
    const samples = sampleSpecs().map((spec) => buildScene(spec))
    const warmed = new Set<string>()
    for (const built of samples) for (const program of programsOf(built)) warmed.add(program)
    const missing = new Set<string>()
    for (const input of inputs()) {
      const built = buildScene(sceneSpec(input))
      for (const program of programsOf(built)) if (!warmed.has(program)) missing.add(program.slice(0, 160))
      built.dispose()
    }
    for (const built of samples) built.dispose()
    expect([...missing]).toEqual([])
  })
})
