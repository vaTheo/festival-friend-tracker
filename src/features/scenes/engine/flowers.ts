// Flowers (006, spike shared/scenery.ts): bright, varied, simple (stem and head of plain toon shapes).
// The one place where the still picture may be loud: in the backdrop they merge with everything else,
// so they cost nothing per frame. Colours from golden-hour.ts, kept away from person colours (R5).
import * as THREE from 'three'
import { FLOWER_COLOURS, FLOWER_STEM, HEART, HEART_DARK } from '@/domain/golden-hour'
import { pick, range, type Rng } from '@/domain/seed'
import { G, mesh, toon } from './characters'
import { place } from './scenery'

/** Head shapes: daisy (flat disc and a heart, faces the camera), tulip (cup), pompom (ball), bell (hanging cone). */
export type FlowerKind = 'daisy' | 'tulip' | 'pompom' | 'bell'
export const FLOWER_KINDS: readonly FlowerKind[] = ['daisy', 'tulip', 'pompom', 'bell']

/** Radius of G.ball: sized parts divide by it. */
const R_BALL = 0.055

/** Adds the head of `kind` at (hx, hy), radius `r`. */
function flowerHead(group: THREE.Group, kind: FlowerKind, colour: string, hx: number, hy: number, r: number): void {
  if (kind === 'daisy') {
    // A flat disc tilted to the camera, and a heart in a contrasting colour.
    const petals = mesh(G.ball, toon(colour), hx, hy, 0.01)
    petals.scale.set(r / R_BALL, r / R_BALL, (r * 0.35) / R_BALL)
    const heart = mesh(G.ball, toon(colour === FLOWER_COLOURS[1] ? HEART_DARK : HEART), hx, hy, 0.01 + r * 0.33)
    heart.scale.setScalar((r * 0.38) / R_BALL)
    group.add(petals, heart)
  } else if (kind === 'tulip') {
    // Cup: a cone point down under a squashed ball.
    const cup = mesh(G.cone, toon(colour), hx, hy - r * 0.2, 0)
    cup.scale.set(r * 0.95, r * 1.6, r * 0.95)
    cup.rotation.z = Math.PI
    const top = mesh(G.ball, toon(colour), hx, hy + r * 0.45, 0)
    top.scale.set((r * 0.95) / R_BALL, (r * 0.55) / R_BALL, (r * 0.95) / R_BALL)
    group.add(cup, top)
  } else if (kind === 'bell') {
    // Hanging bell: the stem bends over, a cone opens downwards.
    const bell = mesh(G.cone, toon(colour), hx + r * 0.5, hy - r * 0.6, 0)
    bell.scale.set(r * 0.9, r * 1.5, r * 0.9)
    group.add(bell)
  } else {
    const ball = mesh(G.ball, toon(colour), hx, hy, 0)
    ball.scale.setScalar(r / R_BALL)
    group.add(ball)
  }
}

/** One flower `height` tall (world units); its head is 0.13-0.17 across: a dot of colour of 4-5 px at row 150. */
export function flower(rng: Rng, kind: FlowerKind = pick(rng, FLOWER_KINDS), colour: string = pick(rng, FLOWER_COLOURS), height = 0.3, leaf = true): THREE.Group {
  const group = new THREE.Group()
  const lean = range(rng, -0.18, 0.18)
  const stem = mesh(G.cyl, toon(FLOWER_STEM), Math.sin(lean) * height * 0.5, height / 2, 0)
  stem.scale.set(0.012, height, 0.012)
  stem.rotation.z = -lean
  group.add(stem)
  const hx = Math.sin(lean) * height
  const hy = Math.cos(lean) * height
  if (leaf) {
    const side = rng() < 0.5 ? -1 : 1
    const l = mesh(G.ball, toon(FLOWER_STEM), hx * 0.4 + side * 0.035, height * 0.35, 0)
    l.scale.set(0.035 / R_BALL, 0.012 / R_BALL, 0.02 / R_BALL)
    l.rotation.z = side * 0.5
    group.add(l)
  }
  flowerHead(group, kind, colour, hx, hy, range(rng, 0.065, 0.085))
  return group
}

export interface FlowerPatchOptions {
  /** Number of flowers (default 9). */
  count?: number
  /** Half-size of the patch on the ground (ellipse, world units; default 0.45 × 0.22). */
  rx?: number
  rz?: number
  /** Colours to mix (default FLOWER_COLOURS); neighbours never share a colour when there are >= 2. */
  colours?: readonly string[]
  /** Kinds to mix (default all four). */
  kinds?: readonly FlowerKind[]
  /** Height range (default 0.2..0.36). */
  height?: readonly [number, number]
  /** A small leaf on each stem (default true; false saves about 20 % triangles). */
  leaves?: boolean
}

/** A patch of bright flowers centred on the origin (place it with `place`), seeded. */
export function flowerPatch(rng: Rng, options: FlowerPatchOptions = {}): THREE.Group {
  const { count = 9, rx = 0.45, rz = 0.22, colours = FLOWER_COLOURS, kinds = FLOWER_KINDS, height = [0.2, 0.36], leaves = true } = options
  const group = new THREE.Group()
  const spots = Array.from({ length: count }, () => {
    const a = rng() * Math.PI * 2
    const d = Math.sqrt(rng())
    return { x: Math.cos(a) * d * rx, z: Math.sin(a) * d * rz }
  }).sort((a, b) => a.z - b.z)
  let colour = Math.floor(rng() * colours.length)
  spots.forEach((s, i) => {
    // Step by 1..len-1 so two flowers in a row never share a colour.
    colour = (colour + 1 + Math.floor(rng() * Math.max(1, colours.length - 1))) % colours.length
    const f = flower(rng, kinds[(i + Math.floor(rng() * kinds.length)) % kinds.length], colours[colour], range(rng, height[0], height[1]), leaves)
    f.position.set(s.x, 0, s.z)
    group.add(f)
  })
  return group
}

/**
 * Flower patches along the front edge and the two sides of the stage (the middle stays clear):
 * `n` patches across x0..x1 at depth z, plus `sides` patches up each side from z to zBack.
 */
export function flowerBorder(parent: THREE.Object3D, rng: Rng, x0: number, x1: number, z: number, n = Math.max(2, Math.round((x1 - x0) / 2.2)), zBack = -0.9, sides = 1): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n + range(rng, -0.3, 0.3)
    parent.add(place(flowerPatch(rng, { count: 7 + Math.floor(rng() * 5) }), x, z + range(rng, -0.08, 0.08)))
  }
  for (let k = 0; k < sides; k++) {
    const zk = sides === 1 ? (z + zBack) / 2 : z + ((zBack - z) * (k + 1)) / (sides + 1)
    parent.add(place(flowerPatch(rng, { count: 6, rx: 0.3 }), x0 + 0.1, zk))
    parent.add(place(flowerPatch(rng, { count: 6, rx: 0.3 }), x1 - 0.1, zk))
  }
}
