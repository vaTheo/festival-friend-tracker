// Guards the SwiftShader launch flag (003 R12): without it headless Chromium has no WebGL2
// and every scene test would silently degrade to the static fallback. Forward guard only: today's
// Chromium still falls back to SwiftShader without the flag, so it cannot go red here (R12 note).
import { expect, test } from '@playwright/test'

// Given a blank page in headless Chromium launched with --enable-unsafe-swiftshader
// When the page asks a canvas for a webgl2 context
// Then the context exists and can clear and read back a pixel
test('headless Chromium creates a WebGL2 context', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'browser capability, checked once on desktop')
  await page.setContent('<canvas width="4" height="4"></canvas>')
  const result = await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    const gl = canvas?.getContext('webgl2') ?? null
    if (!gl) return null
    gl.clearColor(1, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const pixel = new Uint8Array(4)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown'
    return { pixel: Array.from(pixel), renderer }
  })
  expect(result, 'getContext("webgl2") returned null: is the SwiftShader flag still set?').not.toBeNull()
  testInfo.annotations.push({ type: 'renderer', description: result?.renderer ?? '' })
  // A real context renders: the cleared pixel reads back opaque red.
  expect(result?.pixel).toEqual([255, 0, 0, 255])
})
