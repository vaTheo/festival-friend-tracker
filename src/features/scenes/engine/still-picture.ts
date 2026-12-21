// Still picture of a stage: what never moves is painted once into a colour + depth target, then copied WITH its depth
// into the stage's viewport each frame (the characters depth-test against it), via a throw-away multisampled target.
import * as THREE from 'three'

/** Samples of the throw-away paint target (smooth edges at the stage scale, the owner's call). */
export const STILL_SAMPLES = 4

/** What a still needs from the renderer (a recording stand-in in unit tests). */
export type StillRenderer = Pick<
  THREE.WebGLRenderer,
  'getRenderTarget' | 'setRenderTarget' | 'clear' | 'render' | 'getViewport' | 'setViewport' | 'getScissor' | 'setScissor'
>

let material: THREE.ShaderMaterial | null = null

/**
 * The copy of a still with its depth: one texel read each, no maths. On the single surface the
 * stage's viewport starts at `uOrigin` (device pixels from the canvas bottom-left), not at 0.
 */
export function blitMaterial(): THREE.ShaderMaterial {
  material ??= new THREE.ShaderMaterial({
    uniforms: { tColor: { value: null }, tDepth: { value: null }, uOrigin: { value: new THREE.Vector2() }, uOpacity: { value: 1 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uOrigin;
uniform float uOpacity;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy - uOrigin);
  gl_FragColor = texelFetch(tColor, p, 0);
  gl_FragColor.a *= uOpacity;
  gl_FragDepth = texelFetch(tDepth, p, 0).r;
  #include <colorspace_fragment>
}`,
    transparent: true,
    depthTest: true,
    depthFunc: THREE.AlwaysDepth,
    depthWrite: true,
  })
  return material
}

/** Camera of the blit quad (the quad already covers clip space). */
export const blitCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
let blitQuad: THREE.Scene | null = null

/** One full-viewport quad with the blit material, shared by every still (compiled once). */
export function blitScene(): THREE.Scene {
  if (!blitQuad) {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMaterial())
    quad.frustumCulled = false
    blitQuad = new THREE.Scene().add(quad)
  }
  return blitQuad
}

/** Colour + depth target; sRGB colour so the copy reads what the canvas would have shown. */
function stillTarget(width: number, height: number, samples: number): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(width, height, {
    colorSpace: THREE.SRGBColorSpace,
    depthBuffer: true,
    samples,
    depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
  })
}

function freeTarget(target: THREE.WebGLRenderTarget) {
  target.depthTexture?.dispose()
  target.dispose()
}

/** Draws `color` and `depth` into the current viewport whose device origin is (x, y). */
function copy(renderer: StillRenderer, color: THREE.Texture, depth: THREE.Texture | null, x: number, y: number, blending: THREE.Blending, opacity = 1) {
  const blit = blitMaterial()
  blit.uniforms.tColor.value = color
  blit.uniforms.tDepth.value = depth
  ;(blit.uniforms.uOrigin.value as THREE.Vector2).set(x, y)
  blit.uniforms.uOpacity.value = opacity
  blit.blending = blending
  renderer.render(blitScene(), blitCamera)
  blit.blending = THREE.NormalBlending
  blit.uniforms.uOpacity.value = 1
}

export interface StillPicture {
  /** The kept colour + depth, null before the first paint and after dispose. */
  readonly target: THREE.WebGLRenderTarget | null
  /** GPU bytes kept: RGBA8 colour + 32-bit depth per device pixel. */
  readonly bytes: number
  /**
   * Paints `draw` (which renders into the current target) at `width` × `height` device pixels, the
   * size of the stage's viewport; the renderer's target is restored afterwards.
   */
  paint(renderer: StillRenderer, width: number, height: number, draw: () => void): void
  /** Copies the kept picture into the current viewport at device `origin`, at `opacity` (cross-fade); false when none is painted. */
  blit(renderer: StillRenderer, origin: THREE.Vector2, opacity?: number): boolean
  dispose(): void
}

// The canvas viewport and scissor (CSS pixels) as set before a paint.
const placed = new THREE.Vector4()
const scissor = new THREE.Vector4()

export function createStillPicture(samples: number = STILL_SAMPLES): StillPicture {
  let kept: THREE.WebGLRenderTarget | null = null
  return {
    get target() {
      return kept
    },
    get bytes() {
      return kept ? kept.width * kept.height * 8 : 0
    },
    paint(renderer, width, height, draw) {
      if (!kept || kept.width !== width || kept.height !== height) {
        if (kept) freeTarget(kept)
        kept = stillTarget(width, height, 0)
      }
      const previous = renderer.getRenderTarget()
      renderer.getViewport(placed)
      renderer.getScissor(scissor)
      const multi = samples > 0 ? stillTarget(width, height, samples) : null
      renderer.setRenderTarget(multi ?? kept)
      renderer.clear()
      draw()
      if (multi) {
        // Resolved by three on the switch; a plain copy (no blending) keeps the transparent corners.
        renderer.setRenderTarget(kept)
        renderer.clear()
        copy(renderer, multi.texture, multi.depthTexture, 0, 0, THREE.NoBlending)
        freeTarget(multi)
      }
      renderer.setRenderTarget(previous)
      if (previous) return
      // Back on the canvas three floors the viewport and scissor it rounded when set: this frame's
      // blit would lose the fractional edge column every later blit of the same still shows.
      renderer.setViewport(placed)
      renderer.setScissor(scissor)
    },
    blit(renderer, origin, opacity = 1) {
      if (!kept) return false
      copy(renderer, kept.texture, kept.depthTexture, origin.x, origin.y, THREE.NormalBlending, opacity)
      return true
    },
    dispose() {
      if (kept) freeTarget(kept)
      kept = null
    },
  }
}
