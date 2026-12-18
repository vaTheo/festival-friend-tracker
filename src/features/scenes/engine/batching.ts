// Fewer draw calls for a stage's cast (006 research R7, FR-039; opt/combined `batchall` + `fxinst`,
// ADR-0007). With WEBGL_multi_draw: every plain opaque part under the cast root is one BatchedMesh
// instance (1 call), and the transparent character parts are one InstancedMesh per (geometry,
// material) sorted back to front. Without it three would draw a batch one instance at a time, so the
// 003 instancing draws the opaque character parts instead (one call per geometry and class).
// Source meshes stay in the graph (animation, picking, tests) on layer 1, which the camera skips;
// `sync` copies their world matrices after the stage's pose.
import * as THREE from 'three'
import { createCharacterInstances } from './character-instancing'
import type { Drawer } from './draw-helpers'
import { createFxInstances, createStageBatch } from './stage-batch'

/** Where batching pays: three draws a BatchedMesh in one call only with this extension. */
export function hasMultiDraw(renderer: { extensions: { has(name: string): boolean } }): boolean {
  return renderer.extensions.has('WEBGL_multi_draw')
}

/**
 * What draws the cast root: the stage batch and the transparent instances with multi-draw, the 003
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
