// Background props (003 R19 port of the mock-up's `petalGeo`, `lycraFlower`, `lycraSail`, `speaker`,
// `flagBanner`, the string-art `mandala`, `rainbowTex`, `hippieTent`, `festoon`, the circus ring,
// `campfire`, `tipi`, `bush` and the jetty), plus the comic marks and guest extras of the gags
// (T071). Geometries are unit-sized and shared, materials and textures cached per colour, so a stage
// owns almost no GPU resource for its props (the festoon rope and the baked parts are the exceptions,
// see there).
import * as THREE from 'three'
import { CORAL, DUSK, INK, LAGOON, MAGENTA, MUTED, OLIVE, OLIVE_DEEP, SAND, SCENE_HAIR, SCENE_OUTFITS, SCENE_PANTS, SUN, SUN_GLOW, TANGERINE, TERRACOTTA, WATER_B, WHITE } from '@/domain/golden-hour'
import type { Accessory, Activity, CharacterSpec } from '@/domain/scene-spec'
import { pick, range, shuffle } from '@/domain/seed'
import type { Rng } from '@/domain/seed'
import { bakeParts, chibi, G, mesh, toon, toonVertexColors, type Chibi } from './characters'

/** A built prop or activity: the object to place, and its motion (also posed at the still time). */
export interface Piece {
  obj: THREE.Object3D
  update(time: number): void
  /** Size relative to the characters' scale (tall acts shrink to stay under the bars). */
  scale?: number
  /** World z replacing the one from `CharacterSpec.depth` (river acts sit on the bank or in the water). */
  z?: number
}

/** The stage's window on the ground plane, in world units, for props that must follow its shape. */
export interface StageFrame {
  /** Width of the window's side insets. */
  inset: number
  /** Ground z of the window bottom. */
  near: number
  /** Ground shape from z `far` to the window bottom with its rounded corners; the caller owns it. */
  ground(far: number): THREE.BufferGeometry
}

/** What one scene kind adds to the generic builder: prop layout, crowd placement and motion. */
export interface KindStage {
  /** Sun x in [0, 1] once laid out (the dancefloor moves it behind the booth). */
  sunX: number
  /** Re-fills the prop groups for a stage `width` world units wide; `usable` excludes side margins. */
  layout(width: number, usable: number, frame: StageFrame): void
  /** World x of a character, after `layout`. */
  characterX(character: CharacterSpec, usable: number): number
  update(time: number): void
  /** Frees what the stage owns (shared geometries and materials stay). */
  dispose(): void
}

export const WOOD = SCENE_HAIR[1]
const PLUM = SCENE_PANTS[4]
// Mock-up literals without a token: hot pink, lime and violet are decorative outfits (R19 note i).
export const PINK = SCENE_OUTFITS[0]
export const VIOLET = SCENE_OUTFITS[1]
export const LIME = SCENE_OUTFITS[3]
export const GOLD = SCENE_OUTFITS[7]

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
function flatVertexColors(): THREE.MeshBasicMaterial {
  flatVC ??= new THREE.MeshBasicMaterial({ color: WHITE, vertexColors: true })
  return flatVC
}

/**
 * Marks an object that never moves, scales or hides after layout, relative to its parent (G3):
 * `bakeStatic` merges the rigid meshes it reaches through rigid groups only, so anything an update
 * or a gag animates must stay unmarked, and so must the groups above it.
 */
export function rigid<T extends THREE.Object3D>(object: T): T {
  object.userData.rigid = true
  return object
}

function rigidMeshes(node: THREE.Object3D, toonParts: THREE.Mesh[], flatParts: THREE.Mesh[]) {
  for (const child of node.children) {
    if (child.userData.rigid !== true) continue
    if (child instanceof THREE.Mesh && !Array.isArray(child.material)) {
      const material: THREE.Material = child.material
      // Only the cached plain looks: mapped, two-sided, transparent or additive parts keep their own draw.
      const plain = !material.transparent && material.side === THREE.FrontSide && !(material as THREE.MeshBasicMaterial).map
      if (plain && material instanceof THREE.MeshToonMaterial) toonParts.push(child)
      else if (plain && material instanceof THREE.MeshBasicMaterial && !material.vertexColors) flatParts.push(child)
    }
    rigidMeshes(child, toonParts, flatParts)
  }
}

function bakeInto(root: THREE.Object3D, parts: THREE.Mesh[], material: THREE.Material, normals: boolean): THREE.BufferGeometry | null {
  if (parts.length < 2) return null
  const geometry = bakeParts(parts, root, normals)
  const baked = new THREE.Mesh(geometry, material)
  baked.name = 'baked'
  root.add(baked)
  // The parts stay as proxies off the camera's layer: tests and reviews read their places and
  // colours, the baked mesh draws them in one call.
  for (const part of parts) {
    part.layers.set(1)
    part.matrixAutoUpdate = false
  }
  return geometry
}

/**
 * Merges the rigid opaque meshes under `root` into one toon and one flat vertex-colour mesh (one
 * draw each instead of one per part). Returns the geometries made: the caller owns and frees them.
 */
export function bakeStatic(root: THREE.Object3D): THREE.BufferGeometry[] {
  const toonParts: THREE.Mesh[] = []
  const flatParts: THREE.Mesh[] = []
  rigidMeshes(root, toonParts, flatParts)
  const made = [bakeInto(root, toonParts, toonVertexColors(), true), bakeInto(root, flatParts, flatVertexColors(), false)]
  return made.filter((geometry) => geometry !== null)
}

/** sRGB texture painted pixel by pixel: jsdom has no 2D canvas, and DataTexture needs none. */
function paint(width: number, height: number, color: (x: number, y: number) => string): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const hex = color(x, y)
      const i = (y * width + x) * 4
      for (let c = 0; c < 3; c++) data[i + c] = parseInt(hex.slice(1 + 2 * c, 3 + 2 * c), 16)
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
export const RAINBOW_CAP = 64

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
function rainbowToon(colors: readonly string[], patch: boolean): THREE.MeshToonMaterial {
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

/** Unit petal (length 1) of the given width ratio: scaled meshes share one geometry per ratio. */
function petalGeo(width: number): THREE.ShapeGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(width, 0.22, width * 0.85, 0.78, 0, 1)
  shape.bezierCurveTo(-width * 0.85, 0.78, -width, 0.22, 0, 0)
  return new THREE.ShapeGeometry(shape, 16)
}

const PETAL = petalGeo(0.23)
// The mock-up's shine is 0.78 long and 0.035 wide of the petal: one ratio, scaled to 0.78.
const SHINE = petalGeo(0.035 / 0.78)

/** Unit four-corner sail with concave edges (w = h = 1, scaled to each sail). */
const SAIL = (() => {
  const corners: [number, number][] = [[0, 0], [1, 0.3], [0.9, 1], [0.12, 0.7]]
  const shape = new THREE.Shape()
  shape.moveTo(...corners[0])
  for (let i = 1; i <= 4; i++) {
    const a = corners[i - 1]
    const b = corners[i % 4]
    const mx = (a[0] + b[0]) / 2
    const my = (a[1] + b[1]) / 2
    shape.quadraticCurveTo(mx + (0.5 - mx) * 0.3, my + (0.5 - my) * 0.3, ...b)
  }
  // Centred on x so the mesh origin is the sail's middle, inside the stage even at its edges.
  return new THREE.ShapeGeometry(shape, 10).translate(-0.5, 0, 0)
})()

const FLAG = (() => {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.quadraticCurveTo(0.3, 0.35, 0.16, 1.0)
  shape.quadraticCurveTo(0.06, 0.5, 0, 0)
  return new THREE.ShapeGeometry(shape, 8)
})()

// The characters' three-step toon ramp, reached through a cached material (characters.ts keeps it private).
const gradientMap = toon(INK).gradientMap
const lycraCache = new Map<string, THREE.MeshToonMaterial>()

/** Stretched fabric: two-sided toon without the rim (the mock-up's `lycra`). */
function lycra(color: string, opacity = 1): THREE.MeshToonMaterial {
  const key = `${color}:${opacity}`
  const cached = lycraCache.get(key)
  if (cached) return cached
  // A translucent lycra is a flat shape (petal, shine, sail, flag): one pass paints the same pixels as
  // three's back-then-front pair, at half the draws and without re-resolving the program (G5).
  const material = new THREE.MeshToonMaterial({ color, gradientMap, side: THREE.DoubleSide, transparent: opacity < 1, opacity, forceSinglePass: opacity < 1 })
  lycraCache.set(key, material)
  return material
}

/** The signature canopy: seven lycra petals fanning wide behind the DJ, `length` world units. */
export function lycraFlower(colors: readonly string[], length: number): Piece {
  const group = new THREE.Group()
  const petals: THREE.Group[] = []
  const shine = lycra(SAND, 0.35)
  const n = 7
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1)
    const angle = Math.sign(u - 0.5) * (0.5 + Math.abs(u - 0.5) * 2 * 0.95)
    const len = length * (0.8 + Math.abs(u - 0.5) * 0.5) * (i % 2 ? 0.86 : 1)
    const petal = new THREE.Group()
    petal.rotation.z = -angle
    petal.position.z = (i % 2 ? 0.03 : 0) + Math.abs(u - 0.5) * 0.02
    const fabric = new THREE.Mesh(PETAL, lycra(colors[i % colors.length]))
    fabric.scale.setScalar(len)
    const gloss = new THREE.Mesh(SHINE, shine)
    gloss.scale.setScalar(len * 0.78)
    gloss.position.set(len * 0.05, len * 0.1, 0.005)
    petal.add(fabric, gloss)
    group.add(petal)
    petals.push(petal)
  }
  const hub = rigid(mesh(G.circle, toon(SAND), 0, 0, 0.05))
  hub.scale.setScalar(length * 0.09)
  const hub2 = rigid(mesh(G.circle, toon(colors[1]), 0, 0, 0.06))
  hub2.scale.setScalar(length * 0.05)
  group.add(hub, hub2)
  return {
    obj: rigid(group),
    update(time) {
      for (let i = 0; i < petals.length; i++) {
        petals[i].scale.y = 1 + Math.sin(time * 1.1 + i * 1.3) * 0.035
        petals[i].rotation.y = Math.sin(time * 0.8 + i) * 0.08
      }
    },
  }
}

/** Four-corner sail `w` × `h` centred on x at height `y`, on a pole at local `poleX` down to the ground. */
export function lycraSail(w: number, h: number, y: number, poleX: number, color: string): Piece {
  const group = new THREE.Group()
  const sail = new THREE.Mesh(SAIL, lycra(color, 0.96))
  sail.scale.set(w, h, 1)
  sail.position.y = y
  const pole = rigid(mesh(G.cyl, toon(WOOD), poleX, y / 2, 0.05))
  pole.scale.set(0.018, y, 0.018)
  group.add(sail, pole)
  return {
    obj: rigid(group),
    update(time) {
      sail.rotation.x = Math.sin(time * 0.9 + w) * 0.12
    },
  }
}

export function speaker(): THREE.Group {
  const group = rigid(new THREE.Group())
  const box = rigid(mesh(G.box, toon(INK), 0, 0.3, 0))
  box.scale.set(0.32, 0.6, 0.26)
  group.add(box)
  for (const y of [0.18, 0.44]) {
    const cone = rigid(mesh(G.circle, toon(PLUM), 0, y, 0.135))
    cone.scale.setScalar(y < 0.3 ? 0.11 : 0.07)
    group.add(cone)
  }
  return group
}

/** Tall psy flag on a pole; `rng` sets its sway phase. */
export function flagBanner(rng: Rng, color: string, color2: string): Piece {
  const group = new THREE.Group()
  const pole = rigid(mesh(G.cyl, toon(WOOD), 0, 0.75, 0))
  pole.scale.set(0.016, 1.5, 0.016)
  const flag = new THREE.Mesh(FLAG, lycra(color))
  flag.position.set(0.01, 0.45, 0)
  const inner = new THREE.Mesh(FLAG, lycra(color2))
  inner.position.set(0.01, 0.45, 0.01)
  inner.scale.set(0.5, 0.8, 1)
  group.add(pole, flag, inner)
  const phase = rng() * 6
  return {
    obj: rigid(group),
    update(time) {
      flag.rotation.y = Math.sin(time * 1.4 + phase) * 0.3
      inner.rotation.y = flag.rotation.y * 1.2
    },
  }
}

const RING = new THREE.TorusGeometry(1, 0.025, 6, 40)

/** String-art chords of the header mandala (24 at the rim skipping 9, 12 inside skipping 4), unit radius. */
const CHORDS = (() => {
  const points: number[] = []
  const chords = (n: number, skip: number, r: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const b = ((i + skip) / n) * Math.PI * 2
      points.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(b) * r, Math.sin(b) * r, 0)
    }
  }
  chords(24, 9, 1)
  chords(12, 4, 0.58)
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
})()
const chordMat = new THREE.LineBasicMaterial({ color: SUN, transparent: true, opacity: 0.85 })

/**
 * Dancefloor string art: an abstract radial web of straight chords in a ring, framed by two poles.
 * Geometry only, no figure, script or temple shape (FR-020, reference/psytrance-motifs.md).
 */
export function mandala(radius: number): Piece {
  const group = new THREE.Group()
  const height = radius * 2 + 0.45
  const web = new THREE.Group()
  web.position.y = height - radius
  web.scale.setScalar(radius)
  web.add(new THREE.Mesh(RING, toon(SUN)), new THREE.LineSegments(CHORDS, chordMat))
  const inner = new THREE.Mesh(RING, toon(SAND))
  inner.scale.setScalar(0.3)
  web.add(inner)
  group.add(web)
  for (const side of [-1, 1]) {
    const pole = rigid(mesh(G.cyl, toon(WOOD), side * (radius + 0.06), height / 2, -0.02))
    pole.scale.set(0.016, height, 0.016)
    group.add(pole)
  }
  return {
    obj: rigid(group),
    update(time) {
      web.rotation.z = time * 0.05
    },
  }
}

const TENT_WALL = new THREE.CylinderGeometry(0.55, 0.55, 0.42, 20, 1, true)
const TENT_ROOF = new THREE.ConeGeometry(0.7, 0.55, 14)
const TENT_DOOR = new THREE.CircleGeometry(0.19, 3)
// Mock-up big-top colours; its green and purple become the lime and violet outfits.
const TENT_COLORS = [CORAL, SUN, LIME, LAGOON, VIOLET, TANGERINE, PINK] as const

/** The finial's sun disc and eight rays, as parts of `finial` (built per tent, baked once below). */
function finialParts(finial: THREE.Object3D): THREE.Mesh[] {
  const disc = rigid(mesh(G.circle, flat(SUN)))
  disc.scale.setScalar(0.075)
  const parts = [disc]
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const ray = rigid(mesh(G.cone, flat(TANGERINE), Math.cos(a) * 0.11, Math.sin(a) * 0.11, -0.005))
    ray.scale.set(0.022, 0.06, 0.01)
    ray.rotation.z = a - Math.PI / 2
    parts.push(ray)
  }
  finial.add(...parts)
  return parts
}

// Same disc and rays on every tent: one shared baked geometry, like the unit geometries.
const FINIAL = (() => {
  const template = new THREE.Group()
  return bakeParts(finialParts(template), template, false)
})()

/** Hippie big top: patchwork walls, rainbow roof, scalloped valance and a turning sun finial. */
export function hippieTent(rng: Rng): Piece {
  const colors = shuffle(rng, TENT_COLORS)
  const group = rigid(new THREE.Group())
  const wall = mesh(TENT_WALL, rainbowToon(colors, true), 0, 0.21, 0)
  const roof = mesh(TENT_ROOF, rainbowToon(colors, false), 0, 0.7, 0)
  group.add(wall, roof)
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * Math.PI * 2
    const scallop = rigid(mesh(G.ball, toon(colors[i % colors.length]), Math.sin(a) * 0.69, 0.41, Math.cos(a) * 0.69))
    scallop.scale.set(1.3, 0.9, 1.3)
    group.add(scallop)
  }
  const door = rigid(mesh(TENT_DOOR, flat(DUSK), 0, 0.1, 0.56))
  door.rotation.z = Math.PI / 2
  const pole = rigid(mesh(G.cyl, toon(DUSK), 0, 1.04, 0))
  pole.scale.set(0.012, 0.22, 0.012)
  // The finial turns: its parts are proxies of the one shared baked mesh inside it.
  const finial = new THREE.Group()
  finial.position.set(0, 1.2, 0.02)
  for (const part of finialParts(finial)) {
    part.updateMatrix()
    part.layers.set(1)
    part.matrixAutoUpdate = false
  }
  finial.add(new THREE.Mesh(FINIAL, flatVertexColors()))
  group.add(door, pole, finial)
  return {
    obj: group,
    update(time) {
      finial.rotation.z = time * 0.5
    },
  }
}

const ROPE = new THREE.LineBasicMaterial({ color: DUSK })
const FESTOON_COLORS = [GOLD, CORAL, LIME, SCENE_OUTFITS[4], PINK, SUN] as const

/**
 * String of warm paper lanterns from `x0` to `x1` at height `y`, sagging between its poles; `step`
 * is the lantern spacing. The rope is one line whose geometry this festoon owns: `dispose` frees it.
 */
export function festoon(rng: Rng, x0: number, x1: number, y: number, step: number, sag: number): Piece & { dispose(): void } {
  const group = rigid(new THREE.Group())
  const n = Math.max(5, Math.round((x1 - x0) / step))
  const at = (u: number) => new THREE.Vector3(x0 + (x1 - x0) * u, y - Math.sin(u * Math.PI) * sag - Math.sin((u * Math.PI * n) / 3) ** 2 * sag * 0.25, 0)
  const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: n * 2 + 1 }, (_, i) => at(i / (n * 2)))), ROPE)
  group.add(rope)
  // Lantern size follows the spacing, so a scaled-up festoon keeps the mock-up's proportions.
  const size = step / 0.45
  // The halos pulse every frame: one instanced draw (same additive material, same order) instead of
  // one mesh per lantern; the bulbs never move and get baked with the stage's other rigid parts.
  const glows = new THREE.InstancedMesh(G.circle, flat(SUN_GLOW, 0.3), n - 1)
  glows.frustumCulled = false
  const glowAt = new Float32Array((n - 1) * 2)
  for (let i = 1; i < n; i++) {
    const p = at(i / n)
    const bulb = rigid(mesh(G.ball, flat(FESTOON_COLORS[i % FESTOON_COLORS.length]), p.x, p.y - 0.07 * size, p.z))
    bulb.scale.set(1.15 * size, 1.35 * size, 1.15 * size)
    group.add(bulb)
    glowAt[(i - 1) * 2] = p.x
    glowAt[(i - 1) * 2 + 1] = p.y - 0.07 * size
  }
  group.add(glows)
  const matrices = glows.instanceMatrix.array
  const phase = rng() * 9
  const festoonPiece = {
    obj: group,
    update(time: number) {
      // Written in place: a uniform scale and a translation, the matrix the halo meshes had.
      for (let i = 0; i < n - 1; i++) {
        const s = (0.11 + Math.sin(time * 3 + i * 2.1 + phase) * 0.02) * size
        const m = i * 16
        matrices[m] = s
        matrices[m + 5] = s
        matrices[m + 10] = s
        matrices[m + 12] = glowAt[i * 2]
        matrices[m + 13] = glowAt[i * 2 + 1]
        matrices[m + 14] = -0.02
        matrices[m + 15] = 1
      }
      glows.instanceMatrix.needsUpdate = true
    },
    dispose() {
      rope.geometry.dispose()
      glows.dispose()
    },
  }
  festoonPiece.update(0)
  return festoonPiece
}

const RING_SAND = SCENE_HAIR[3]
// Its own thin tube: G.torus scaled to a ring several units wide made a kerb as thick as a dancer.
const KERB = new THREE.TorusGeometry(1, 0.03, 6, 64)

/** Circus ring: a sawdust disc `rx` × `rz` on the ground with a striped kerb. */
export function circusRing(rx: number, rz: number): THREE.Group {
  const group = rigid(new THREE.Group())
  const floor = rigid(mesh(G.circle, toon(RING_SAND), 0, 0.006, 0))
  floor.rotation.x = -Math.PI / 2
  floor.scale.set(rx, rz, 1)
  const kerb = mesh(KERB, stripedToon(PINK, SUN, 24, true), 0, 0.03, 0)
  kerb.rotation.x = -Math.PI / 2
  kerb.scale.set(rx, rz, 1)
  group.add(floor, kerb)
  return group
}

/** Three crossed logs, two flickering flames and a warm halo; `rng` sets the flicker phase. */
export function campfire(rng: Rng): Piece {
  const group = rigid(new THREE.Group())
  for (let i = 0; i < 3; i++) {
    const log = rigid(mesh(G.cyl, toon(WOOD), 0, 0.04, 0))
    log.scale.set(0.035, 0.32, 0.035)
    log.rotation.set(Math.PI / 2, 0, (i / 3) * Math.PI)
    group.add(log)
  }
  const outer = mesh(G.cone, flat(TANGERINE), 0, 0.17, 0)
  const inner = mesh(G.cone, flat(GOLD), 0, 0.14, 0.02)
  const glow = mesh(G.circle, flat(SUN_GLOW, 0.16), 0, 0.2, -0.05)
  group.add(outer, inner, glow)
  const phase = rng() * 9
  return {
    obj: group,
    update(time) {
      const k = 1 + Math.sin(time * 13 + phase) * 0.12 + Math.sin(time * 7.3) * 0.08
      outer.scale.set(0.11, 0.3 * k, 0.11)
      inner.scale.set(0.07, (0.2 / k) * 1.1, 0.07)
      glow.scale.setScalar(0.28 + Math.sin(time * 9) * 0.03)
    },
  }
}

const TIPI = new THREE.ConeGeometry(0.35, 0.9, 10)
const TIPI_DOOR = new THREE.CircleGeometry(0.12, 3)

/** Striped canvas tipi with its crossed poles and a dark doorway. */
export function tipi(rng: Rng): THREE.Group {
  const group = rigid(new THREE.Group())
  const canvas = stripedToon(pick(rng, [SAND, MUTED]), pick(rng, [TERRACOTTA, MAGENTA, TANGERINE, LAGOON]), 6, false)
  group.add(mesh(TIPI, canvas, 0, 0.45, 0))
  for (const side of [-1, 1]) {
    const pole = rigid(mesh(G.cyl, toon(WOOD), side * 0.04, 0.95, 0))
    pole.scale.set(0.01, 0.25, 0.01)
    pole.rotation.z = side * 0.3
    group.add(pole)
  }
  const door = rigid(mesh(TIPI_DOOR, flat(DUSK), 0, 0.08, 0.3))
  door.rotation.z = Math.PI / 2
  group.add(door)
  return group
}

// The mock-up's olive bushes, two shades so a row of them does not read as one blob.
const BUSH_GREENS = [OLIVE, OLIVE_DEEP] as const

/** Three leafy balls. */
export function bush(rng: Rng): THREE.Group {
  const group = rigid(new THREE.Group())
  const color = pick(rng, BUSH_GREENS)
  for (let i = 0; i < 3; i++) {
    const ball = rigid(mesh(G.blob, toon(color), (i - 1) * 0.12, 0.08 + (i === 1 ? 0.05 : 0), 0))
    ball.scale.setScalar(range(rng, 0.8, 1.2))
    group.add(ball)
  }
  return group
}

const PLANK_A = SCENE_HAIR[2]
const PILE = SCENE_HAIR[0]

/** Plank jetty along local +z from the bank (six planks, 1.1 long), on three pairs of piles. */
export function jetty(): THREE.Group {
  const group = rigid(new THREE.Group())
  for (let i = 0; i < 6; i++) {
    const plank = rigid(mesh(G.box, toon(i % 2 ? PLANK_A : WOOD), 0, 0.1, i * 0.19))
    plank.scale.set(0.46, 0.035, 0.16)
    group.add(plank)
  }
  for (const z of [0.25, 0.62, 0.95]) {
    for (const side of [-1, 1]) {
      const pile = rigid(mesh(G.cyl, toon(PILE), side * 0.2, -0.05, z))
      pile.scale.set(0.025, 0.32, 0.025)
      group.add(pile)
    }
  }
  return group
}

/** Five-point star in the xy plane, facing the camera (dancefloor topper, dizzy stars). */
export function starGeometry(outer: number, inner: number): THREE.ShapeGeometry {
  const shape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const r = i % 2 ? inner : outer
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  return new THREE.ShapeGeometry(shape)
}

// Larger than life on purpose: at ~30 px characters a true-scale star or drop would be one pixel.
const DIZZY_STAR = starGeometry(0.12, 0.05)

export interface GagMarks {
  obj: THREE.Group
  /** `sweat` and `dizzy` are envelopes in [0, 1]: drops fly while it struggles, stars circle once dazed. */
  update(t: number, sweat: number, dizzy: number): void
}

/**
 * Cartoon marks for a performer's gag, to add to its head (head-local units): two sweat drops
 * flying off while it struggles, then three stars circling over it once it is dazed. The group is
 * named `name` (`gag-<kind>`) so the tests and the screenshot review find it.
 */
export function gagMarks(name: string): GagMarks {
  const group = new THREE.Group()
  group.name = name
  const drops = [-1, 1].map((side) => {
    const drop = mesh(G.ball, flat(WATER_B))
    group.add(drop)
    return { side, drop }
  })
  const stars = [0, 1, 2].map((i) => {
    const star = new THREE.Mesh(DIZZY_STAR, flat(i === 1 ? SUN_GLOW : SUN))
    group.add(star)
    return star
  })
  group.visible = false
  return {
    obj: group,
    update(t, sweat, dizzy) {
      group.visible = sweat > 0 || dizzy > 0
      for (let i = 0; i < drops.length; i++) {
        const { side, drop } = drops[i]
        const p = (t * 2.4 + i * 0.5) % 1
        drop.visible = sweat > 0
        drop.position.set(side * (0.24 + p * 0.16), 0.12 + p * 0.1 - p * p * 0.3, 0.1)
        drop.scale.set(1.3 * sweat * (1 - p * 0.6), 1.7 * sweat * (1 - p * 0.6), 1)
      }
      for (let i = 0; i < stars.length; i++) {
        const star = stars[i]
        const a = t * 5 + (i * Math.PI * 2) / 3
        star.visible = dizzy > 0
        star.position.set(Math.cos(a) * 0.28, 0.34 + Math.sin(a) * 0.05, Math.sin(a) * 0.14)
        star.rotation.z = t * 6 + i
        star.scale.setScalar(dizzy)
      }
    },
  }
}

/**
 * A decorative extra who only shows up for a gag (a guest juggler, slackliner or diver): a chibi in
 * a decorative outfit, never a person colour (FR-019), its root renamed `gag-guest` so it never
 * counts as one of the spec's characters. `rng` is the stage's own gag stream.
 */
export function guestChibi(activity: Activity, accessory: Accessory, rng: Rng): { chibi: Chibi; spec: CharacterSpec } {
  const spec: CharacterSpec = { activity, x: 0.5, depth: 0, outfit: pick(rng, SCENE_OUTFITS), attendee: null, accessory, phase: rng() * Math.PI * 2, speed: 1 }
  const guest = chibi(spec, rng)
  guest.root.name = 'gag-guest'
  return { chibi: guest, spec }
}

/** Arc from `a` at `u0` to `b` at `u1`, `h` above the straight line at its middle (thrown balls, leaps). */
export function arc(out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, h: number, u0: number, u1: number, u: number): THREE.Vector3 {
  const s = Math.min(1, Math.max(0, (u - u0) / (u1 - u0)))
  out.lerpVectors(a, b, s)
  out.y += 4 * h * s * (1 - s)
  return out
}
