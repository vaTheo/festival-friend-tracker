// Browser-side probe for the 014 @scenes sky tests: draws one scene's sky shader alone on its own canvas
// (no decor in front of the moon), with the disc at a known place and size, and returns its pixels.
// Imported in the page from the Vite dev server (`/tests/support/sky-probe.ts`), so it shares the app's three.
import * as THREE from 'three'
import { SCENE_SKIES } from '@/domain/golden-hour'
import type { SceneKey } from '@/domain/scene-pick'
import { skyMesh, skyUniforms } from '@/features/scenes/engine/shaders'

export interface SkyProbe {
  /** CSS pixels, pixel ratio 1. */
  width: number
  height: number
  /** RGBA bytes, row by row from the top. */
  data: number[]
}

/** The disc centre in stage fractions (y from the bottom) and its radius in stage heights. */
export const PROBE = { horizon: 0.1, sunX: 0.5, sunY: 0.5, sunR: 0.25, time: 2 }

export function drawSky(scene: SceneKey, width: number, height: number): SkyProbe {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(width, height, false)
  const uniforms = skyUniforms(SCENE_SKIES[scene], 0)
  uniforms.uAspect.value = width / height
  uniforms.uHorizon.value = PROBE.horizon
  uniforms.uSunR.value = PROBE.sunR
  uniforms.uSun.value.set(PROBE.sunX, PROBE.sunY)
  uniforms.uSize.value.set(width, height)
  uniforms.uTime.value = PROBE.time
  const quad = skyMesh(uniforms)
  const root = new THREE.Scene()
  root.add(quad)
  renderer.render(root, new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10))
  const gl = renderer.getContext()
  const raw = new Uint8Array(width * height * 4)
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw)
  quad.material.dispose()
  renderer.dispose()
  renderer.forceContextLoss()
  // readPixels rows run from the bottom: flip them to the image order of a capture.
  const data: number[] = []
  for (let y = height - 1; y >= 0; y--) data.push(...raw.subarray(y * width * 4, (y + 1) * width * 4))
  return { width, height, data }
}
