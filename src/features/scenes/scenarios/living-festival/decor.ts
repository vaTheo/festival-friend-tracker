// Le festival vivant, the still village and its three moving parts (spike scenarios/living-festival.ts):
// a treeline, a grey-violet cliff with its pool, quiet tents, a speaker stack, a flag line with a bird,
// a chai stall, a campfire with stones and a log, two totems, flowers at the edges and along the
// front; moving: the waterfall on the cliff, the fire smoke and a trotting dog. The middle stays clear.
import * as THREE from 'three'
import { SCENE_SKIES, WATER_A, WATER_B } from '@/domain/golden-hour'
import { lerp, TAU } from '@/domain/motion'
import type { Rng } from '@/domain/seed'
import { smoke } from '@/features/scenes/engine/accent-fire'
import { animalAccent } from '@/features/scenes/engine/accent-living'
import { waterfall } from '@/features/scenes/engine/accent-water'
import { animal } from '@/features/scenes/engine/animals'
import { flowerPatch, type FlowerPatchOptions } from '@/features/scenes/engine/flowers'
import { campfire, WOOD } from '@/features/scenes/engine/props'
import type { Accent, BackdropContext, DecorContext } from '@/features/scenes/engine/scenario'
import {
  bunting,
  domeTent,
  lanternPost,
  logSeat,
  mandalaFrame,
  mushroom,
  patch,
  pine,
  place,
  pole,
  QUIET,
  QUIET_CLOTH,
  ridgeTent,
  rock,
  S,
  scatter,
  shrub,
  speakerStack,
  stall,
  stillPiece,
  tree,
} from '@/features/scenes/engine/scenery'
import { sunGap, treeline } from '@/features/scenes/engine/treeline'
import { landmarks, type Marks } from './layout'

/** Village totem: a pole with stacked discs and a cone on top (nothing that reads as a figure). */
function pylon(ctx: DecorContext, height: number): THREE.Group {
  const g = new THREE.Group()
  const p = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), 0, height / 2, 0)
  p.scale.set(0.035, height, 0.035)
  g.add(p)
  const colours = [QUIET.clay, QUIET.leaf, QUIET.plum, QUIET.clayDeep]
  for (let k = 0; k < 4; k++) {
    const d = ctx.mesh(ctx.G.cyl, ctx.toon(colours[k]), 0, height * (0.3 + k * 0.17), 0)
    d.scale.set(0.16 - k * 0.025, 0.07, 0.16 - k * 0.025)
    g.add(d)
  }
  const top = ctx.mesh(ctx.G.cone, ctx.toon(QUIET.clay), 0, height + 0.08, 0)
  top.scale.set(0.09, 0.2, 0.09)
  g.add(top)
  return g
}

/** A rock cliff: stacked blobs in two quiet rock tones (the kit's rockWall alternates a loud terracotta). */
function cliff(ctx: DecorContext, rng: Rng, width: number, height: number): THREE.Group {
  const g = new THREE.Group()
  const cols = Math.max(2, Math.round(width / 0.35))
  const rows = Math.max(1, Math.round(height / 0.3))
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c / (cols - 1) - 0.5) * width * (1 - (r * 0.1) / rows)
      const blob = ctx.mesh(ctx.G.blob, ctx.toon((r + c) % 3 === 0 ? QUIET.rock : QUIET.night), x, 0.15 + r * (height / rows), (rng() - 0.5) * 0.1)
      blob.scale.set(1.1 + rng() * 0.3, 0.9 + rng() * 0.3, 0.9)
      g.add(blob)
    }
  }
  return g
}

/** A flower patch without leaves at (x, z), drawn `scale` bigger (a kit flower head alone is a 4-5 px dot). */
function flowersAt(root: THREE.Object3D, rng: Rng, x: number, z: number, scale: number, options: FlowerPatchOptions) {
  root.add(place(flowerPatch(rng, options), x, z, scale))
}

const tent = (r: Rng, i: number) => (i % 2 === 0 ? ridgeTent(r) : domeTent(r))
const tuft = (r: Rng, i: number) => (i % 3 === 0 ? mushroom(r, 0.4) : i % 3 === 1 ? shrub(r) : new THREE.Group().add(place(flowerPatch(r, { count: 6, rx: 0.22, rz: 0.1, height: [0.15, 0.26] }), 0, 0, 1.35)))
const frontPiece = (r: Rng, i: number) =>
  i % 3 === 0 ? mushroom(r, 0.45) : i % 3 === 1 ? rock(r, 0.18) : new THREE.Group().add(place(flowerPatch(r, { count: 7, rx: 0.3, rz: 0.12, height: [0.15, 0.25], leaves: false }), 0, 0, 1.4))

/** Cliff with its pool and stones; tents in the band between the trees and the play zone, none in front of the waterfall. */
function cliffAndTents(ctx: BackdropContext, rng: Rng, L: Marks) {
  const { root } = ctx
  root.add(place(cliff(ctx, rng, 1.5, 1.6), L.cliff.x, L.cliff.z))
  for (const dx of [-0.95, 0.95]) root.add(place(cliff(ctx, rng, 0.6, 0.9), L.cliff.x + dx, L.cliff.z + 0.05))
  root.add(place(patch(0.7, 0.3, WATER_A), L.cliff.x, L.cliff.z + 0.4))
  root.add(place(patch(0.45, 0.16, WATER_B), L.cliff.x + 0.05, L.cliff.z + 0.45))
  for (const dx of [-0.7, 0.65, 0.85]) root.add(place(rock(rng, 0.16, QUIET.rock), L.cliff.x + dx, L.cliff.z + 0.45))
  const { gap0, gap1 } = cliffGap(L)
  scatter(root, rng, Math.max(1, Math.round((gap0 + L.half) / 1.1)), -L.half + 0.3, gap0, -1.7, -1.45, tent)
  scatter(root, rng, Math.max(1, Math.round((L.half - gap1) / 1.1)), gap1, L.half - 0.3, -1.7, -1.45, tent)
}

/** The x range kept free round the cliff (waterfall and pool). */
function cliffGap(L: Marks) {
  const d = L.narrow ? 0.7 : 1.05
  return { gap0: L.cliff.x - d, gap1: L.cliff.x + d }
}

/** Speakers with a mandala, the flag line with its bird, the chai stall, the campfire and the totems. */
function village(ctx: BackdropContext, rng: Rng, L: Marks) {
  const { root } = ctx
  root.add(place(speakerStack(2, 2), L.stack.x, L.stack.z))
  root.add(place(mandalaFrame(0.3), L.stack.x + (L.narrow ? 0.65 : 0.75), L.stack.z - 0.15))
  // Flag line over the back of the village (still bunting between two poles).
  const x0 = L.narrow ? L.dog.x0 : L.speakers.x + 0.2
  const x1 = L.narrow ? L.dog.x1 : L.chai.x - 0.3
  for (const x of [x0, x1]) root.add(place(pole(1.45), x, -1.32))
  const flags = bunting(x0, x1, 1.38, QUIET_CLOTH, 0.26, 0.18)
  flags.position.z = -1.32
  root.add(flags)
  // One little blue bird on the right flag-line pole, looking over the village (with the dog: two animals).
  const bird = place(animal('bird'), x1, -1.3, 1.6, Math.PI + 0.25)
  bird.position.y = 1.45
  root.add(bird)
  // Chai stall: counter, kettle, cushions, a lantern post.
  root.add(place(stall(rng, QUIET.clay), L.stall.x, L.stall.z))
  const kettle = ctx.mesh(ctx.G.cyl, ctx.toon(QUIET.rock), L.stall.x - 0.15, 0.5, L.stall.z + 0.02)
  kettle.scale.set(0.08, 0.12, 0.08)
  const lid = ctx.mesh(ctx.G.cone, ctx.toon(QUIET.rock), L.stall.x - 0.15, 0.6, L.stall.z + 0.02)
  lid.scale.set(0.06, 0.06, 0.06)
  root.add(kettle, lid)
  for (const dx of [-0.65, 0.65]) {
    const cushion = ctx.mesh(ctx.G.blob, ctx.toon(dx < 0 ? QUIET.plum : QUIET.clayDeep), L.stall.x + dx, 0.06, L.stall.z + 0.35)
    cushion.scale.set(0.5, 0.18, 0.4)
    root.add(cushion)
  }
  root.add(place(lanternPost(1.0), L.stall.x + (L.narrow ? -0.55 : 0.75), L.stall.z + 0.2))
  // The campfire (posed still; its smoke is the accent), a ring of stones and a log seat.
  const fire = stillPiece(campfire(rng))
  fire.scale.setScalar(S)
  root.add(place(new THREE.Group().add(fire), L.fire.x, L.fire.z))
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU
    root.add(place(rock(rng, 0.07), L.fire.x + Math.sin(a) * 0.3, L.fire.z + Math.cos(a) * 0.16))
  }
  root.add(place(logSeat(0.8), L.fire.x, L.fire.z - 0.75))
  // Totems frame the village (behind the play zone).
  const tx = L.narrow ? [L.stack.x - 0.4] : [L.speakers.x - 1.4, L.chai.x + 1.0]
  for (const x of tx) root.add(place(pylon(ctx, 1.5), x, -1.15))
}

/** Edges: big trees, shrubs, rocks, mushrooms and tall flowers; low flowers along the very front. */
function edgesAndFlowers(ctx: BackdropContext, rng: Rng, L: Marks) {
  const { root } = ctx
  const { half, narrow } = L
  const fr = ctx.rng('flowers')
  for (const side of [-1, 1]) {
    root.add(place(tree(rng, 1.7), side * (half - 0.35), -0.95))
    root.add(place(shrub(rng), side * (half - 0.25), -0.35))
    root.add(place(rock(rng, 0.28), side * (half - 0.2), 0.75))
    scatter(root, rng, narrow ? 1 : 2, side * (half - 0.15), side * (half - (narrow ? 0.5 : 1.0)), 0.55, 0.7, (r) => mushroom(r, 0.38))
    // Tall bright patches up each side, framing the village (outside the play zone).
    flowersAt(root, fr, side * (half - (narrow ? 0.3 : 0.55)), -0.55, 1.45, { count: narrow ? 7 : 12, rx: narrow ? 0.3 : 0.5, rz: 0.3, height: [0.2, 0.32], leaves: false })
    flowersAt(root, fr, side * (half - (narrow ? 0.3 : 0.6)), 0.3, 1.45, { count: narrow ? 6 : 11, rx: narrow ? 0.28 : 0.55, rz: 0.2, height: [0.18, 0.28], leaves: false })
    // Front corners: the biggest patch, tall (nobody stands there).
    flowersAt(root, fr, side * (half - (narrow ? 0.45 : 0.9)), 0.95, 1.5, { count: narrow ? 6 : 12, rx: narrow ? 0.3 : 0.6, rz: 0.1, height: [0.15, 0.24], leaves: false })
  }
  // Along the very front: LOW flower patches (under the feet of the front row), with gaps between.
  const frontX0 = -half + (narrow ? 1.0 : 1.9)
  const frontX1 = half - (narrow ? 1.0 : 1.9)
  const frontN = Math.max(1, Math.round((frontX1 - frontX0) / 1.5))
  for (let k = 0; k <= frontN; k++) flowersAt(root, fr, lerp(frontX0, frontX1, k / frontN) + (fr() - 0.5) * 0.4, 1.06, 1.55, { count: 7, rx: 0.3, rz: 0.04, height: [0.06, 0.1], leaves: false })
  // Between the back props: shrubs, mushrooms and flower beds along the back of the village.
  const { gap0, gap1 } = cliffGap(L)
  scatter(root, rng, Math.max(1, Math.round((gap0 + half) / 1.3)), -half + 0.4, gap0, -1.3, -1.05, tuft)
  scatter(root, rng, Math.max(1, Math.round((half - gap1) / 1.3)), gap1, half - 0.4, -1.3, -1.05, tuft)
  // Flowers round the pool, by the chai stall's cushions and at the foot of the speakers.
  for (const dx of [-0.85, 0.95]) flowersAt(root, fr, L.cliff.x + dx, L.cliff.z + 0.6, 1.35, { count: 6, rx: 0.2, rz: 0.08, height: [0.14, 0.22] })
  flowersAt(root, fr, L.stall.x + (narrow ? -0.15 : 0.95), L.stall.z + 0.55, 1.35, { count: 7, rx: 0.25, rz: 0.1, height: [0.15, 0.25] })
  if (!narrow) flowersAt(root, fr, L.stack.x + 0.1, L.stack.z + 0.45, 1.35, { count: 7, rx: 0.28, rz: 0.08, height: [0.15, 0.25] })
}

/** Beyond the village (wide stages): more camp, big tents, lantern posts and pines; mushrooms, rocks, flowers in front. */
function beyond(ctx: BackdropContext, rng: Rng, L: Marks) {
  const villageEdge = L.h + 2.2
  if (L.half <= villageEdge + 1) return
  for (const side of [-1, 1]) {
    const a = Math.min(side * villageEdge, side * (L.half - 1.2))
    const b = Math.max(side * villageEdge, side * (L.half - 1.2))
    scatter(ctx.root, rng, Math.round((b - a) / 3.2), a, b, -1.75, -1.55, (r) => place(domeTent(r), 0, 0, 1.7))
    scatter(ctx.root, rng, Math.round((b - a) / 1.0), a, b, -1.1, -0.7, tent)
    scatter(ctx.root, rng, Math.round((b - a) / 2.2), a, b, -0.6, -0.4, (r, i) => (i % 2 ? lanternPost(0.9) : pine(r, 1.3)))
    scatter(ctx.root, rng, Math.round((b - a) / 1.2), a, b, 0.5, 1.0, frontPiece)
  }
}

export function backdrop(ctx: BackdropContext) {
  const L = landmarks(ctx.bounds)
  const rng = ctx.rng('backdrop')
  // Back: hills and a dense treeline over the whole width.
  treeline(ctx.root, rng, -L.half + 0.1, L.half - 0.1, -1.85, -2.3, 0.45, SCENE_SKIES['living-festival'].hills, sunGap(ctx.bounds, SCENE_SKIES['living-festival']))
  cliffAndTents(ctx, rng, L)
  village(ctx, rng, L)
  edgesAndFlowers(ctx, rng, L)
  beyond(ctx, rng, L)
}

export function accents(ctx: DecorContext): Accent[] {
  const L = landmarks(ctx.bounds)
  return [
    waterfall({ x: L.cliff.x, z: L.cliff.z + 0.22, width: 0.42, top: 1.45, bottom: 0.05, speed: 1.1, period: 0.5 }),
    smoke({ x: L.fire.x, y: 0.45, z: L.fire.z, puffs: 4, rise: 0.9, size: 0.17, period: 3.6 }),
    // The village dog (the flag barely read): trots along the back and turns round.
    animalAccent({ kind: 'dog', x: L.dog.x0, x1: L.dog.x1, z: L.dog.z, scale: 1.7, motion: ['slide', 'bob'], slideS: 9, period: 0.36, bob: 0.035 }),
  ]
}
