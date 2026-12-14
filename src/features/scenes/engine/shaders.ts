// Sky and water shaders of a stage (003 R19 port of the mock-up's `skyFS` / `sky` and `waterFS`):
// gradient, low retro sun (014: or a plain sun, or a crescent moon and stars), dunes, and the stage's
// rounded window, outside which nothing is drawn so the sand shows; the river's lagoon with its
// ripples, foam at the bank and the sun's glint.
import * as THREE from 'three'
import { SUN_DISC_HIGH, SUN_DISC_LOW, SUN_GLOW, WATER_A, WATER_B, WATER_SUN, type SceneSky, type SunDisc } from '@/domain/golden-hour'

// The window is the stage box inset by WINDOW_INSET_PX with WINDOW_RADIUS_PX corners (CSS pixels).
const WINDOW_RADIUS_PX = 16
const WINDOW_INSET_PX = 4
// The mock-up writes the disc stops and glow as raw shader vec3 (linear, no sRGB decode).
const DISC_LOW = new THREE.Color().setStyle(SUN_DISC_LOW, THREE.LinearSRGBColorSpace)
const DISC_HIGH = new THREE.Color().setStyle(SUN_DISC_HIGH, THREE.LinearSRGBColorSpace)
const GLOW = new THREE.Color().setStyle(SUN_GLOW, THREE.LinearSRGBColorSpace)
// The shader's disc modes; retro keeps the 003 sunset maths untouched (le cercle, the portrait).
const DISC_MODE: Record<SunDisc, number> = { retro: 0, plain: 1, moon: 2 }

// The ground is opaque from the horizon down and lands on the window's bottom corners, so the sky is
// only shaded above the horizon (less a 2 px seam) and in the two bottom corner squares where the
// ground's polygon arcs leave slivers (G7). vUv stays the same linear map of the stage as before.
const skyVS = /* glsl */ `
uniform float uHorizon, uRadius, uInset;
uniform vec2 uSize;
varying vec2 vUv;
void main() {
  vec2 c = position.xy;
  vec2 k = min(vec2(1.), (uRadius + uInset + 2.) / uSize);
  float crop = clamp(uHorizon - 2. / uSize.y, 0., 1.);
  vUv = position.z < .5 ? vec2(c.x, mix(crop, 1., c.y)) : vec2(position.z < 1.5 ? c.x * k.x : 1. - k.x + c.x * k.x, c.y * k.y);
  gl_Position = vec4(vUv * 2. - 1., .9999, 1.);
}`

const skyFS = /* glsl */ `
uniform vec3 cTop, cMid, cLow, cSun, cHill, cDiscLow, cDiscHigh, cGlow;
uniform float uAspect, uTime, uHorizon, uSunR, uSeed, uRadius, uInset, uDisc, uStars;
uniform vec2 uSun, uSize;
varying vec2 vUv;
// Hash without sin() of large numbers, whose precision varies between GPUs: the same stars everywhere.
float hash(vec2 c) {
  vec3 p = fract(c.xyx * .1031 + uSeed * .013);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
void main() {
  // Rounded window: signed distance to the inset box, in CSS pixels.
  vec2 hs = uSize * .5 - uInset;
  float r = min(uRadius, min(hs.x, hs.y));
  vec2 q = abs(vUv * uSize - uSize * .5) - (hs - r);
  if (length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r > 0.) discard;

  float y = vUv.y;
  vec3 col = mix(cLow, cMid, smoothstep(uHorizon, uHorizon + .3, y));
  col = mix(col, cTop, smoothstep(uHorizon + .22, 1.0, y));
  vec2 p = vec2((vUv.x - uSun.x) * uAspect, y - uSun.y);
  float d = length(p);
  if (uStars > .5) {
    // One star at most per 14 CSS px cell (cells in CSS px: no stretch with the stage's aspect), high
    // in the sky and clear of the moon; the twinkle is fixed at STILL_TIME, so still pictures match.
    vec2 px = vUv * uSize / 14.;
    vec2 cell = floor(px);
    float h = hash(cell);
    if (h < .18) {
      vec2 at = cell + .15 + .7 * vec2(hash(cell + 17.), hash(cell + 41.));
      float rad = .6 + .6 * hash(cell + 73.);
      float s = 1. - smoothstep(rad * .4, rad, length(px - at) * 14.);
      float tw = .75 + .25 * sin(uTime * 1.3 + h * 40.);
      s *= tw * smoothstep(uHorizon + .12, uHorizon + .3, y) * smoothstep(uSunR * 1.2, uSunR * 2., d);
      col += mix(cSun, vec3(1.), .5) * s;
    }
  }
  if (uDisc < .5) {
    col += cSun * .5 * exp(-d * 3.2) + cGlow * .18 * exp(-d * 9.);
    float a = atan(p.y, p.x);
    float rays = smoothstep(.55, 1., sin(a * 16. + uTime * .15));
    col = mix(col, col + cSun * .12, rays * smoothstep(1.4, .2, d) * step(uSunR, d));
    // Retro sun: gradient disc with moving cuts in its lower half.
    vec3 sunCol = mix(cDiscLow, cDiscHigh, smoothstep(-uSunR, uSunR, p.y));
    float cut = 1.;
    float band = (uSun.y - y) / uSunR;
    if (band > 0.05) { float f = fract(band * 4.5 - uTime * .25); cut = step(band * .45, f); }
    col = mix(col, sunCol, smoothstep(uSunR, uSunR - .008, d) * cut);
  } else {
    // Plain sun (1) or crescent moon (2): a flat disc with a 1 CSS px edge, no rays; the moon's glow
    // is half as strong and a same-size disc up and right bites it (inside uSunR, so it fits as the sun).
    // Inside the disc the moon's glow fades towards the bite's centre, so the bite reads as sky, not a
    // lit patch (T3); outside it the glow stays round. The plain sun's glow is .4: at full strength
    // it washed the pale day sky to the disc's own white.
    bool moon = uDisc > 1.5;
    float bite = length(p - vec2(.35, .2) * uSunR);
    float glow = moon ? .5 * mix(1., smoothstep(uSunR * .2, uSunR, bite), 1. - smoothstep(uSunR * .8, uSunR * 1.05, d)) : .4;
    col += (cSun * .5 * exp(-d * 3.2) + cGlow * .18 * exp(-d * 9.)) * glow;
    float edge = 1. / uSize.y;
    float disc = 1. - smoothstep(uSunR - edge, uSunR, d);
    if (moon) disc *= smoothstep(uSunR - edge, uSunR, bite);
    col = mix(col, cSun, disc);
  }
  // Dune silhouettes on the horizon.
  float x = vUv.x * uAspect;
  float h1 = uHorizon + .055 + .035 * sin(x * 1.7 + uSeed) + .02 * sin(x * 4.3 + uSeed * 2.);
  float h2 = uHorizon + .02 + .03 * sin(x * 2.9 + uSeed * 3.) + .012 * sin(x * 7.1);
  col = mix(col, mix(cHill, cMid, .45), smoothstep(h1 + .003, h1, y));
  col = mix(col, cHill, smoothstep(h2 + .003, h2, y));
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`

export interface SkyUniforms {
  [name: string]: THREE.IUniform
  uAspect: THREE.IUniform<number>
  uTime: THREE.IUniform<number>
  uHorizon: THREE.IUniform<number>
  uSunR: THREE.IUniform<number>
  uSun: THREE.IUniform<THREE.Vector2>
  uSize: THREE.IUniform<THREE.Vector2>
  /** 0 retro sun, 1 plain sun, 2 crescent moon. */
  uDisc: THREE.IUniform<number>
  /** 1 draws the stars, 0 not. */
  uStars: THREE.IUniform<number>
}

export function skyUniforms(sky: SceneSky, seed: number): SkyUniforms {
  return {
    cTop: { value: new THREE.Color(sky.top) },
    cMid: { value: new THREE.Color(sky.mid) },
    cLow: { value: new THREE.Color(sky.low) },
    cSun: { value: new THREE.Color(sky.sun) },
    cHill: { value: new THREE.Color(sky.hill) },
    cDiscLow: { value: DISC_LOW },
    cDiscHigh: { value: DISC_HIGH },
    cGlow: { value: GLOW },
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uHorizon: { value: 0.3 },
    uSunR: { value: 0.19 },
    uSeed: { value: seed },
    uSun: { value: new THREE.Vector2(0.5, 0.36) },
    uSize: { value: new THREE.Vector2(1, 1) },
    uRadius: { value: WINDOW_RADIUS_PX },
    uInset: { value: WINDOW_INSET_PX },
    uDisc: { value: DISC_MODE[sky.disc] },
    uStars: { value: sky.stars ? 1 : 0 },
  }
}

/** Three unit quads (x, y in [0, 1]; z picks the band above the horizon or a bottom corner), shared. */
const SKY_QUADS = (() => {
  const positions: number[] = []
  const index: number[] = []
  for (let region = 0; region < 3; region++) {
    const base = region * 4
    positions.push(0, 0, region, 1, 0, region, 1, 1, region, 0, 1, region)
    index.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)).setIndex(index)
})()

/**
 * The stage's sky, named `sky`: opaque, drawn last of the opaque pass with a depth test and no depth
 * write, so pixels already covered by props and characters are rejected before shading (P03).
 * Transparent objects still draw over it, in the same order as before.
 */
export function skyMesh(uniforms: SkyUniforms): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    vertexShader: skyVS,
    fragmentShader: skyFS,
    uniforms,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
  })
  const quad = new THREE.Mesh(SKY_QUADS, material)
  quad.name = 'sky'
  quad.frustumCulled = false
  quad.renderOrder = 1e6
  return quad
}

const waterVS = /* glsl */ `
varying vec2 vPos;
void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`

// The water lies on a ground shape (x, -z): x is world x, v runs 0 at the stage bottom to 1 at the bank.
const waterFS = /* glsl */ `
uniform float uTime, uSunX, uNear, uFar;
uniform vec3 cA, cB, cSun;
varying vec2 vPos;
void main() {
  float x = vPos.x;
  float y = clamp((vPos.y + uNear) / (uNear - uFar), 0., 1.);
  vec3 col = mix(cA, cB, y);
  float w = sin(x * 7. + sin(y * 9. + uTime) * 1.5 - uTime * 1.2) * sin(y * 26. - uTime * 1.7);
  col = mix(col, vec3(1.), smoothstep(.82, .98, w) * .55);
  float glint = exp(-pow((x - uSunX) * 1.3, 2.)) * smoothstep(.3, .9, sin(y * 60. + uTime * 2.) * .5 + .5);
  col += cSun * glint * .5;
  col = mix(col, vec3(1.), smoothstep(.93, 1., y) * .6);
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`

export interface WaterUniforms {
  [name: string]: THREE.IUniform
  uTime: THREE.IUniform<number>
  /** World x of the sun's glint. */
  uSunX: THREE.IUniform<number>
  /** World z of the stage bottom and of the bank. */
  uNear: THREE.IUniform<number>
  uFar: THREE.IUniform<number>
}

/** Lagoon material for a ground-shaped mesh; the river stage owns and disposes it. */
export function waterMaterial(): THREE.ShaderMaterial & { uniforms: WaterUniforms } {
  const uniforms: WaterUniforms = {
    uTime: { value: 0 },
    uSunX: { value: 0 },
    uNear: { value: 1 },
    uFar: { value: 0 },
    cA: { value: new THREE.Color(WATER_A) },
    cB: { value: new THREE.Color(WATER_B) },
    cSun: { value: new THREE.Color(WATER_SUN) },
  }
  return Object.assign(new THREE.ShaderMaterial({ vertexShader: waterVS, fragmentShader: waterFS, uniforms }), { uniforms })
}
