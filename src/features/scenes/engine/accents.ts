// Moving accents (006, spike shared/accents.ts): at most MAX_ACCENTS per scene, 1 draw each (2 at
// most): sliding-texture water for a river or a waterfall, a waving flag, swaying bunting, smoke, a
// flame, a light beam, a swaying flower, a small animal (whole-body moves only). Every `update(time)`
// is a pure function of time; water slides a small generated texture (no per-pixel shader maths).
import * as THREE from 'three'
import { ANIMAL_COLOURS, DUSK, FLOWER_COLOURS, MUTED, SAND, SUN_GLOW, TANGERINE, WATER_A, WATER_B, WHITE } from '@/domain/golden-hour'
import { smoothstep, wrap } from '@/domain/motion'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { animal, type AnimalKind } from './animals'
import { bakeParts, G, toon, toonVertexColors } from './characters'
import { flower, type FlowerKind } from './flowers'
import { flat, GOLD } from './props'
import type { Accent } from './scenario'

/** Small sRGB RGBA texture painted texel by texel (linear filter, repeat on both axes). */
function paint(width: number, height: number, texel: (x: number, y: number) => string): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // The texture is tagged sRGB: store the hex bytes as they are.
      const rgb = parseInt(texel(x, y).slice(1), 16)
      const i = (y * width + x) * 4
      data[i] = (rgb >> 16) & 255
      data[i + 1] = (rgb >> 8) & 255
      data[i + 2] = rgb & 255
      data[i + 3] = 255
    }
  }
  const texture = new THREE.DataTexture(data, width, height)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export interface RiverOptions {
  /** World x range and ground z range of the strip (z0 < z1). */
  x0: number
  x1: number
  z0: number
  z1: number
  /** Flow in world units per second, + to screen right. Keep |speed| < 6 × period (half a period per frame at 12 fps). */
  speed?: number
  /** World length of one pattern repeat along the flow (default 1.2). */
  period?: number
  /** Height above the ground (default 0.02: just above the engine's still lagoon at 0.015). */
  y?: number
  /** Deep and light water colours (default WATER_A, WATER_B). */
  colours?: readonly [string, string]
}

/** River texel: rows 0 (near bank) to 7 (far bank), two dashed highlight lanes offset from each other. */
function riverTexel(x: number, row: number, deep: string, light: string): string {
  if ((row === 2 && x >= 3 && x < 10) || (row === 5 && x >= 14 && x < 22)) return light
  if (row === 7 && x % 12 < 7) return WHITE
  return row % 4 === 0 ? light : deep
}

/**
 * RIVER: one quad lying on the ground with a 24 × 8 repeating texture whose offset slides along x.
 * 1 draw. Repeat = strip length / period.
 */
export function riverStrip(options: RiverOptions): Accent {
  const { x0, x1, z0, z1, speed = 0.6, period = 1.2, y = 0.02 } = options
  const [deep, light] = options.colours ?? [WATER_A, WATER_B]
  const texture = paint(24, 8, (x, row) => riverTexel(x, row, deep, light))
  texture.repeat.set(Math.max(1, (x1 - x0) / period), 1)
  const material = new THREE.MeshBasicMaterial({ map: texture })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  quad.name = 'accent-river'
  quad.rotation.x = -Math.PI / 2
  quad.position.set((x0 + x1) / 2, y, (z0 + z1) / 2)
  quad.scale.set(x1 - x0, z1 - z0, 1)
  return {
    object: quad,
    update(time) {
      // The pattern moves +x when the offset decreases.
      texture.offset.x = wrap((-time * speed) / period, 1)
    },
    dispose() {
      texture.dispose()
      material.dispose()
      quad.geometry.dispose()
    },
  }
}

export interface WaterfallOptions {
  /** Centre x, ground z of the falling sheet (it faces the camera), its width and top / bottom heights. */
  x: number
  z: number
  width: number
  top: number
  bottom?: number
  /** Fall speed, world units per second (keep < 6 × period). */
  speed?: number
  /** World height of one pattern repeat (default 0.5). */
  period?: number
  /** Adds a pulsing foam ellipse at the foot: a second draw. */
  foam?: boolean
}

function waterfallTexel(col: number, row: number): string {
  if ((col === 1 && row % 24 < 9) || (col === 5 && (row + 12) % 24 < 8)) return WHITE
  if (col === 3 && (row + 5) % 12 < 4) return WATER_B
  return col % 3 === 0 ? WATER_B : WATER_A
}

/** WATERFALL: one upright quad with an 8 × 24 streak texture sliding down. 1 draw (2 with foam). */
export function waterfall(options: WaterfallOptions): Accent {
  const { x, z, width, top, bottom = 0, speed = 1.2, period = 0.5, foam = false } = options
  const texture = paint(8, 24, waterfallTexel)
  const height = top - bottom
  texture.repeat.set(Math.max(1, Math.round(width / 0.25)), height / period)
  const material = new THREE.MeshBasicMaterial({ map: texture })
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  sheet.name = 'waterfall-sheet'
  sheet.position.set(x, bottom + height / 2, z)
  sheet.scale.set(width, height, 1)
  const group = new THREE.Group().add(sheet)
  group.name = 'accent-waterfall'
  const froth = foam ? new THREE.Mesh(G.circle, flat(WHITE)) : null
  if (froth) {
    froth.rotation.x = -Math.PI / 2
    froth.position.set(x, bottom + 0.02, z + 0.12)
    group.add(froth)
  }
  return {
    object: group,
    update(time) {
      // v grows upwards: a growing offset slides the streaks down.
      texture.offset.y = wrap((time * speed) / period, 1)
      froth?.scale.set(width * (0.62 + Math.sin(time * 5) * 0.05), 0.22 + Math.sin(time * 7 + 1) * 0.03, 1)
    },
    dispose() {
      texture.dispose()
      material.dispose()
      sheet.geometry.dispose()
    },
  }
}

/** A vertex-colour attribute from one hex colour per vertex. */
function colourAttribute(colours: readonly string[]): THREE.BufferAttribute {
  const c = new THREE.Color()
  const array = new Float32Array(colours.length * 3)
  colours.forEach((hex, i) => c.set(hex).toArray(array, i * 3))
  return new THREE.BufferAttribute(array, 3)
}

function vertexFlat(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: WHITE, vertexColors: true, side: THREE.DoubleSide })
}

export interface FlagOptions {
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

export interface BuntingOptions {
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
        positions.set([x0 + (x1 - x0) * u, ry + 0.006, z, x0 + (x1 - x0) * u, ry - 0.006, z], (ropeStart + i * 2) * 3)
      }
      const len = step * 0.75
      for (let i = 0; i < n; i++) {
        const ua = (i + 0.1) / n
        const ub = (i + 0.9) / n
        const swing = Math.sin(time * speed + i * 0.9) * 0.35
        const ax = x0 + (x1 - x0) * ua
        const bx = x0 + (x1 - x0) * ub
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

export interface SmokeOptions {
  /** Base of the column (top of a fire, a chimney, a chai pot). */
  x: number
  y: number
  z: number
  /** Puffs in the column, height they rise to, their largest size, seconds for one puff to rise. */
  puffs?: number
  rise?: number
  size?: number
  period?: number
  colour?: string
}

const puffMatrix = new THREE.Matrix4()
const puffTurn = new THREE.Quaternion()
const puffAt = new THREE.Vector3()
const puffSize = new THREE.Vector3()

/** SMOKE: soft toon puffs rising, growing then shrinking, drifting right. One instanced draw. */
export function smoke(options: SmokeOptions): Accent {
  const { x, y, z, puffs = 5, rise = 0.9, size = 0.16, period = 3.2 } = options
  const puffsMesh = new THREE.InstancedMesh(G.blob, toon(options.colour ?? MUTED), puffs)
  puffsMesh.name = 'accent-smoke'
  puffsMesh.frustumCulled = false
  return {
    object: puffsMesh,
    update(time) {
      for (let k = 0; k < puffs; k++) {
        const u = wrap(time / period + k / puffs, 1)
        const grow = Math.sin(Math.PI * u) * (0.4 + 0.6 * u)
        puffAt.set(x + u * u * rise * 0.35 + Math.sin(time * 1.3 + k) * 0.03, y + u * rise, z)
        puffSize.setScalar((size * grow) / 0.2)
        puffsMesh.setMatrixAt(k, puffMatrix.compose(puffAt, puffTurn, puffSize))
      }
      puffsMesh.instanceMatrix.needsUpdate = true
    },
    dispose() {
      puffsMesh.dispose()
    },
  }
}

/** `g` without uv and normal, one flat colour per vertex. */
function tinted(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  g.setAttribute('color', colourAttribute(Array.from({ length: g.getAttribute('position').count }, () => hex)))
  return g
}

/** Outer tangerine cone and inner glow cone, as one geometry; scaled per accent, shared by all flames. */
function flameGeometry(): THREE.BufferGeometry {
  const parts = [tinted(new THREE.ConeGeometry(1, 1, 10).translate(0, 0.5, 0), TANGERINE), tinted(new THREE.ConeGeometry(0.55, 0.7, 10).translate(0, 0.35, 0.15), SUN_GLOW)]
  const count = parts.reduce((n, g) => n + g.getAttribute('position').count, 0)
  const position = new Float32Array(count * 3)
  const colour = new Float32Array(count * 3)
  const index: number[] = []
  let base = 0
  for (const g of parts) {
    position.set(g.getAttribute('position').array, base * 3)
    colour.set(g.getAttribute('color').array, base * 3)
    const source = g.index
    if (source) for (let i = 0; i < source.count; i++) index.push(base + source.getX(i))
    base += g.getAttribute('position').count
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  geometry.setIndex(index)
  return geometry
}

export interface FlameOptions {
  x: number
  z: number
  /** Base height (top of the logs) and flame size (world units). */
  y?: number
  size?: number
  phase?: number
}

/** FLAME: two flickering cones (outer tangerine, inner glow) in ONE mesh, scaled each frame. 1 draw. */
export function flame(options: FlameOptions): Accent {
  const { x, z, y = 0.06, size = 0.4, phase = 0 } = options
  const geometry = flameGeometry()
  const material = new THREE.MeshBasicMaterial({ color: WHITE, vertexColors: true })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'accent-flame'
  mesh.position.set(x, y, z)
  return {
    object: mesh,
    update(time) {
      const k = 1 + Math.sin(time * 13 + phase) * 0.12 + Math.sin(time * 7.3 + phase) * 0.08
      mesh.scale.set(size * 0.3, size * k, size * 0.3)
      mesh.rotation.z = Math.sin(time * 5 + phase) * 0.08
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export interface BeamOptions {
  /** Source point, beam length and width at its far end (world units). */
  x: number
  y: number
  z: number
  length?: number
  width?: number
  colour?: string
  /** Rest angle (rad, 0 = straight up, + leans left), swing amplitude and speed (rad/s). */
  angle?: number
  swing?: number
  speed?: number
  opacity?: number
}

const BEAM = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3)).setIndex([0, 2, 1])

/** LIGHT BEAM: an additive triangle from a source, swinging slowly. 1 draw (transparent). */
export function lightBeam(options: BeamOptions): Accent {
  const { x, y, z, length = 1.6, width = 0.5, angle = 0, swing = 0.5, speed = 0.6, opacity = 0.35 } = options
  const material = new THREE.MeshBasicMaterial({ color: options.colour ?? SUN_GLOW, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
  const mesh = new THREE.Mesh(BEAM, material)
  mesh.name = 'accent-beam'
  mesh.position.set(x, y, z)
  mesh.scale.set(width, length, 1)
  return {
    object: mesh,
    update(time) {
      mesh.rotation.z = angle + Math.sin(time * speed) * swing
    },
    dispose() {
      material.dispose()
    },
  }
}

/** Bakes the toon meshes under `group` into ONE vertex-coloured toon mesh (1 draw); the parts are dropped. */
function oneDraw(group: THREE.Object3D, name: string): THREE.Mesh {
  const parts: THREE.Mesh[] = []
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) parts.push(o)
  })
  const object = new THREE.Mesh(bakeParts(parts, group, true), toonVertexColors())
  object.name = name
  return object
}

export interface SwayingFlowerOptions {
  /** Ground spot of the stem's foot (world units). */
  x: number
  z: number
  /** Flower height (default 0.45: a little taller than the patches, so the sway reads). */
  height?: number
  /** Head colour (default the first FLOWER_COLOURS). */
  colour?: string
  kind?: FlowerKind
  /** Several flowers in one clump swaying together (default 1), spread over `spread` world units. */
  count?: number
  spread?: number
  /** Sway angle in radians each side (default 0.22), speed in radians/s (default 1.8), phase. */
  amount?: number
  speed?: number
  phase?: number
}

/** ONE flower (or a small clump) swaying from its foot: whole-mesh roll, 1 draw. Readable at 12 fps. */
export function swayingFlower(options: SwayingFlowerOptions): Accent {
  const { x, z, height = 0.45, colour = FLOWER_COLOURS[0], kind = 'daisy', count = 1, spread = 0.16, amount = 0.22, speed = 1.8, phase = 0 } = options
  const rng = mulberry32(fnv1a(`sway:${x}:${z}:${colour}`))
  const first = FLOWER_COLOURS.findIndex((c) => c === colour)
  const group = new THREE.Group()
  for (let i = 0; i < count; i++) {
    const f = flower(rng, kind, i === 0 ? colour : FLOWER_COLOURS[(first + i * 2 + FLOWER_COLOURS.length) % FLOWER_COLOURS.length], height * (1 - i * 0.12), true)
    f.position.x = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread
    group.add(f)
  }
  const object = oneDraw(group, 'accent-flower')
  object.position.set(x, 0, z)
  return {
    object,
    update(time) {
      object.rotation.z = Math.sin(time * speed + phase) * amount
    },
    dispose() {
      object.geometry.dispose()
    },
  }
}

/** Whole-body moves an animal accent may make (several at once is fine). */
export type AnimalMotion = 'slide' | 'bob' | 'rock' | 'turn'

export interface AnimalAccentOptions {
  kind: AnimalKind
  /** Ground spot (world units); `y` lifts it (a bird on a fence top, a duck on the water at 0.02). */
  x: number
  z: number
  y?: number
  colour?: string
  /** Size factor (default 1). */
  scale?: number
  /** Yaw at rest (0: profile facing right, π: facing left). */
  turn?: number
  /**
   * 'slide': back and forth from x to `x1` (turning round at each end); 'bob': up and down by `bob`;
   * 'rock': roll by `rock` rad; 'turn': looks round by `look` rad. Default ['bob'].
   */
  motion?: AnimalMotion | readonly AnimalMotion[]
  x1?: number
  /** Seconds for one slide leg (default 6), bob / rock / turn period (default 1.2 / 1.6 / 5). */
  slideS?: number
  period?: number
  bob?: number
  rock?: number
  look?: number
  phase?: number
}

/** Seconds an animal takes to turn round at the end of a slide leg. */
const SLIDE_TURN_S = 0.4

/** x and yaw of an animal sliding out from `x` to `x1` and back, `slideS` per leg, at time `t`. */
function slide(x: number, x1: number, slideS: number, t: number): { x: number; yaw: number } {
  const leg = Math.floor(t / slideS)
  const u = t / slideS - leg
  const out = leg % 2 === 0
  const k = smoothstep(0, 1, u)
  const dir = (out ? x1 - x : x - x1) > 0 ? 0 : Math.PI
  const back = dir === 0 ? Math.PI : 0
  return { x: out ? x + (x1 - x) * k : x1 + (x - x1) * k, yaw: back + (dir - back) * smoothstep(0, 1, (u * slideS) / SLIDE_TURN_S) }
}

/**
 * A small animal as ONE moving accent (1 draw): only whole-body moves (slide, bob, rock, turn), all
 * pure in time: a duck sliding along the river, a bird bobbing on a fence, an owl turning round.
 */
export function animalAccent(options: AnimalAccentOptions): Accent {
  const { kind, x, z, y = 0, scale = 1, turn = 0, x1 = x, slideS = 6, phase = 0 } = options
  const motions = new Set<AnimalMotion>(typeof options.motion === 'string' ? [options.motion] : (options.motion ?? ['bob']))
  const period = options.period ?? (motions.has('bob') ? 1.2 : motions.has('rock') ? 1.6 : 5)
  const bob = options.bob ?? 0.05
  const rock = options.rock ?? 0.18
  const look = options.look ?? 0.9
  const object = oneDraw(animal(kind, options.colour ?? ANIMAL_COLOURS[kind]), `accent-${kind}`)
  object.scale.setScalar(scale)
  object.rotation.order = 'YXZ'
  return {
    object,
    update(time) {
      const t = time + phase
      const sliding = motions.has('slide') && x1 !== x ? slide(x, x1, slideS, t) : { x, yaw: turn }
      const yaw = sliding.yaw + (motions.has('turn') ? Math.sin((t / period) * Math.PI * 2) * look : 0)
      object.position.set(sliding.x, y + (motions.has('bob') ? Math.abs(Math.sin((t / period) * Math.PI)) * bob : 0), z)
      object.rotation.y = yaw
      object.rotation.z = motions.has('rock') ? Math.sin((t / period) * Math.PI * 2) * rock : 0
    },
    dispose() {
      object.geometry.dispose()
    },
  }
}
