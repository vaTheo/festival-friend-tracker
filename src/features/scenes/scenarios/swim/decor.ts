// La baignade, the still decor and the moving parts (spike scenarios/swim/decor.ts): a lake bend under
// a waterfall. Backdrop = trees, a grey cliff with hanging flowers, tents, parasols, towels, reeds,
// rocks, flower patches on the bank and on two little islands in front, water lilies in bloom, a
// still frog on a lily pad, the jetty with its ladder. Accents (3): the waterfall, slow ripples at
// the front, a paddling duck.
import * as THREE from 'three'
import { BERRY, CORAL, FLOWER_COLOURS, LAGOON, MANGO, MUTED, MUTED_INK, OLIVE, OLIVE_DEEP, SAND, SCENE_HAIR, SCENE_SKIES, STONES, SUN, TERRACOTTA, TERRACOTTA_DEEP, WATER_A, WATER_B, WHITE, WOOD } from '@/domain/golden-hour'
import { pick, range, type Rng } from '@/domain/seed'
import { animalAccent } from '@/features/scenes/engine/accent-living'
import { riverStrip, waterfall } from '@/features/scenes/engine/accent-water'
import { animal } from '@/features/scenes/engine/animals'
import { flower, flowerPatch } from '@/features/scenes/engine/flowers'
import type { Accent, BackdropContext, DecorContext } from '@/features/scenes/engine/scenario'
import { bunting, domeTent, pine, place, pole, QUIET_CLOTH, ridgeTent, rock, shrub, tree } from '@/features/scenes/engine/scenery'
import { addOutside, sunGap, treeline } from '@/features/scenes/engine/treeline'
import { DECK, LADDER, layout, TURN, type Layout } from './layout'

const PLANK = SCENE_HAIR[2]
const POST = SCENE_HAIR[0]
const [PINK, YELLOW, , VIOLET] = FLOWER_COLOURS
/** Water lilies along the front of the lake, in turn. */
const LILIES = [PINK, WHITE, YELLOW, PINK, VIOLET]
/** Flowers hanging on the cliff's ledges. */
const LEDGE_FLOWERS = [PINK, VIOLET, WHITE, YELLOW]
/** Parasols and towels. */
const CLOTH = [TERRACOTTA, SAND, LAGOON, BERRY, MANGO, MUTED]
/** Height of the cliff and of the waterfall falling from it. */
const CLIFF_H = 1.85

/** A plain toon box / cylinder / ball in world units (half sizes for the ball). */
function box(ctx: DecorContext, colour: string, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = ctx.mesh(ctx.G.box, ctx.toon(colour), x, y, z)
  m.scale.set(sx, sy, sz)
  return m
}
function cyl(ctx: DecorContext, colour: string, r: number, h: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = ctx.mesh(ctx.G.cyl, ctx.toon(colour), x, y, z)
  m.scale.set(r, h, r)
  return m
}
function blob(ctx: DecorContext, colour: string, hx: number, hy: number, hz: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = ctx.mesh(ctx.G.ball, ctx.toon(colour), x, y, z)
  m.scale.set(hx / 0.055, hy / 0.055, hz / 0.055)
  return m
}

function parasol(ctx: DecorContext, colour: string, tilt: number): THREE.Group {
  const g = new THREE.Group()
  g.add(cyl(ctx, SAND, 0.02, 1.1, 0, 0.55, 0))
  const top = ctx.mesh(ctx.G.cone, ctx.toon(colour), 0, 1.12, 0)
  top.scale.set(0.5, 0.22, 0.5)
  const tip = ctx.mesh(ctx.G.cone, ctx.toon(WHITE), 0, 1.25, 0)
  tip.scale.set(0.14, 0.08, 0.14)
  g.add(top, tip)
  g.rotation.z = tilt
  return new THREE.Group().add(g)
}

function towel(ctx: DecorContext, a: string, b: string): THREE.Group {
  return new THREE.Group().add(box(ctx, a, 0.56, 0.012, 0.3, 0, 0.008, 0), box(ctx, b, 0.56, 0.016, 0.06, 0, 0.01, 0.06), box(ctx, b, 0.56, 0.016, 0.04, 0, 0.01, -0.08))
}

/** A cool box with a beach ball beside it. */
function coolBox(ctx: DecorContext, rng: Rng): THREE.Group {
  return new THREE.Group().add(
    box(ctx, pick(rng, [CORAL, LAGOON, SUN]), 0.26, 0.17, 0.17, 0, 0.085, 0),
    box(ctx, WHITE, 0.28, 0.04, 0.19, 0, 0.19, 0),
    blob(ctx, pick(rng, [MANGO, CORAL, SUN]), 0.09, 0.09, 0.09, 0.3, 0.09, 0.08),
  )
}

function reeds(ctx: DecorContext, rng: Rng, n: number): THREE.Group {
  const g = new THREE.Group()
  for (let i = 0; i < n; i++) {
    const x = (rng() - 0.5) * 0.35
    const z = (rng() - 0.5) * 0.2
    const h = 0.35 + rng() * 0.3
    const stem = cyl(ctx, i % 2 ? OLIVE_DEEP : OLIVE, 0.014, h, x, h / 2 - 0.05, z)
    stem.rotation.z = (rng() - 0.5) * 0.35
    g.add(stem)
    if (i % 2 === 0) g.add(cyl(ctx, TERRACOTTA_DEEP, 0.028, 0.1, x + stem.rotation.z * -h * 0.5, h - 0.05, z))
  }
  return g
}

function lilyPad(ctx: DecorContext, r: number): THREE.Group {
  const pad = ctx.mesh(ctx.G.circle, ctx.toon(OLIVE), 0, 0.022, 0)
  pad.rotation.x = -Math.PI / 2
  pad.scale.set(r, r, 1)
  return new THREE.Group().add(pad)
}

/** A still frog (kit animal, bright green) sitting on a big lily pad with a pink water lily. */
function frog(ctx: DecorContext, rng: Rng): THREE.Group {
  const g = lilyPad(ctx, 0.26)
  g.add(place(animal('frog'), -0.04, 0.02, 1.9))
  g.add(place(flower(rng, 'tulip', PINK, 0.08, false), 0.17, -0.06, 1.5))
  return g
}

/** A lily pad in bloom: one bright water lily (tulip cup) sitting low on it. */
function bloom(ctx: DecorContext, rng: Rng, r: number, colour: string): THREE.Group {
  const g = lilyPad(ctx, r)
  // Head 1.5x the kit size: a lily must read as a dot of colour at real size.
  g.add(place(flower(rng, 'tulip', colour, 0.08, false), range(rng, -0.04, 0.04), 0, 1.5))
  return g
}

/** The cliff behind the waterfall: grey boulders stacked in a rough wall, moss and hanging flowers on the ledges. */
function cliff(ctx: DecorContext, rng: Rng, width: number, height: number): THREE.Group {
  const g = new THREE.Group()
  const rows = Math.round(height / 0.34)
  for (let r = 0; r < rows; r++) {
    const w = width * (1 - (r / rows) * 0.25)
    const cols = Math.max(2, Math.round(w / 0.42))
    for (let c = 0; c < cols; c++) {
      const x = (c / (cols - 1) - 0.5) * w + range(rng, -0.06, 0.06)
      const y = 0.16 + r * (height / rows)
      g.add(blob(ctx, STONES[(r * 3 + c) % STONES.length], range(rng, 0.24, 0.3), range(rng, 0.19, 0.24), 0.2, x, y, range(rng, -0.05, 0.05)))
      // Moss tufts and flowers hanging over the ledges (front face, z ~ 0.2).
      if ((r + c) % 2 === 0 && r > 0) g.add(blob(ctx, OLIVE, 0.12, 0.05, 0.08, x + 0.05, y + 0.17, 0.16))
      if ((r * 5 + c) % 3 === 1 && r < rows - 1) g.add(place(flower(rng, 'bell', pick(rng, LEDGE_FLOWERS), 0.18, false), x - 0.08, 0.2).translateY(y + 0.08))
    }
  }
  // Moss on top, a few flowers.
  g.add(blob(ctx, OLIVE_DEEP, width * 0.42, 0.08, 0.2, 0, height + 0.05, 0))
  g.add(place(flowerPatch(rng, { count: 5, rx: width * 0.35, rz: 0.08, height: [0.14, 0.22] }), 0, 0.05).translateY(height + 0.08))
  return g
}

/** A little grassy island with a flower patch on it (front corners of the lake). */
function islet(ctx: DecorContext, rng: Rng, rx: number, count: number): THREE.Group {
  const g = new THREE.Group()
  g.add(blob(ctx, OLIVE, rx, 0.07, rx * 0.45, 0, 0.0, 0))
  g.add(blob(ctx, OLIVE_DEEP, rx * 0.6, 0.06, rx * 0.3, rx * 0.25, 0.03, -0.05))
  g.add(place(flowerPatch(rng, { count, rx: rx * 0.8, rz: rx * 0.3, height: [0.16, 0.3] }), 0, 0).translateY(0.05))
  return g
}

/** The jetty along local +z (bank to lake), deck top at DECK, ladder on its front side. */
function jetty(ctx: DecorContext, length: number): THREE.Group {
  const g = new THREE.Group()
  const count = Math.max(2, Math.round(length / 0.15))
  for (let j = 0; j < count; j++) g.add(box(ctx, j % 2 ? PLANK : WOOD, 0.6, 0.05, (length / count) * 0.9, 0, DECK - 0.025, ((j + 0.5) * length) / count))
  for (let z = 0.25; z < length; z += 0.6) for (const s of [-1, 1]) g.add(cyl(ctx, POST, 0.035, 0.6, s * 0.28, DECK - 0.3, z))
  g.add(cyl(ctx, POST, 0.04, 0.5, 0.28, DECK + 0.05, length - 0.06))
  // Ladder on the front side (local -x is towards the camera for this turn).
  const lz = LADDER * length
  for (const dz of [-0.11, 0.11]) g.add(cyl(ctx, WHITE, 0.018, 0.6, -0.36, DECK - 0.05, lz + dz))
  for (const y of [-0.05, 0.1]) g.add(box(ctx, WHITE, 0.025, 0.025, 0.22, -0.36, y, lz))
  return g
}

/** A red lifebuoy on a post. */
function lifebuoy(ctx: DecorContext): THREE.Group {
  const ring = ctx.mesh(ctx.G.torus, ctx.toon(CORAL), 0, 0.55, 0.05)
  ring.scale.setScalar(0.13)
  return new THREE.Group().add(cyl(ctx, WOOD, 0.03, 0.75, 0, 0.375, 0), ring)
}

const nearFall = (L: Layout, x: number, pad: number) => Math.abs(x - L.fall.x) < L.fall.width / 2 + pad

/** Back: treeline, the cliff of the waterfall with pines and rocks, the camp on the far bank, bunting. */
function farBank(ctx: BackdropContext, L: Layout, rng: Rng) {
  const { root } = ctx
  const half = ctx.bounds.width / 2
  const gap = sunGap(ctx.bounds, SCENE_SKIES.swim)
  treeline(root, rng, -half + 0.2, half - 0.2, -1.75, -2.25, 0.45, SCENE_SKIES.swim.hills, gap)
  root.add(place(cliff(ctx, rng, L.fall.width + 1.0, CLIFF_H), L.fall.x, -0.7))
  for (const s of [-1, 1]) {
    root.add(place(rock(rng, 0.32), L.fall.x + s * (L.fall.width / 2 + 0.45), -0.42))
    root.add(place(pine(rng, 1.5), L.fall.x + s * (L.fall.width / 2 + 0.75), -0.95))
    root.add(place(rock(rng, 0.16), L.fall.x + s * (L.fall.width / 2 + 0.1), -0.12))
  }
  // The far-bank camp leaves the sun's clearing open too (014 T3).
  const camp = new THREE.Group()
  let i = 0
  for (let x = -half + 0.45; x < half - 0.3; x += range(rng, 0.75, 1.15), i++) {
    if (nearFall(L, x, 1.1)) continue
    // Behind the play zone only olive trees and bushes: bright tents there would fight the shirts.
    const kind = x > L.root.x - 0.6 && x < L.ring.x + L.ring.rx * 0.75 ? 3 : i % 4
    if (kind === 0) camp.add(place(domeTent(rng, pick(rng, QUIET_CLOTH)), x, -1.42, 0.95))
    else if (kind === 1) camp.add(place(parasol(ctx, CLOTH[i % CLOTH.length], range(rng, -0.12, 0.12)), x, -1.15))
    else if (kind === 2) camp.add(place(ridgeTent(rng, pick(rng, QUIET_CLOTH)), x, -1.5, 1.1))
    else camp.add(place(i % 8 === 3 ? tree(rng, 1.3) : shrub(rng), x, -1.25))
  }
  addOutside(root, camp, gap)
  // Bunting between two poles over the far bank (left part).
  const bx0 = L.root.x - 1.4
  const bx1 = Math.min(L.root.x + 2.6, L.fall.x - L.fall.width - 1)
  if (!L.one && bx1 - bx0 > 1.5) {
    for (const x of [bx0, bx1]) root.add(place(pole(1.3), x, -1.3))
    const flags = bunting(bx0, bx1, 1.2, QUIET_CLOTH)
    flags.position.z = -1.3
    root.add(flags)
  }
}

/** Near bank: towels and cool boxes, reeds and rocks at the corners. */
function nearBank(ctx: BackdropContext, L: Layout, rng: Rng) {
  const { root, bounds: b } = ctx
  const half = b.width / 2
  let t = 0
  for (let x = -half + 0.5; x < half - 0.4; x += range(rng, 0.9, 1.4), t++) {
    if (nearFall(L, x, 0.6) || Math.abs(x - L.root.x) < 0.55) continue
    const z = range(rng, -0.92, -0.7)
    if (t % 3 === 2) root.add(place(coolBox(ctx, rng), x, z, 1, range(rng, -0.3, 0.3)))
    else root.add(place(towel(ctx, CLOTH[(t * 2) % CLOTH.length], t % 2 ? WHITE : SAND), x, z, 1, range(rng, -0.25, 0.25)))
  }
  root.add(place(reeds(ctx, rng, 7), -half + 0.45, -0.1))
  root.add(place(reeds(ctx, rng, 6), half - 0.45, 0.2))
  for (const s of [-1, 1]) {
    root.add(place(reeds(ctx, rng, 6), s * (half - 0.35), 2.0))
    root.add(place(rock(rng, 0.42), s * (b.right - 0.05), 2.75))
    root.add(place(rock(rng, 0.34), s * (half - 0.2), 2.35))
  }
}

/** On the lake: lily pads, water lilies and the frog, out of the swimmers' and the duck's way. */
function lake(ctx: BackdropContext, L: Layout, rng: Rng) {
  const { root } = ctx
  const half = ctx.bounds.width / 2
  if (L.one) {
    root.add(place(frog(ctx, rng), -half + 0.5, 0.8))
    root.add(place(bloom(ctx, rng, 0.14, WHITE), -half + 0.95, 1.9))
    return
  }
  root.add(place(bloom(ctx, rng, 0.17, WHITE), -half + 1.15, 1.0))
  root.add(place(lilyPad(ctx, 0.12), -half + 1.5, 1.3))
  root.add(place(frog(ctx, rng), -half + 0.95, 0.5))
  root.add(place(bloom(ctx, rng, 0.15, YELLOW), half - 1.6, 1.25))
  for (let x = -half + 2.5; x < half - 2; x += range(rng, 3.5, 5)) if (Math.abs(x - L.ring.x) > L.ring.rx + 1) root.add(place(lilyPad(ctx, 0.13), x, range(rng, 0.9, 1.4)))
  // Water lilies in bloom along the front of the lake (in front of the play zone, sitting low).
  let k = 0
  for (let x = -half + 1.7; x < half - 1.4; x += range(rng, 1.3, 2.1), k++) {
    if (Math.abs(x - (L.duck.x0 + L.duck.x1) / 2) < (L.duck.x1 - L.duck.x0) / 2 + 0.4) continue
    root.add(place(bloom(ctx, rng, range(rng, 0.13, 0.18), LILIES[k % LILIES.length]), x, range(rng, 1.85, 2.4)))
  }
}

/** Flowers: two islands in the front corners, patches at both sides of the bank, along it and at the cliff's foot. */
function flowers(ctx: BackdropContext, L: Layout, rng: Rng) {
  const { root } = ctx
  const half = ctx.bounds.width / 2
  for (const s of [-1, 1]) {
    root.add(place(islet(ctx, rng, L.one ? 0.45 : 0.62, L.one ? 7 : 11), s * (half - (L.one ? 0.45 : 0.75)), L.one ? 2.55 : 2.45))
    root.add(place(flowerPatch(rng, { count: L.one ? 7 : 12, rx: L.one ? 0.35 : 0.55, rz: 0.16 }), s * (half - (L.one ? 0.35 : 0.6)), -0.62))
  }
  const queueZone = (x: number) => x > L.root.x - 0.35 && x < L.root.x + 3.6
  for (let x = -half + 1.3; x < half - 1.1; x += range(rng, 0.9, 1.4)) {
    if (nearFall(L, x, 0.3)) continue
    // On the bank edge in front of the towels, except where the queue walks; behind it, at the back.
    if (!queueZone(x)) root.add(place(flowerPatch(rng, { count: 5, rx: 0.3, rz: 0.06, height: [0.14, 0.24] }), x, -0.45))
    root.add(place(flowerPatch(rng, { count: 4, rx: 0.25, rz: 0.06, height: [0.18, 0.3] }), x + 0.45, -1.02))
  }
  for (const s of [-1, 1]) root.add(place(flowerPatch(rng, { count: 6, rx: 0.22, rz: 0.06, height: [0.14, 0.24] }), L.fall.x + s * (L.fall.width / 2 + 0.3), -0.38))
  root.add(place(flowerPatch(rng, { count: 5, rx: 0.22, rz: 0.08, height: [0.15, 0.25] }), L.root.x - 0.55, -0.62))
}

export function backdrop(ctx: BackdropContext): void {
  const L = layout(ctx.bounds)
  const rng = ctx.rng('decor')
  const half = ctx.bounds.width / 2
  farBank(ctx, L, rng)
  nearBank(ctx, L, rng)
  lake(ctx, L, rng)
  flowers(ctx, L, rng)
  // The jetty from the bank, a lifebuoy at its bank end, rocks along the bank edge.
  ctx.root.add(place(jetty(ctx, L.length), L.root.x, L.root.z, 1, TURN))
  ctx.root.add(place(lifebuoy(ctx), L.root.x - 0.2, L.root.z - 0.3))
  for (let x = -half + 0.3; x < half; x += range(rng, 1.6, 2.8)) {
    if (!nearFall(L, x, 0.6) && Math.abs(x - L.root.x) > 0.6) ctx.root.add(place(rock(rng, range(rng, 0.12, 0.2), pick(rng, [MUTED_INK, MUTED])), x, range(rng, -0.42, -0.34)))
  }
}

export function accents(ctx: DecorContext): readonly Accent[] {
  const b = ctx.bounds
  const L = layout(b)
  const fall = waterfall({ x: L.fall.x, z: L.fall.z, width: L.fall.width, top: CLIFF_H, speed: 1.1, period: 0.5, foam: true })
  const ripples = riverStrip({ x0: b.left + 0.1, x1: b.right - 0.1, z0: 1.6, z1: 3.0, speed: 0.25, period: 1.4, y: 0.02, colours: [WATER_A, WATER_B] })
  // A white duck twice the kit size (the old hand-made mallard was too small to read), paddling to and fro.
  const D = L.duck
  const duck = animalAccent({ kind: 'duck', x: D.x0, x1: D.x1, z: D.z, y: 0.02, scale: L.one ? 1.7 : 2.0, motion: ['slide', 'rock'], slideS: 7, rock: 0.1 })
  return [fall, ripples, duck]
}
