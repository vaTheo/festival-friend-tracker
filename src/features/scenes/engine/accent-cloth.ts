// Cloth accents: a waving flag and swaying bunting, each ONE vertex-coloured mesh whose vertices move.
import * as THREE from 'three'
import { DUSK, MUTED, SAND, TANGERINE } from '@/domain/golden-hour'
import { lerp } from '@/domain/motion'
import { colourAttribute, vertexFlat } from './accent-helpers'
import { GOLD } from './props'
import type { Accent } from './scenario'

interface FlagOptions {
  /** Ground spot of the pole, pole height, cloth width and height (world units). */
  x: number
  z: number
  height?: number
  width?: number
  clothHeight?: number
  /** Cloth stripes (top to bottom) and pole colour. */
  colours?: readonly string[]
  pole?: string
  /** Wave speed (rad/s) and phase. */
  speed?: number
  phase?: number
}

const FLAG_COLS = 8

/** FLAG: pole and a waving striped cloth in ONE mesh (the cloth's vertices move). 1 draw. */
export function flag(options: FlagOptions): Accent {
  const { x, z, height = 1.6, width = 0.6, clothHeight = 0.36, speed = 3, phase = 0 } = options
  const stripes = options.colours ?? [TANGERINE, SAND, TANGERINE]
  const poleColour = options.pole ?? DUSK
  const cols = FLAG_COLS
  const rows = stripes.length
  // Pole: a thin quad facing the camera (4 vertices), then two vertex rows per stripe (hard colour edges).
  const positions: number[] = [-0.02, 0, 0, 0.02, 0, 0, 0.02, height + 0.05, 0, -0.02, height + 0.05, 0]
  const colours: string[] = [poleColour, poleColour, poleColour, poleColour]
  const index: number[] = [0, 1, 2, 0, 2, 3]
  const clothStart = 4
  for (let r = 0; r < rows; r++) {
    for (const edge of [r, r + 1]) {
      for (let c = 0; c <= cols; c++) {
        positions.push(0, height - (edge / rows) * clothHeight, 0)
        colours.push(stripes[r])
      }
    }
    const base = clothStart + r * 2 * (cols + 1)
    for (let c = 0; c < cols; c++) {
      const a = base + c
      const d = base + cols + 1 + c
      index.push(a, a + 1, d + 1, a, d + 1, d)
    }
  }
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.Float32BufferAttribute(positions, 3)
  position.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', colourAttribute(colours))
  geometry.setIndex(index)
  const material = vertexFlat()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'accent-flag'
  mesh.position.set(x, 0, z)
  mesh.frustumCulled = false
  const array = position.array
  return {
    object: mesh,
    update(time) {
      for (let r = 0; r < rows; r++) {
        for (let k = 0; k < 2; k++) {
          const v = (r + k) / rows
          for (let c = 0; c <= cols; c++) {
            const u = c / cols
            const i = (clothStart + (r * 2 + k) * (cols + 1) + c) * 3
            const wave = Math.sin(time * speed + phase - u * 4.2)
            array[i] = 0.02 + u * width * (1 - 0.06 * (1 + wave) * u)
            array[i + 1] = height - v * clothHeight - u * 0.05 + wave * 0.035 * u
            array[i + 2] = wave * 0.12 * u
          }
        }
      }
      position.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

interface BuntingOptions {
  /** Rope from (x0, y) to (x1, y) at depth z, sagging by `sag`; a pennant every `step`. */
  x0: number
  x1: number
  y: number
  z: number
  sag?: number
  step?: number
  colours?: readonly string[]
  speed?: number
}

/** Height of a sagging rope at `u` in [0, 1]. */
function ropeY(y: number, sag: number, u: number): number {
  return y - Math.sin(u * Math.PI) * sag
}

/** BUNTING: a rope and its pennants swinging in the wind, ONE mesh. 1 draw. */
export function swayingBunting(options: BuntingOptions): Accent {
  const { x0, x1, y, z, sag = 0.15, step = 0.24, speed = 2.2 } = options
  const palette = options.colours ?? [TANGERINE, SAND, MUTED, GOLD]
  const n = Math.max(2, Math.round((x1 - x0) / step))
  const positions = new Float32Array((n * 3 + (n + 1) * 2) * 3)
  const colours: string[] = []
  const index: number[] = []
  for (let i = 0; i < n; i++) {
    const colour = palette[i % palette.length]
    colours.push(colour, colour, colour)
    index.push(i * 3, i * 3 + 1, i * 3 + 2)
  }
  const ropeStart = n * 3
  for (let i = 0; i <= n; i++) {
    colours.push(DUSK, DUSK)
    if (i < n) {
      const a = ropeStart + i * 2
      index.push(a, a + 2, a + 3, a, a + 3, a + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(positions, 3)
  position.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', colourAttribute(colours))
  geometry.setIndex(index)
  const material = vertexFlat()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'accent-bunting'
  mesh.frustumCulled = false
  return {
    object: mesh,
    update(time) {
      const droop = sag + Math.sin(time * 0.9) * sag * 0.25
      for (let i = 0; i <= n; i++) {
        const u = i / n
        const ry = ropeY(y, droop, u)
        positions.set([lerp(x0, x1, u), ry + 0.006, z, lerp(x0, x1, u), ry - 0.006, z], (ropeStart + i * 2) * 3)
      }
      const len = step * 0.75
      for (let i = 0; i < n; i++) {
        const ua = (i + 0.1) / n
        const ub = (i + 0.9) / n
        const swing = Math.sin(time * speed + i * 0.9) * 0.35
        const ax = lerp(x0, x1, ua)
        const bx = lerp(x0, x1, ub)
        const ya = ropeY(y, droop, ua)
        const yb = ropeY(y, droop, ub)
        positions.set([ax, ya, z, (ax + bx) / 2 + Math.sin(swing) * len * 0.5, (ya + yb) / 2 - len * Math.cos(swing), z + Math.sin(swing) * len, bx, yb, z], i * 9)
      }
      position.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
