// La récré, the still decor and the moving parts (spike scenarios/games.ts): a meadow by a lake.
// Still: hills, trees, quiet tents, picnic blankets, still flags, bunting, the counting tree, the
// mushroom stools of chat perché, flower patches at the back and in beds at the sides, the kite
// post, the lake with its bank fringe, reeds, rocks, water lilies, the jetty and a frog. Moving: the
// lake's ripples, a kite tied to its post, a duck paddling along the lake.
import * as THREE from 'three'
import { BERRY, CORAL, DUSK, FLOWER_COLOURS, FLOWER_STEM, MUTED, OLIVE, OLIVE_DEEP, SAND, SCENE_SKIES, SUN, TERRACOTTA, TERRACOTTA_DEEP, WATER_B } from '@/domain/golden-hour'
import { lerp } from '@/domain/motion'
import type { Rng } from '@/domain/seed'
import { animalAccent } from '@/features/scenes/engine/accent-living'
import { riverStrip } from '@/features/scenes/engine/accent-water'
import { animal } from '@/features/scenes/engine/animals'
import { flower, flowerPatch } from '@/features/scenes/engine/flowers'
import { WOOD } from '@/features/scenes/engine/props'
import type { Accent, BackdropContext, DecorContext } from '@/features/scenes/engine/scenario'
import { bunting, domeTent, grass, mushroom, patch, place, pole, QUIET_CLOTH, ridgeTent, rock, scatter, shrub, tree } from '@/features/scenes/engine/scenery'
import { sunGap, treeline } from '@/features/scenes/engine/treeline'
import { layout, type Layout } from './layout'

const [PINK, , BLUE, VIOLET, ORANGE, FLOWER_WHITE] = FLOWER_COLOURS
/** Meadow flowers: no yellow or white, they vanish on the sand-coloured ground. */
const MEADOW_FLOWERS = [PINK, BLUE, VIOLET, ORANGE] as const
/** Bank fringe: the same plus white (it stands out against the water behind). */
const BANK_FLOWERS = [PINK, BLUE, VIOLET, ORANGE, FLOWER_WHITE] as const
/** Tent canvas quieter than any shirt (orange domes read as people at 44 px). */
const TENTS = [MUTED, OLIVE_DEEP, SAND, TERRACOTTA_DEEP] as const

function reeds(rng: Rng): THREE.Group {
  const g = new THREE.Group()
  for (let i = 0; i < 5; i++) {
    const h = 0.45 + rng() * 0.3
    const x = (i - 2) * 0.06 + (rng() - 0.5) * 0.03
    const stem = pole(h, 0.012, i % 2 ? OLIVE_DEEP : OLIVE)
    stem.position.x = x
    stem.rotation.z = (i - 2) * 0.08
    g.add(stem)
    if (i % 2 === 0) {
      const top = pole(0.1, 0.024, TERRACOTTA_DEEP)
      top.position.set(x - Math.sin((i - 2) * 0.08) * h, h, 0)
      g.add(top)
    }
  }
  return g
}

/** Jetty: planks over the lake and two posts at its end (no piles under the water). */
function pier(): THREE.Group {
  const g = new THREE.Group()
  for (let i = 0; i < 6; i++) {
    const plank = pole(0.05, 0.5, i % 2 ? TERRACOTTA_DEEP : WOOD)
    plank.scale.set(0.7, 1, 0.26)
    plank.position.set(0, 0.07, 0.12 + i * 0.25)
    g.add(plank)
  }
  for (const x of [-0.3, 0.3]) {
    const post = pole(0.32, 0.035)
    post.position.set(x, 0, 1.45)
    g.add(post)
  }
  return g
}

/** Water lilies: 2-3 flat pads with pink or white flowers, lying just above the ripple strip. */
function lilies(rng: Rng): THREE.Group {
  const g = new THREE.Group()
  const n = 2 + Math.floor(rng() * 2)
  for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) / 2) * 0.32 + (rng() - 0.5) * 0.08
    const z = (rng() - 0.5) * 0.25
    const pad = patch(0.17, 0.13, k % 2 ? OLIVE : FLOWER_STEM)
    pad.position.set(x, 0.03, z)
    g.add(pad)
    if (k < 2 || rng() < 0.5) {
      const f = flower(rng, rng() < 0.5 ? 'pompom' : 'daisy', k % 2 ? FLOWER_WHITE : PINK, 0.07, false)
      f.position.set(x, 0.03, z)
      g.add(f)
    }
  }
  return g
}

function blanket(rng: Rng, colour: string): THREE.Group {
  const g = new THREE.Group()
  g.add(patch(0.36, 0.2, colour))
  const basket = pole(0.12, 0.08, TERRACOTTA_DEEP)
  basket.position.set(0.14, 0, -0.03)
  g.add(basket)
  if (rng() < 0.6) {
    const ball = pole(0.1, 0.05, SAND)
    ball.position.set(-0.15, 0, 0.04)
    g.add(ball)
  }
  return g
}

function stillFlag(colour: string, h = 1.0): THREE.Group {
  const g = pole(h, 0.018)
  const cloth = pole(0.17, 0.01, colour)
  cloth.scale.set(14, 1, 0.5)
  cloth.position.set(0.15, h - 0.2, 0)
  g.add(cloth)
  return g
}

/** A wide, low mushroom stool (wider than a character) so that standing on it reads. */
function stool(ctx: DecorContext, perch: number): THREE.Group {
  const g = new THREE.Group()
  const stem = ctx.mesh(ctx.G.cyl, ctx.toon(SAND), 0, (perch - 0.08) / 2, 0)
  stem.scale.set(0.09, perch - 0.08, 0.09)
  const cap = ctx.mesh(ctx.G.dome, ctx.toon(TERRACOTTA_DEEP), 0, perch - 0.12, 0)
  cap.scale.set(0.3, 0.12, 0.24)
  const rim = ctx.mesh(ctx.G.cyl, ctx.toon(SAND), 0, perch - 0.125, 0)
  rim.scale.set(0.29, 0.02, 0.23)
  g.add(stem, cap, rim)
  return g
}

/** One piece of side meadow life, by turn: trees, bushes, tents, blankets, mushrooms, grass, reeds. */
function meadowLife(r: Rng, i: number): THREE.Object3D {
  switch (i % 7) {
    case 0:
      return tree(r, 1.0 + r() * 0.3)
    case 1:
      return shrub(r)
    case 2:
      return domeTent(r, TENTS[i % TENTS.length])
    case 3:
      return blanket(r, [BERRY, TERRACOTTA, MUTED][i % 3])
    case 4:
      return mushroom(r, 0.3 + r() * 0.2)
    case 5:
      return grass(r)
    default:
      return reeds(r)
  }
}

export function backdrop(ctx: BackdropContext) {
  const { bounds: b, root } = ctx
  const L = layout(b)
  const rng = ctx.rng('backdrop')
  const fl = ctx.rng('flowers')
  const half = L.half
  const small = !L.roomy
  // Back: hills and a dense treeline; grass patches behind the play zone.
  treeline(root, rng, -half + 0.1, half - 0.1, -1.75, -2.25, small ? 0.55 : 0.42, SCENE_SKIES.games.hills, sunGap(ctx.bounds, SCENE_SKIES.games))
  for (let x = -half; x < half + 1; x += 1.9) root.add(place(patch(1.4, 0.32, rng() < 0.5 ? OLIVE : OLIVE_DEEP), x + rng() * 0.6, -1.5))
  // Tents and picnic blankets between the trees and the play zone.
  const tentN = Math.max(2, Math.round(b.width / 2.0))
  scatter(root, rng, tentN, -half + 0.3, half - 0.3, -1.6, -1.42, (r, i) => (i % 2 === 0 ? domeTent(r, TENTS[i % TENTS.length]) : ridgeTent(r, TENTS[(i + 1) % TENTS.length])), [0.8, 1])
  scatter(root, rng, Math.max(1, Math.round(b.width / 3.5)), -half + 0.4, half - 0.4, -1.34, -1.24, (r, i) => blanket(r, [TERRACOTTA, BERRY, MUTED][i % 3]))
  // Still flags and bunting at the back.
  const flagN = Math.max(1, Math.round(b.width / 4))
  for (let i = 0; i < flagN; i++) root.add(place(stillFlag(QUIET_CLOTH[i % QUIET_CLOTH.length], 0.95 + (i % 2) * 0.15), lerp(-half + 0.8, half - 0.8, (i + 0.5) / flagN), -1.36))
  if (!small) {
    const bx0 = L.x0 + 0.6
    const bx1 = L.x1 - 0.6
    for (const x of [bx0, bx1]) root.add(place(pole(1.15), x, -1.25))
    const flags = bunting(bx0, bx1, 1.1, QUIET_CLOTH, 0.3, 0.18)
    flags.position.z = -1.25
    root.add(flags)
  }
  // The soleil caller's tree (without soleil it still frames the back).
  root.add(place(tree(rng, 1.2, OLIVE), L.callTree.x, L.callTree.z))
  // The chat-perché mushrooms on the back edge of the play zone.
  for (const x of L.shrooms) root.add(place(stool(ctx, L.perch), x, L.shroomZ))
  // Flowers, back row: patches between the mushrooms (behind the players, never over feet).
  const backX = [L.px0 - 0.1, ...L.shrooms.slice(1).map((x, k) => (x + L.shrooms[k]) / 2), L.px1 + 0.1]
  for (const x of backX) root.add(place(flowerPatch(fl, { count: 8, rx: 0.5, rz: 0.1, colours: MEADOW_FLOWERS, height: [0.2, 0.32] }), x, -1.2))
  sides(root, L, rng, fl)
  // Kite post (the kite accent is tied to its top).
  root.add(place(pole(0.8, 0.03), L.kite.post.x, L.kite.post.z))
  lake(ctx, L, rng, fl)
}

/** Outside the play zone: dense meadow life and big flower beds (a small bed in each front corner when there is no room). */
function sides(root: THREE.Object3D, L: Layout, rng: Rng, fl: Rng) {
  const half = L.half
  for (const sideSign of [-1, 1]) {
    const e0 = sideSign < 0 ? -half + 0.15 : L.px1 + 0.45
    const e1 = sideSign < 0 ? L.px0 - 0.45 : half - 0.15
    if (e1 - e0 < 0.4) {
      root.add(place(flowerPatch(fl, { count: 6, rx: 0.28, rz: 0.2, colours: MEADOW_FLOWERS, height: [0.16, 0.26] }), sideSign * (half - 0.3), 0.55))
      continue
    }
    const w = e1 - e0
    root.add(place(patch(w / 2 + 0.3, 0.9, OLIVE), (e0 + e1) / 2, -0.2))
    scatter(root, rng, Math.round(w / 0.9), e0, e1, -1.1, 0.2, meadowLife)
    // Flower beds in front of the edge life.
    const beds = Math.max(1, Math.round(w / 1.3))
    for (let k = 0; k < beds; k++) {
      const x = lerp(e0 + 0.4, e1 - 0.3, beds > 1 ? k / (beds - 1) : 0.5)
      root.add(place(flowerPatch(fl, { count: 10, rx: 0.5, rz: 0.22, colours: MEADOW_FLOWERS, height: [0.2, 0.34] }), x, 0.5 - (k % 2) * 0.25))
    }
  }
}

/** The lake: still shallow water under the ripples, a sand bank line, reeds and rocks at the ends, the jetty, flowers. */
function lake(ctx: BackdropContext, L: Layout, rng: Rng, fl: Rng) {
  const { root, bounds: b } = ctx
  const half = L.half
  const small = !L.roomy
  const water = ctx.mesh(ctx.G.box, ctx.flat(WATER_B))
  water.scale.set(L.lake.x1 - L.lake.x0, 0.01, L.lake.z1 - L.bank + 0.02)
  water.position.set((L.lake.x0 + L.lake.x1) / 2, 0.008, (L.bank + L.lake.z1) / 2)
  root.add(water)
  const sand = ctx.mesh(ctx.G.box, ctx.toon(SAND), 0, 0.006, L.bank - 0.04)
  sand.scale.set(half * 2, 0.012, 0.12)
  root.add(sand)
  for (const sideSign of [-1, 1]) {
    const xe = sideSign * (half - 0.2)
    root.add(place(rock(rng, 0.5), xe, b.near - 0.15))
    root.add(place(rock(rng, 0.38), xe - sideSign * 0.45, b.near + 0.05))
    // At the ends of the play area (inside it, reeds hid feet).
    root.add(place(reeds(rng), sideSign < 0 ? L.px0 - 0.25 : L.px1 + 0.25, L.bank + 0.05))
    if (!small) {
      root.add(place(reeds(rng), xe - sideSign * 0.5, L.bank + 0.35))
      root.add(place(rock(rng, 0.3), sideSign * (half - 1.2), L.bank + 0.9))
    }
  }
  root.add(place(pier(), L.jettyX, L.bank - 0.05))
  root.add(place(stillFlag(CORAL, 0.9), L.jettyX + 0.28, L.bank + 1.32))
  // A frog sits at the end of the jetty, facing the camera.
  const frog = place(animal('frog'), L.jettyX - 0.12, L.bank + 1.2, 2.0)
  frog.position.y = 0.12
  root.add(frog)
  // Front: a low fringe along the bank (too low to reach the feet of the front row) and water lilies.
  for (let x = -half + 0.5; x < half - 0.3; x += small ? 0.9 : 1.15) {
    if (Math.abs(x - L.jettyX) < 0.5) continue
    root.add(place(flowerPatch(fl, { count: 4, rx: 0.32, rz: 0.04, colours: BANK_FLOWERS, kinds: ['daisy', 'pompom'], height: [0.08, 0.12], leaves: false }), x + (fl() - 0.5) * 0.3, L.bank + 0.07))
  }
  const rows = [L.bank + 0.75, b.near - 0.55]
  let q = 0
  for (let x = -half + 0.9; x < half - 0.6; x += small ? 1.5 : 1.9) {
    const z = rows[q++ % 2]
    if (Math.abs(x - L.jettyX) < 0.6) continue
    root.add(place(lilies(fl), x + (fl() - 0.5) * 0.5, z))
  }
}

export function accents(ctx: DecorContext): readonly Accent[] {
  const L = layout(ctx.bounds)
  const d0 = L.lake.x0 + 0.8
  const d1 = L.lake.x1 - 0.8
  return [
    riverStrip({ x0: L.lake.x0, x1: L.lake.x1, z0: L.lake.z0, z1: L.lake.z1, speed: 0.22, period: 1.4 }),
    kiteAccent(L),
    // A duck paddling slowly along the lake, out and back, in front of the jetty.
    animalAccent({ kind: 'duck', x: d0, x1: d1, z: L.bank + 1.75, y: 0.03, scale: 1.7, motion: ['slide', 'rock'], slideS: (d1 - d0) / 0.55, rock: 0.12, period: 1.6 }),
  ]
}

// ---------------------------------------------------------------- the kite: one vertex-coloured mesh

/** Triangles of the kite in draw order: diamond, tail, bows, string. */
const KITE_TRIS: readonly (readonly [string, number])[] = [
  [CORAL, 1],
  [SUN, 2],
  [CORAL, 1],
  [CORAL, 10],
  [SUN, 6],
  [DUSK, 16],
]
/** Corners of the diamond (kite local units): top, right, bottom, left, centre. */
const DIAMOND = [
  [0, 0.22],
  [0.16, 0.04],
  [0, -0.26],
  [-0.16, 0.04],
  [0, 0.02],
] as const

interface KiteFrame {
  pos: Float32Array
  k: number
  /** Kite centre and roll. */
  x: number
  y: number
  z: number
  cr: number
  sr: number
}

function vertex(F: KiteFrame, x: number, y: number, z: number) {
  F.pos[F.k++] = x
  F.pos[F.k++] = y
  F.pos[F.k++] = z
}

function tri(F: KiteFrame, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) {
  vertex(F, ax, ay, az)
  vertex(F, bx, by, bz)
  vertex(F, cx, cy, cz)
}

/** World x and y of a point in kite local units (rolled about the kite centre). */
const kiteX = (F: KiteFrame, p: readonly [number, number]) => F.x + p[0] * F.cr - p[1] * F.sr
const kiteY = (F: KiteFrame, p: readonly [number, number]) => F.y + p[0] * F.sr + p[1] * F.cr

/** A triangle in kite local units. */
function localTri(F: KiteFrame, a: readonly [number, number], b: readonly [number, number], c: readonly [number, number]) {
  tri(F, kiteX(F, a), kiteY(F, a), F.z, kiteX(F, b), kiteY(F, b), F.z, kiteX(F, c), kiteY(F, c), F.z)
}

/** Point of the waving tail at u (0 at the kite, 1 at its end). */
function tailAt(time: number, u: number): [number, number] {
  return [0.1 * Math.sin(time * 5 - u * 6) * u, -0.26 - 0.55 * u]
}

/** KITE: diamond, tail with bows and its string to the post, one vertex-coloured mesh. 1 draw. */
function kiteAccent(L: Layout): Accent {
  const count = KITE_TRIS.reduce((a, [, n]) => a + n, 0)
  const pos = new Float32Array(count * 9)
  const col = new Float32Array(count * 9)
  const c = new THREE.Color()
  let t = 0
  for (const [hex, n] of KITE_TRIS) {
    c.set(hex)
    for (let q = 0; q < n * 3; q++) c.toArray(col, (t * 3 + q) * 3)
    t += n
  }
  const geometry = new THREE.BufferGeometry()
  const attr = new THREE.BufferAttribute(pos, 3)
  attr.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', attr)
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'accent-kite'
  mesh.frustumCulled = false
  const post = { x: L.kite.post.x, y: 0.78, z: L.kite.post.z }
  return {
    object: mesh,
    update(time) {
      const roll = 0.2 * Math.sin(time * 0.9 + 0.4)
      const F: KiteFrame = {
        pos,
        k: 0,
        x: L.kite.x + 0.2 * Math.sin(time * 0.8) + 0.05 * Math.sin(time * 2.3),
        y: L.kite.y + 0.08 * Math.sin(time * 1.1 + 1),
        z: L.kite.z,
        cr: Math.cos(roll),
        sr: Math.sin(roll),
      }
      const [top, right, bottom, left, centre] = DIAMOND
      localTri(F, top, left, centre)
      localTri(F, top, centre, right)
      localTri(F, left, bottom, centre)
      localTri(F, centre, bottom, right)
      // Tail: 5 segments waving, then 3 bows.
      const w = 0.012
      for (let q = 0; q < 5; q++) {
        const [ax, ay] = tailAt(time, q / 5)
        const [bx, by] = tailAt(time, (q + 1) / 5)
        localTri(F, [ax - w, ay], [ax + w, ay], [bx + w, by])
        localTri(F, [ax - w, ay], [bx + w, by], [bx - w, by])
      }
      for (const u of [0.35, 0.7, 1]) {
        const [ax, ay] = tailAt(time, u)
        localTri(F, [ax, ay], [ax - 0.06, ay + 0.035], [ax - 0.06, ay - 0.035])
        localTri(F, [ax, ay], [ax + 0.06, ay - 0.035], [ax + 0.06, ay + 0.035])
      }
      // String: post top to the kite's centre, sagging.
      const mx = kiteX(F, centre)
      const my = kiteY(F, centre)
      const s = 0.014
      for (let q = 0; q < 8; q++) {
        const u0 = q / 8
        const u1 = (q + 1) / 8
        const x0 = lerp(post.x, mx, u0)
        const x1 = lerp(post.x, mx, u1)
        const y0 = lerp(post.y, my, u0) - 0.12 * Math.sin(Math.PI * u0)
        const y1 = lerp(post.y, my, u1) - 0.12 * Math.sin(Math.PI * u1)
        const z0 = lerp(post.z, F.z + 0.01, u0)
        const z1 = lerp(post.z, F.z + 0.01, u1)
        tri(F, x0, y0 - s, z0, x1, y1 - s, z1, x1, y1 + s, z1)
        tri(F, x0, y0 - s, z0, x1, y1 + s, z1, x0, y0 + s, z0)
      }
      attr.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
