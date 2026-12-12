// Stage bounds (006, research R3, from the spike's stage.ts makeBounds): every number a scene needs to
// place things on screen, read from the fitted background camera and the ground window's bottom
// (StageFrame.near), not from a child of the scene graph. No renderer, no state.
import * as THREE from 'three'
import { widthClass } from '@/domain/stage-layout'
import { HORIZON_Z, type StageSize } from './background'
import { CHARACTER_SCALE, CHIBI_HEIGHT } from './characters'
import type { Bounds } from './scenario'

/** z of the front row (nearest the camera) and of the back row, as the 003 stages. */
export const Z_FRONT = 0.8
export const Z_BACK = -1.0
/** Feet keep this far from the stage's side edges (half a character and a bit). */
export const SIDE_MARGIN = 0.4 * CHARACTER_SCALE

/** Bounds of a stage of `size` CSS px seen through `camera` (already fitted), ground window down to `near`. */
export function makeBounds(camera: THREE.OrthographicCamera, near: number, size: StageSize): Bounds {
  const width = camera.right - camera.left
  const matrix = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const point = new THREE.Vector3()
  const barsPx = size.height - size.freeHeight
  const project = (x: number, y: number, z: number) => {
    point.set(x, y, z).applyMatrix4(matrix)
    return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height }
  }
  return {
    width,
    left: -width / 2 + SIDE_MARGIN,
    right: width / 2 - SIDE_MARGIN,
    front: Z_FRONT,
    back: Z_BACK,
    horizon: HORIZON_Z,
    pxPerUnit: size.width / width,
    characterScale: CHARACTER_SCALE,
    characterHeight: CHIBI_HEIGHT * CHARACTER_SCALE,
    widthPx: size.width,
    heightPx: size.height,
    freeHeightPx: size.freeHeight,
    barsPx,
    widthClass: widthClass(size.width),
    near,
    depthPx: project(0, 0, 0).y - project(0, 0, -1).y,
    ceiling(z) {
      const ground = project(0, 0, z).y
      return (ground - barsPx) / (ground - project(0, 1, z).y)
    },
    project,
  }
}
