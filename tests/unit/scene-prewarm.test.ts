import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { PERSON_COLORS } from '@/domain/palette'
import type { CastMember } from '@/domain/scene-people'
import { createLivingStage, type LivingStage } from '@/features/scenes/engine/living-stage'
import { STILL_TIME } from '@/features/scenes/engine/scenario'
import { sampleStages } from '@/features/scenes/engine/scene-engine'
import { danceCircle } from '@/features/scenes/scenarios/dance-circle'

// T061 + 003 perf pass, 006 T108: the engine compiles the shader programs of its sample living stages
// at creation, so a stage scrolled into view never compiles mid-scroll. Every program variant a
// calendar stage can draw (decor, accents, cast batch or instances) must already be drawn by the samples.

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

/** Every program `view` can draw, hidden parts included (an act shows them later). */
function programsOf(view: LivingStage): Set<string> {
  view.pose(STILL_TIME + 1)
  const programs = new Set<string>()
  const visit = (object: THREE.Object3D) => {
    if (!object.layers.test(LAYER_0)) return
    if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) programs.add(programOf(object, material))
    }
  }
  view.still.traverse(visit)
  view.live.traverse(visit)
  return programs
}

const cast = (n: number): CastMember[] =>
  Array.from({ length: n }, (_, i) => ({ personId: `p-${i}`, colour: PERSON_COLORS[i % PERSON_COLORS.length], name: '', look: `${PERSON_COLORS[i % PERSON_COLORS.length]}|none` }))

const WIDTHS = [60, 120, 250, 420, 700, 1200]

describe('scene engine prewarm', () => {
  // Given the sample stages the engine compiles at creation
  // When stages of many festivals are built (cast of 0 to 15, decor only, narrow to wide, all ambiances)
  // Then every program one of them can draw is already drawn by the samples, with and without multi-draw
  test.each([false, true])('the sample stages draw every program variant a stage can draw (multi-draw %s)', (multiDraw) => {
    const samples = sampleStages(multiDraw)
    const warmed = new Set<string>()
    for (const sample of samples) for (const program of programsOf(sample)) warmed.add(program)
    const missing = new Set<string>()
    for (let i = 0; i < 24; i++) {
      const view = createLivingStage({
        scenario: danceCircle,
        seed: `cover-${i}`,
        ambiance: (['before', 'during', 'after'] as const)[i % 3],
        castHere: i % 5 !== 4,
        cast: cast([0, 1, 3, 6, 9, 15][i % 6]),
        multiDraw,
      })
      view.layout({ width: WIDTHS[i % WIDTHS.length], height: 130, freeHeight: 70 + (i % 3) * 20 })
      for (const program of programsOf(view)) if (!warmed.has(program)) missing.add(program.slice(0, 160))
      view.dispose()
    }
    for (const sample of samples) sample.dispose()
    expect([...missing]).toEqual([])
  })
})
