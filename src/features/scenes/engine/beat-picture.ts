// Last-beat picture of an ambient stage (006 R8 option b, T132): while a stage is hovered the canvas
// runs at 30 but an ambient stage only changes on its 12 fps beat. Its part of the canvas is copied
// once per beat, then copied back on the frames in between instead of posing and rendering it again.
import * as THREE from 'three'

/** What a beat picture needs from the renderer (a recording stand-in in unit tests). */
export type BeatRenderer = Pick<THREE.WebGLRenderer, 'copyFramebufferToTexture' | 'render'>

/** Device rectangle of the stage's visible part on the canvas (from the bottom-left, as WebGL counts). */
export interface DeviceRect {
  x: number
  y: number
  width: number
  height: number
}

let quad: THREE.Scene | null = null

/**
 * The copy back: the canvas bytes as they were (already sRGB, premultiplied), so no colour conversion
 * and no blending, unlike the still blit. `uOrigin`: the rectangle's device origin.
 */
export function holdScene(): THREE.Scene {
  if (!quad) {
    const material = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, uOrigin: { value: new THREE.Vector2() } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
uniform sampler2D tColor;
uniform vec2 uOrigin;
void main() {
  gl_FragColor = texelFetch(tColor, ivec2(gl_FragCoord.xy - uOrigin), 0);
}`,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
    mesh.name = 'hold'
    mesh.frustumCulled = false
    quad = new THREE.Scene().add(mesh)
  }
  return quad
}

/** Same camera as the still blit: the quad already covers clip space. */
export const holdCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

export interface BeatPicture {
  /** Scene time of the copied beat, and where it was on the canvas. */
  readonly time: number
  readonly rect: Readonly<DeviceRect>
  /** Copies `rect` of the canvas (the current framebuffer) as the picture of beat `time`. */
  capture(renderer: BeatRenderer, rect: DeviceRect, time: number): void
  /** The copy holds beat `time` at `rect`. */
  holds(rect: DeviceRect, time: number): boolean
  /** Copies the picture back into the current viewport (scissored to `rect`). */
  blit(renderer: BeatRenderer): void
  dispose(): void
}

const same = (a: DeviceRect, b: DeviceRect) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

export function createBeatPicture(): BeatPicture {
  let texture: THREE.FramebufferTexture | null = null
  let time = NaN
  const rect: DeviceRect = { x: 0, y: 0, width: 0, height: 0 }
  const position = new THREE.Vector2()
  return {
    get time() {
      return time
    },
    rect,
    capture(renderer, next, at) {
      if (!texture || texture.image.width !== next.width || texture.image.height !== next.height) {
        texture?.dispose()
        texture = new THREE.FramebufferTexture(next.width, next.height)
      }
      renderer.copyFramebufferToTexture(texture, position.set(next.x, next.y))
      Object.assign(rect, next)
      time = at
    },
    holds(at, beat) {
      return texture !== null && beat === time && same(rect, at)
    },
    blit(renderer) {
      const material = (holdScene().children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material
      material.uniforms.tColor.value = texture
      ;(material.uniforms.uOrigin.value as THREE.Vector2).set(rect.x, rect.y)
      renderer.render(holdScene(), holdCamera)
    },
    dispose() {
      texture?.dispose()
      texture = null
      time = NaN
    },
  }
}
