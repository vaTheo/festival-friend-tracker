// Materials and textures of the background props, cached per colour so a stage owns almost no GPU
// resource for its props: unlit `flat`, painted toon fabrics (stripes, big-top patchwork), lycra.
import * as THREE from 'three'
import { INK, SAND, WHITE } from '@/domain/golden-hour'
import { rgbOf } from '@/domain/contrast'
import { toon } from './materials'

const flatCache = new Map<string, THREE.MeshBasicMaterial>()

/** Unlit colour (balls, ropes, flames); `glow` makes it a faint additive halo. */
export function flat(color: string, glow = 0): THREE.MeshBasicMaterial {
  const key = `${color}:${glow}`
  const cached = flatCache.get(key)
  if (cached) return cached
  const material = glow
    ? new THREE.MeshBasicMaterial({ color, transparent: true, opacity: glow, blending: THREE.AdditiveBlending, depthWrite: false })
    : new THREE.MeshBasicMaterial({ color })
  flatCache.set(key, material)
  return material
}

let flatVC: THREE.MeshBasicMaterial | null = null

/** `flat` with the colour per vertex (white × the baked colour), for baked unlit parts. */
export function flatVertexColors(): THREE.MeshBasicMaterial {
  flatVC ??= new THREE.MeshBasicMaterial({ color: WHITE, vertexColors: true })
  return flatVC
}

/** sRGB texture painted pixel by pixel: jsdom has no 2D canvas, and DataTexture needs none. */
function paint(width: number, height: number, color: (x: number, y: number) => string): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      data.set(rgbOf(color(x, y)), i)
      data[i + 3] = 255
    }
  }
  const texture = new THREE.DataTexture(data, width, height)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.needsUpdate = true
  return texture
}

// Its colour stays white (a palette constant): the colours live in the texture.
const mappedCache = new Map<string, THREE.MeshToonMaterial>()
// Big-top fabrics are keyed by a shuffled palette (thousands of orders): the least recently used
// ones are freed past this many (P17). Well above the big-tops one screen can show (~10 stages),
// so a fabric still drawn is never evicted and uploaded again mid-scroll.
const RAINBOW_CAP = 64

function mappedToon(key: string, texture: () => THREE.Texture, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
  const cached = mappedCache.get(key)
  if (cached) {
    // Re-inserted: Map order is the recency order the cap evicts by.
    mappedCache.delete(key)
    mappedCache.set(key, cached)
    return cached
  }
  const material = new THREE.MeshToonMaterial({ map: texture(), gradientMap, side })
  mappedCache.set(key, material)
  if (key.startsWith('rainbow:')) {
    const rainbows = [...mappedCache.keys()].filter((k) => k.startsWith('rainbow:'))
    for (const old of rainbows.slice(0, Math.max(0, rainbows.length - RAINBOW_CAP))) {
      const evicted = mappedCache.get(old)
      mappedCache.delete(old)
      evicted?.map?.dispose()
      evicted?.dispose()
    }
  }
  return material
}

/** Toon with `n` alternating stripes of `a` and `b`, around a torus or cylinder (`vertical`) or along it. */
export function stripedToon(a: string, b: string, n: number, vertical: boolean): THREE.MeshToonMaterial {
  return mappedToon(`stripes:${a}:${b}:${n}:${vertical}`, () =>
    vertical ? paint(n, 1, (x) => (x % 2 ? b : a)) : paint(1, n, (_, y) => (y % 2 ? b : a)),
  )
}

/** The big top's fabric: a patchwork with sand stitching (walls) or rainbow stripes (roof). */
export function rainbowToon(colors: readonly string[], patch: boolean): THREE.MeshToonMaterial {
  const key = `rainbow:${colors.join()}:${patch}`
  if (!patch) return mappedToon(key, () => paint(14, 1, (x) => colors[x % colors.length]))
  // 8 × 4 patches of 8 px, dashed stitching on their borders (the mock-up's 3 px dashes on 16 px).
  return mappedToon(key, () =>
    paint(64, 32, (x, y) => {
      const seam = (x % 8 === 0 && (y >> 1) % 2 === 0) || (y % 8 === 0 && (x >> 1) % 2 === 0)
      return seam ? SAND : colors[((x >> 3) * 3 + (y >> 3) * 5) % colors.length]
    }),
    THREE.DoubleSide,
  )
}

// The characters' three-step toon ramp, reached through a cached material (materials.ts keeps it private).
const gradientMap = toon(INK).gradientMap
const lycraCache = new Map<string, THREE.MeshToonMaterial>()

/** Stretched fabric: two-sided toon without the rim (the mock-up's `lycra`). */
export function lycra(color: string, opacity = 1): THREE.MeshToonMaterial {
  const key = `${color}:${opacity}`
  const cached = lycraCache.get(key)
  if (cached) return cached
  // A translucent lycra is a flat shape (petal, shine, sail, flag): one pass paints the same pixels as
  // three's back-then-front pair, at half the draws and without re-resolving the program (G5).
  const material = new THREE.MeshToonMaterial({ color, gradientMap, side: THREE.DoubleSide, transparent: opacity < 1, opacity, forceSinglePass: opacity < 1 })
  lycraCache.set(key, material)
  return material
}
