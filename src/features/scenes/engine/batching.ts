// Fewer draw calls for a stage's cast: one BatchedMesh plus transparent InstancedMeshes with WEBGL_multi_draw, per-geometry
// instancing of the opaque parts without it. Source meshes stay in the graph on layer 1 (the camera skips it); `sync` copies their matrices.
import * as THREE from 'three'
import { createCharacterInstances } from './character-instancing'
import type { Drawer } from './draw-helpers'
import { createFxInstances, createStageBatch } from './stage-batch'

/** Where batching pays: three draws a BatchedMesh in one call only with this extension. */
export function hasMultiDraw(renderer: { extensions: { has(name: string): boolean } }): boolean {
  return renderer.extensions.has('WEBGL_multi_draw')
}

/**
 * What draws the cast root: the stage batch and the transparent instances with multi-draw, per-geometry
 * instancing without it (each part then drawn the same, only the number of calls differs).
 */
export function createCastDraw(root: THREE.Object3D, multiDraw: boolean): Drawer {
  const drawers: Drawer[] = multiDraw ? [createStageBatch(root), createFxInstances(root)] : [createCharacterInstances(root)]
  const group = new THREE.Group()
  group.name = 'cast-draw'
  group.matrixAutoUpdate = false
  group.add(...drawers.map((d) => d.group))
  group.updateMatrixWorld(true)
  return {
    group,
    sync(camera) {
      for (const drawer of drawers) drawer.sync(camera)
    },
    dispose() {
      for (const drawer of drawers) drawer.dispose()
    },
  }
}
