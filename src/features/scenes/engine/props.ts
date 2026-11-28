// Background props (003 R19 port of the mock-up's `petalGeo`, `lycraFlower`, `lycraSail`, `speaker`,
// `flagBanner`, plus the string-art `mandala`). Geometries are unit-sized and shared, materials
// cached per colour, so a stage owns no GPU resource for its props (only scaled meshes).
import * as THREE from 'three'
import { INK, SAND, SCENE_HAIR, SCENE_PANTS, SUN } from '@/domain/golden-hour'
import type { CharacterSpec } from '@/domain/scene-spec'
import type { Rng } from '@/domain/seed'
import { G, mesh, toon } from './characters'

/** A built prop or activity: the object to place, and its motion (also posed at the still time). */
export interface Piece {
  obj: THREE.Object3D
  update(time: number): void
}

/** What one scene kind adds to the generic builder: prop layout, crowd placement and motion. */
export interface KindStage {
  /** Sun x in [0, 1] once laid out (the dancefloor moves it behind the booth). */
  sunX: number
  /** Re-fills the prop groups for a stage `width` world units wide; `usable` excludes side margins. */
  layout(width: number, usable: number): void
  /** World x of a character, after `layout`. */
  characterX(character: CharacterSpec, usable: number): number
  update(time: number): void
  /** Frees what the stage owns (shared geometries and materials stay). */
  dispose(): void
}

export const WOOD = SCENE_HAIR[1]
const PLUM = SCENE_PANTS[4]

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
  const material = new THREE.MeshToonMaterial({ color, gradientMap, side: THREE.DoubleSide, transparent: opacity < 1, opacity })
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
  const hub = mesh(G.circle, toon(SAND), 0, 0, 0.05)
  hub.scale.setScalar(length * 0.09)
  const hub2 = mesh(G.circle, toon(colors[1]), 0, 0, 0.06)
  hub2.scale.setScalar(length * 0.05)
  group.add(hub, hub2)
  return {
    obj: group,
    update(time) {
      petals.forEach((petal, i) => {
        petal.scale.y = 1 + Math.sin(time * 1.1 + i * 1.3) * 0.035
        petal.rotation.y = Math.sin(time * 0.8 + i) * 0.08
      })
    },
  }
}

/** Four-corner sail `w` × `h` centred on x at height `y`, on a pole at local `poleX` down to the ground. */
export function lycraSail(w: number, h: number, y: number, poleX: number, color: string): Piece {
  const group = new THREE.Group()
  const sail = new THREE.Mesh(SAIL, lycra(color, 0.96))
  sail.scale.set(w, h, 1)
  sail.position.y = y
  const pole = mesh(G.cyl, toon(WOOD), poleX, y / 2, 0.05)
  pole.scale.set(0.018, y, 0.018)
  group.add(sail, pole)
  return {
    obj: group,
    update(time) {
      sail.rotation.x = Math.sin(time * 0.9 + w) * 0.12
    },
  }
}

export function speaker(): THREE.Group {
  const group = new THREE.Group()
  const box = mesh(G.box, toon(INK), 0, 0.3, 0)
  box.scale.set(0.32, 0.6, 0.26)
  group.add(box)
  for (const y of [0.18, 0.44]) {
    const cone = mesh(G.circle, toon(PLUM), 0, y, 0.135)
    cone.scale.setScalar(y < 0.3 ? 0.11 : 0.07)
    group.add(cone)
  }
  return group
}

/** Tall psy flag on a pole; `rng` sets its sway phase. */
export function flagBanner(rng: Rng, color: string, color2: string): Piece {
  const group = new THREE.Group()
  const pole = mesh(G.cyl, toon(WOOD), 0, 0.75, 0)
  pole.scale.set(0.016, 1.5, 0.016)
  const flag = new THREE.Mesh(FLAG, lycra(color))
  flag.position.set(0.01, 0.45, 0)
  const inner = new THREE.Mesh(FLAG, lycra(color2))
  inner.position.set(0.01, 0.45, 0.01)
  inner.scale.set(0.5, 0.8, 1)
  group.add(pole, flag, inner)
  const phase = rng() * 6
  return {
    obj: group,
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
    const pole = mesh(G.cyl, toon(WOOD), side * (radius + 0.06), height / 2, -0.02)
    pole.scale.set(0.016, height, 0.016)
    group.add(pole)
  }
  return {
    obj: group,
    update(time) {
      web.rotation.z = time * 0.05
    },
  }
}
