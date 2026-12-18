// Le camp, the still decor and the moving parts (spike scenarios/camp.ts): tents, a van, trees, a
// laundry line, a festoon, a hammock on two posts with the cat under it, a fire ring with cushions
// and drums, a teapot, a lantern on a hook, rocks and reeds on the bank, bright flower patches at the
// sides, along the bank and by the tents. Moving: the river, flame and smoke, a paddling duck.
import * as THREE from 'three'
import { BERRY, DUSK, INK, MUTED, MUTED_INK, OLIVE, OLIVE_DEEP, SCENE_SKIES, SMOKE, SUN_GLOW, TERRACOTTA, TERRACOTTA_DEEP, WATER_A } from '@/domain/golden-hour'
import { lerp, mixSpot, TAU } from '@/domain/motion'
import type { Rng } from '@/domain/seed'
// scenery first: it loads characters.ts before the props' materials, the order of main (material ids set
// the draw order; `npm run poses` checks them).
import { domeTent, grass, lanterns, logSeat, pine, place, pole, QUIET_CLOTH, ridgeTent, rock, S, scatter, shrub, stall, tipiTent, tree } from '@/features/scenes/engine/scenery'
import { flame, smoke } from '@/features/scenes/engine/accent-fire'
import { animalAccent } from '@/features/scenes/engine/accent-living'
import { riverStrip } from '@/features/scenes/engine/accent-water'
import { animal } from '@/features/scenes/engine/animals'
import { flowerPatch } from '@/features/scenes/engine/flowers'
import { HAND } from '@/features/scenes/engine/hand-props'
import { WOOD } from '@/features/scenes/engine/props'
import type { Accent, BackdropContext, DecorContext } from '@/features/scenes/engine/scenario'
import { addOutside, sunGap, treeline } from '@/features/scenes/engine/treeline'
import { landmarks, type Marks } from './layout'

/** Lantern hook: top of the post and reach of its arm (the lantern hangs still at its end). */
const HOOK_TOP = 1.26
const HOOK_REACH = -0.33

function hammockCloth(ctx: DecorContext, root: THREE.Object3D, L: Marks): void {
  const H = L.hammock
  const x0 = H.x - H.len / 2
  const x1 = H.x + H.len / 2
  for (const x of [x0 - 0.08, x1 + 0.08]) root.add(place(pole(0.95, 0.04), x, H.z))
  const segs = 8
  for (let k = 0; k < segs; k++) {
    const a = new THREE.Vector3(lerp(x0, x1, k / segs), sagY(k / segs), H.z)
    const b = new THREE.Vector3(lerp(x0, x1, (k + 1) / segs), sagY((k + 1) / segs), H.z)
    const seg = ctx.mesh(ctx.G.box, ctx.toon(k % 2 ? MUTED : TERRACOTTA))
    seg.position.copy(a).add(b).multiplyScalar(0.5)
    // Thick enough to show as a band (not a thread) from the near-level camera.
    seg.scale.set(a.distanceTo(b) + 0.01, 0.13, 0.34)
    seg.rotation.z = Math.atan2(b.y - a.y, b.x - a.x)
    root.add(seg)
  }
  for (const [p, q] of [
    [x0 - 0.08, x0],
    [x1 + 0.08, x1],
  ]) {
    const rope = ctx.mesh(ctx.G.cyl, ctx.toon(INK))
    ctx.stretch(rope, new THREE.Vector3(p, 0.92, H.z), new THREE.Vector3(q, sagY(0), H.z), 0.012)
    root.add(rope)
  }
}

/** Height of the hammock cloth at u (0..1 along it). */
const sagY = (u: number) => 0.72 - Math.sin(Math.PI * u) * 0.28

function van(ctx: DecorContext): THREE.Group {
  const g = new THREE.Group()
  const lower = ctx.mesh(ctx.G.box, ctx.toon(TERRACOTTA), 0, 0.33, 0)
  lower.scale.set(1.35, 0.32, 0.62)
  const upper = ctx.mesh(ctx.G.box, ctx.toon(MUTED), -0.05, 0.66, 0)
  upper.scale.set(1.25, 0.36, 0.6)
  const roof = ctx.mesh(ctx.G.box, ctx.toon(MUTED), -0.05, 0.86, 0)
  roof.scale.set(1.15, 0.06, 0.55)
  g.add(lower, upper, roof)
  for (let k = 0; k < 3; k++) {
    const win = ctx.mesh(ctx.G.box, ctx.flat(DUSK), -0.45 + k * 0.38, 0.68, 0.305)
    win.scale.set(0.28, 0.2, 0.01)
    g.add(win)
  }
  for (const x of [-0.42, 0.42]) {
    const wheel = ctx.mesh(ctx.G.cyl, ctx.toon(INK), x, 0.15, 0.3)
    wheel.rotation.x = Math.PI / 2
    wheel.scale.set(0.15, 0.08, 0.15)
    g.add(wheel)
  }
  return g
}

function laundryLine(ctx: DecorContext, root: THREE.Object3D, L: Marks): void {
  const { x0, x1, z } = L.laundry
  for (const x of [x0, x1]) root.add(place(pole(1.0, 0.025), x, z))
  const rope = ctx.mesh(ctx.G.cyl, ctx.toon(INK))
  ctx.stretch(rope, new THREE.Vector3(x0, 0.95, z), new THREE.Vector3(x1, 0.95, z), 0.008)
  root.add(rope)
  const n = Math.max(3, Math.round((x1 - x0) / 0.24))
  for (let k = 0; k < n; k++) {
    const cloth = ctx.mesh(ctx.G.box, ctx.toon(QUIET_CLOTH[k % QUIET_CLOTH.length]), lerp(x0, x1, (k + 0.5) / n), 0.82 - (k % 2) * 0.03, z)
    cloth.scale.set(0.15, 0.22 + (k % 3) * 0.04, 0.02)
    root.add(cloth)
  }
}

function teapot(ctx: DecorContext): THREE.Group {
  const g = new THREE.Group()
  const body = ctx.mesh(ctx.G.ball, ctx.toon(TERRACOTTA_DEEP), 0, 0.1, 0)
  body.scale.set(2.0, 1.7, 2.0)
  const lid = ctx.mesh(ctx.G.ball, ctx.toon(TERRACOTTA_DEEP), 0, 0.2, 0)
  lid.scale.setScalar(0.6)
  const spout = ctx.mesh(ctx.G.cone, ctx.toon(TERRACOTTA_DEEP), 0.13, 0.13, 0)
  spout.scale.set(0.03, 0.12, 0.03)
  spout.rotation.z = -1.0
  g.add(body, lid, spout)
  return g
}

/** Shepherd's hook with the camp lantern hanging still from its arm. */
function hookPost(ctx: DecorContext, x: number, z: number): THREE.Group {
  const g = new THREE.Group()
  const post = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), 0, 0.65, 0)
  post.scale.set(0.03, 1.3, 0.03)
  const arm = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), -0.17, 1.28, 0)
  arm.scale.set(0.022, 0.36, 0.022)
  arm.rotation.z = Math.PI / 2
  g.add(post, arm)
  // The duck took the lantern's moving slot: it hangs still now (scale 1.6 of the spike's lantern).
  const lantern = new THREE.Group()
  const cord = ctx.mesh(ctx.G.cyl, ctx.toon(INK), 0, -0.12, 0)
  cord.scale.set(0.008, 0.24, 0.008)
  const cap = ctx.mesh(ctx.G.cyl, ctx.toon(TERRACOTTA_DEEP), 0, -0.25, 0)
  cap.scale.set(0.05, 0.04, 0.05)
  const globe = ctx.mesh(ctx.G.ball, ctx.flat(SUN_GLOW), 0, -0.36, 0)
  globe.scale.set(0.1 / 0.055, 0.12 / 0.055, 0.1 / 0.055)
  const base = ctx.mesh(ctx.G.cyl, ctx.toon(TERRACOTTA_DEEP), 0, -0.47, 0)
  base.scale.set(0.04, 0.03, 0.04)
  lantern.add(cord, cap, globe, base)
  lantern.position.set(HOOK_REACH, HOOK_TOP, 0)
  lantern.scale.setScalar(1.6)
  g.add(lantern)
  return place(g, x, z)
}

function fireRing(ctx: DecorContext, root: THREE.Object3D, L: Marks, rng: Rng): void {
  const f = L.fire
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU
    const r = ctx.mesh(ctx.G.blob, ctx.toon(k % 2 ? MUTED_INK : DUSK), f.x + Math.sin(a) * 0.3, 0.03, f.z + Math.cos(a) * 0.17)
    r.scale.set(0.38 + rng() * 0.1, 0.25, 0.3)
    root.add(r)
  }
  for (let k = 0; k < 3; k++) {
    const log = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), f.x, 0.05, f.z)
    log.scale.set(0.045, 0.42, 0.045)
    log.rotation.set(Math.PI / 2, 0, (k / 3) * Math.PI)
    root.add(log)
  }
  L.seats.forEach((seat, k) => {
    const cushion = ctx.mesh(ctx.G.cyl, ctx.toon(QUIET_CLOTH[(k * 2) % QUIET_CLOTH.length]), seat.x, 0.04, seat.z)
    cushion.scale.set(0.24, 0.08, 0.18)
    root.add(cushion)
    // A small drum between the seat and the fire.
    const d = mixSpot(seat, f, 0.3)
    const drum = ctx.mesh(HAND.drum, ctx.toon(k % 2 ? TERRACOTTA_DEEP : WOOD), d.x, 0, d.z)
    drum.scale.setScalar(S * 0.85)
    root.add(drum)
  })
  root.add(place(teapot(ctx), L.teapot.x, L.teapot.z))
}

/** Reeds: a few tall thin cones. */
function reeds(ctx: DecorContext, rng: Rng): THREE.Group {
  const g = new THREE.Group()
  for (let k = 0; k < 4; k++) {
    const blade = ctx.mesh(ctx.G.cone, ctx.toon(k % 2 ? OLIVE_DEEP : OLIVE), (k - 1.5) * 0.06, 0.2, 0)
    blade.scale.set(0.025, 0.35 + rng() * 0.2, 0.025)
    blade.rotation.z = (k - 1.5) * 0.15
    g.add(blade)
  }
  return g
}

interface Patch {
  count: number
  rx: number
  rz: number
  height: readonly [number, number]
  scale: number
}

/** A bright flower patch at (x, z), drawn `scale` bigger (a kit flower head alone is a 4-5 px dot); no leaves. */
function patchAt(root: THREE.Object3D, rng: Rng, x: number, z: number, p: Patch): void {
  root.add(place(flowerPatch(rng, { count: p.count, rx: p.rx / p.scale, rz: p.rz / p.scale, height: p.height, leaves: false }), x, z, p.scale))
}

/**
 * Bright flower patches: up both sides, low along the bank in front, at the feet of the tents, posts
 * and van. The middle of the play zone stays clear, and the front ones are short (big heads, low)
 * so feet still show.
 */
function flowers(root: THREE.Object3D, rng: Rng, L: Marks): void {
  const { half, narrow } = L
  for (const side of [-1, 1]) {
    // Sides: a tall clump by the shrub, one at the front corner, one further back.
    patchAt(root, rng, side * (half - (narrow ? 0.3 : 0.6)), -0.35, { count: narrow ? 7 : 12, rx: narrow ? 0.3 : 0.55, rz: 0.28, height: [0.16, 0.26], scale: 1.5 })
    patchAt(root, rng, side * (half - (narrow ? 0.25 : 0.45)), 0.6, { count: narrow ? 6 : 10, rx: narrow ? 0.28 : 0.5, rz: 0.15, height: [0.1, 0.16], scale: 1.6 })
    if (!narrow) patchAt(root, rng, side * (half - 1.0), -1.2, { count: 10, rx: 0.6, rz: 0.2, height: [0.16, 0.24], scale: 1.5 })
  }
  // Front: big-headed, short-stemmed patches along the bank.
  const step = narrow ? 1.5 : 1.7
  for (let x = -half + (narrow ? 1.1 : 1.4); x < half - 1.0; x += step) patchAt(root, rng, x + (rng() - 0.5) * 0.3, 1.0, { count: narrow ? 5 : 7, rx: 0.5, rz: 0.08, height: [0.06, 0.1], scale: 1.7 })
  // At the feet of the camp: beside the two play tents (never at their doors), by the hammock posts.
  const foot = { count: 6, rx: 0.28, rz: 0.12, height: [0.14, 0.22] as const, scale: 1.4 }
  for (const tent of [L.wrongTent, L.rightTent]) {
    const w = 0.42 * L.tentScale
    patchAt(root, rng, tent.x - w - 0.2, tent.z + 0.2, foot)
    patchAt(root, rng, tent.x + w + 0.2, tent.z + 0.2, foot)
  }
  const post = { count: 5, rx: 0.22, rz: 0.1, height: [0.14, 0.22] as const, scale: 1.4 }
  patchAt(root, rng, L.hammock.x - L.hammock.len / 2 - 0.35, L.hammock.z + 0.05, post)
  if (narrow) return
  patchAt(root, rng, L.hammock.x + L.hammock.len / 2 + 0.35, L.hammock.z + 0.05, post)
  if (L.van) patchAt(root, rng, L.van.x - 0.2, L.van.z + 0.45, { count: 9, rx: 0.6, rz: 0.1, height: [0.12, 0.2], scale: 1.5 })
  if (L.hide.tree) patchAt(root, rng, L.hide.x + 0.4, L.hide.z + 0.35, { count: 8, rx: 0.35, rz: 0.15, height: [0.14, 0.22], scale: 1.5 })
  patchAt(root, rng, L.laundry.x0 + 0.6, L.laundry.z + 0.3, { count: 6, rx: 0.45, rz: 0.1, height: [0.14, 0.2], scale: 1.4 })
  // Seven days: more patches in the outer camp, off the play zone (only those on the stage).
  if (!L.outer) return
  for (const side of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const x = L.cx + side * (8 + k * 2.6)
      if (Math.abs(x) < half - 0.5) patchAt(root, rng, x, k % 2 ? 0.45 : -0.6, { count: 10, rx: 0.6, rz: 0.2, height: [0.14, 0.22], scale: 1.5 })
    }
}

/** Back tents in turn: tipi, dome, ridge. */
const backTent = (r: Rng, k: number) => (k % 3 === 0 ? tipiTent(r) : k % 3 === 1 ? domeTent(r) : ridgeTent(r))

/** Bank pieces in turn: a small rock, grass, reeds. */
function bankPiece(ctx: DecorContext, r: Rng, k: number): THREE.Object3D {
  return k % 3 === 0 ? rock(r, 0.16) : k % 3 === 1 ? grass(r) : reeds(ctx, r)
}

/** Seven days: more camp outside the core (vans, stalls, tents, then shrubs, rocks and reeds), all behind the play zone. */
function outerCamp(ctx: BackdropContext, rng: Rng, L: Marks): void {
  for (const side of [-1, 1]) {
    const a = side < 0 ? -L.half + 0.6 : L.cx + 7
    const b = side < 0 ? L.cx - 7.2 : L.half - 0.6
    if (b - a < 0.5) continue
    scatter(ctx.root, rng, Math.round((b - a) / 1.3), a, b, -1.45, -0.9, (r, k) => (k % 4 === 0 ? van(ctx) : k % 4 === 1 ? stall(r) : k % 4 === 2 ? domeTent(r) : ridgeTent(r)))
    scatter(ctx.root, rng, Math.round((b - a) / 1.4), a, b, -0.4, 0.5, (r, k) => (k % 3 === 0 ? shrub(r) : k % 3 === 1 ? rock(r, 0.25) : reeds(ctx, r)))
  }
}

export function backdrop(ctx: BackdropContext) {
  const { bounds, root } = ctx
  const L = landmarks(bounds)
  const rng = ctx.rng('backdrop')
  const half = L.half
  // Water from our own bank to the bottom edge (the river strip slides over it), a mud line on the bank.
  const water = ctx.mesh(ctx.G.box, ctx.flat(WATER_A), 0, 0.004, (L.bank + bounds.near + 0.6) / 2)
  water.scale.set(bounds.width + 2, 0.008, bounds.near + 0.6 - L.bank)
  const mud = ctx.mesh(ctx.G.box, ctx.toon(TERRACOTTA_DEEP), 0, 0.006, L.bank - 0.03)
  mud.scale.set(bounds.width + 2, 0.012, 0.14)
  root.add(water, mud)
  // Back: hills and a dense treeline, then a row of tents and a festoon.
  const gap = sunGap(bounds, SCENE_SKIES.camp)
  treeline(root, rng, -half - 0.2, half + 0.2, -1.95, -2.3, 0.42, SCENE_SKIES.camp.hills, gap)
  // No back tent right behind the hammock (a striped tipi there swallowed it) or the fire (it ate the flame).
  const backTents = new THREE.Group()
  scatter(backTents, rng, Math.max(3, Math.round(bounds.width / 1.0)), -half + 0.2, half - 0.2, -1.95, -1.7, backTent, [0.9, 1.15])
  for (const tent of [...backTents.children]) if (Math.abs(tent.position.x - L.hammock.x) <= L.hammock.len / 2 + 0.45 || Math.abs(tent.position.x - L.fire.x) <= 0.6) backTents.remove(tent)
  // Nor in front of the moon (014 T3).
  addOutside(root, backTents, gap)
  const f0 = L.narrow ? L.left + 0.2 : L.cx - 3.6
  const f1 = L.narrow ? L.right - 0.2 : L.cx + 2.6
  for (const x of [f0, f1]) root.add(place(pole(1.45), x, -1.6))
  const fest = lanterns(rng, f0, f1, 1.4, 0.4, 0.16)
  fest.position.z = -1.6
  root.add(fest)
  // Camp: the two play tents (empty), the hammock, the laundry line, the van, the fire ring and its seats.
  root.add(place(domeTent(rng, BERRY), L.wrongTent.x, L.wrongTent.z, L.tentScale))
  root.add(place(domeTent(rng, OLIVE), L.rightTent.x, L.rightTent.z, L.tentScale))
  hammockCloth(ctx, root, L)
  laundryLine(ctx, root, L)
  if (L.van) root.add(place(van(ctx), L.van.x, L.van.z))
  fireRing(ctx, root, L, rng)
  root.add(hookPost(ctx, L.hook.x, L.hook.z))
  if (!L.narrow) {
    // Woodpile by the fire.
    for (let k = 0; k < 3; k++) root.add(place(logSeat(0.55), L.fire.x - 2.3 + (k % 2) * 0.08, -1.0 - k * 0.02, 1, 0.1))
    const top = place(logSeat(0.5), L.fire.x - 2.26, -1.0)
    top.position.y = 0.12
    root.add(top)
  }
  // The hiding place of the lost friend: a big low tree at the edge (tents already do it on narrow stages).
  if (L.hide.tree) root.add(place(tree(rng, 1.55, OLIVE_DEEP), L.hide.x, L.hide.z, 1.25))
  // Edges: pines, shrubs and rocks outside the play zone.
  for (const side of [-1, 1]) {
    const edge = L.narrow ? half + 0.15 : half - 0.3
    root.add(place(pine(rng, 1.6), side * (edge + 0.05), -0.9))
    root.add(place(shrub(rng), side * edge, 0.1, 1.2))
    root.add(place(rock(rng, 0.5), side * (half - 0.15), 0.7))
    root.add(place(rock(rng, 0.55), side * (half - 0.2), 2.6))
    root.add(place(rock(rng, 0.45), side * (half - 0.5), 3.1))
  }
  if (L.outer) outerCamp(ctx, rng, L)
  // Bank: rocks, grass and reeds along the water (dense, low), rocks in the water.
  scatter(root, rng, Math.round(bounds.width / 0.45), -half, half, L.bank - 0.1, L.bank + 0.15, (r, k) => bankPiece(ctx, r, k))
  scatter(root, rng, Math.round(bounds.width / 1.6), -half, half, 2.3, 3.0, (r) => rock(r, 0.22), [0.8, 1.3])
  flowers(root, ctx.rng('flowers'), L)
  // The camp cat, sitting under the hammock, turned a little to the camera.
  root.add(place(animal('cat'), L.cat.x, L.cat.z, 1.35, -0.35))
}

/** Flame and smoke over the fire: one accent of two draws. */
function fireAccent(L: Marks): Accent {
  const f = flame({ x: L.fire.x, z: L.fire.z, y: 0.07, size: 0.42 })
  // Few, small, grey-mauve puffs: a wisp, not a stack of cream balls.
  const s = smoke({ x: L.fire.x, y: 0.55, z: L.fire.z - 0.05, puffs: 3, rise: 1.0, size: 0.11, period: 3.0, colour: SMOKE })
  const group = new THREE.Group()
  group.name = 'accent-fire'
  group.add(f.object, s.object)
  return {
    object: group,
    update(time) {
      f.update(time)
      s.update(time)
    },
    dispose() {
      f.dispose?.()
      s.dispose?.()
    },
  }
}

export function accents(ctx: DecorContext): Accent[] {
  const { bounds } = ctx
  const L = landmarks(bounds)
  return [
    riverStrip({ x0: -L.half - 0.3, x1: L.half + 0.3, z0: L.bank + 0.06, z1: bounds.near + 0.3, speed: 0.55, period: 1.2 }),
    fireAccent(L),
    // A duck paddling up and down the river, rocking a little.
    animalAccent({ kind: 'duck', x: L.duck.x0, x1: L.duck.x1, z: L.duck.z, y: 0.03, scale: 1.7, motion: ['slide', 'rock'], slideS: L.narrow ? 6 : 9, rock: 0.12 }),
  ]
}
