// Le spin jam, the still decor and the moving parts (spike scenarios/spin-jam/decor.ts): a circus
// meadow at the foot of a cliff with a still pool, a windmill whose sails do not turn, a small big
// top, a caravan, a shade canopy with crates, a slackline, the open prop box, lantern posts, bright
// flower beds and a green parrot on a bunting pole; moving: the waterfall, the swaying bunting and a
// dog trotting along the back. One day leaves out caravan, canopy, big top, slackline and lanterns.
import * as THREE from 'three'
import { BERRY, DUSK, FLOWER_COLOURS, LAGOON, MUTED, MUTED_INK, OLIVE, OLIVE_DEEP, PARROT, SAND, SCENE_SKIES, SPIN_BLOCK, SUN, TERRACOTTA, TERRACOTTA_DEEP, WATER_A, WATER_B } from '@/domain/golden-hour'
import { pick, range, type Rng } from '@/domain/seed'
import { swayingBunting } from '@/features/scenes/engine/accent-cloth'
import { animalAccent } from '@/features/scenes/engine/accent-living'
import { waterfall } from '@/features/scenes/engine/accent-water'
import { animal } from '@/features/scenes/engine/animals'
import { flowerPatch } from '@/features/scenes/engine/flowers'
import { WOOD } from '@/features/scenes/engine/props'
import type { Accent, BackdropContext, DecorContext } from '@/features/scenes/engine/scenario'
import { bigTop, fence, grass, hill, lanternPost, patch, pine, place, pole, rock, scatter, shrub, tree } from '@/features/scenes/engine/scenery'
import { addOutside, sunGap } from '@/features/scenes/engine/treeline'
import { landmarks, type Landmarks } from './layout'

const [PINK, YELLOW, BLUE, VIOLET, , WHITE_BLOOM] = FLOWER_COLOURS
/** Bright on the plum ground: pink and blue twice, a little yellow, no orange (it vanished). */
const BLOOMS = [PINK, BLUE, VIOLET, WHITE_BLOOM, YELLOW, PINK, BLUE]
/** Flower beds drawn half again as big: the kit's 4-5 px heads were lost at real size. */
const FLOWER_SCALE = 1.5

/** Cliff: a few tall flat-topped rock blocks in two quiet tones, grass on top. */
function cliff(ctx: DecorContext, rng: Rng, width: number, height: number): THREE.Group {
  const g = new THREE.Group()
  const cols = Math.max(3, Math.round(width / 0.32))
  for (let i = 0; i < cols; i++) {
    const u = i / (cols - 1) - 0.5
    const h = height * (1 - Math.abs(u) * 0.7) * range(rng, 0.85, 1.05)
    const block = ctx.mesh(ctx.G.box, ctx.toon(i % 2 ? MUTED_INK : SPIN_BLOCK), u * width, h / 2, range(rng, -0.05, 0.05))
    block.scale.set((width / cols) * 1.25, h, 0.5)
    block.rotation.z = range(rng, -0.05, 0.05)
    const top = ctx.mesh(ctx.G.box, ctx.toon(OLIVE_DEEP), u * width, h + 0.03, 0)
    top.scale.set((width / cols) * 1.3, 0.07, 0.52)
    g.add(block, top)
  }
  return g
}

/** Painted caravan: box body, round roof, two wheels, a door with a step, a lit window, a tow bar. */
function caravan(ctx: DecorContext): THREE.Group {
  const g = new THREE.Group()
  const body = ctx.mesh(ctx.G.box, ctx.toon(BERRY), 0, 0.42, 0)
  body.scale.set(1.05, 0.5, 0.5)
  const band = ctx.mesh(ctx.G.box, ctx.toon(SUN), 0, 0.5, 0.005)
  band.scale.set(1.07, 0.06, 0.51)
  const roof = ctx.mesh(ctx.G.cyl, ctx.toon(MUTED), 0, 0.67, 0)
  roof.scale.set(0.27, 1.1, 0.27)
  roof.rotation.z = Math.PI / 2
  const door = ctx.mesh(ctx.G.box, ctx.flat(DUSK), 0.3, 0.38, 0.252)
  door.scale.set(0.18, 0.34, 0.01)
  const window = ctx.mesh(ctx.G.circle, ctx.flat(SUN), -0.22, 0.46, 0.255)
  window.scale.setScalar(0.08)
  g.add(body, band, roof, door, window)
  for (const x of [-0.32, 0.3]) {
    const wheel = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), x, 0.16, 0.27)
    wheel.scale.set(0.16, 0.04, 0.16)
    wheel.rotation.x = Math.PI / 2
    const hub = ctx.mesh(ctx.G.cyl, ctx.toon(TERRACOTTA_DEEP), x, 0.16, 0.3)
    hub.scale.set(0.05, 0.03, 0.05)
    hub.rotation.x = Math.PI / 2
    g.add(wheel, hub)
  }
  const step = ctx.mesh(ctx.G.box, ctx.toon(WOOD), 0.3, 0.08, 0.32)
  step.scale.set(0.2, 0.05, 0.12)
  const shaft = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), -0.75, 0.2, 0.1)
  shaft.scale.set(0.02, 0.5, 0.02)
  shaft.rotation.z = 1.2
  g.add(step, shaft)
  return g
}

/** Shade canopy: four poles and a striped sloping roof. */
function canopy(ctx: DecorContext): THREE.Group {
  const g = new THREE.Group()
  for (const x of [-0.6, 0.6]) for (const z of [-0.3, 0.3]) g.add(place(pole(z > 0 ? 1.0 : 1.15, 0.022), x, z))
  for (let i = 0; i < 4; i++) {
    const strip = ctx.mesh(ctx.G.box, ctx.toon(i % 2 ? SAND : TERRACOTTA), -0.45 + i * 0.3, 1.08, 0)
    strip.scale.set(0.3, 0.03, 0.72)
    strip.rotation.x = 0.22
    g.add(strip)
  }
  return g
}

/** Prop crate with a lid stripe, sometimes a big circus ball or a leaning hoop on it. */
function crate(ctx: DecorContext, rng: Rng): THREE.Group {
  const g = new THREE.Group()
  const s = range(rng, 0.26, 0.36)
  const box = ctx.mesh(ctx.G.box, ctx.toon(pick(rng, [WOOD, TERRACOTTA_DEEP, MUTED_INK])), 0, s / 2, 0)
  box.scale.setScalar(s)
  const lid = ctx.mesh(ctx.G.box, ctx.toon(SAND), 0, s * 0.9, 0)
  lid.scale.set(s * 1.04, s * 0.12, s * 1.04)
  g.add(box, lid)
  const extra = rng()
  if (extra < 0.35) {
    const ball = ctx.mesh(ctx.G.ball, ctx.toon(pick(rng, [SUN, TERRACOTTA, LAGOON])), 0, s + 0.12, 0)
    ball.scale.setScalar(0.12 / 0.055)
    g.add(ball)
  } else if (extra < 0.65) {
    const ring = ctx.mesh(ctx.G.torus, ctx.toon(pick(rng, [LAGOON, SUN, BERRY])), s * 0.55, 0.26, 0.05)
    ring.scale.set(0.24, 0.24, 0.12)
    ring.rotation.z = 0.25
    g.add(ring)
  }
  return g
}

/** The windmill: tower, red cap, small door and four still sails (the dog took their moving slot). */
function windmill(ctx: DecorContext, L: Landmarks): THREE.Group {
  const { hub, r } = L.mill
  const g = new THREE.Group()
  const tower = ctx.mesh(ctx.G.cone, ctx.toon(MUTED), 0, hub * 0.5, -0.08)
  tower.scale.set(0.2, hub * 1.15, 0.2)
  const cap = ctx.mesh(ctx.G.cone, ctx.toon(TERRACOTTA), 0, hub + 0.05, -0.08)
  cap.scale.set(0.14, 0.22, 0.14)
  const door = ctx.mesh(ctx.G.box, ctx.flat(DUSK), 0, 0.12, 0.09)
  door.scale.set(0.09, 0.2, 0.01)
  g.add(tower, cap, door)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.35
    const blade = ctx.mesh(ctx.G.box, ctx.toon(SAND), Math.sin(a) * (r / 2 + 0.03), hub + Math.cos(a) * (r / 2 + 0.03), 0.14)
    blade.scale.set(0.11, r, 0.02)
    blade.rotation.z = -a
    g.add(blade)
  }
  const hubBall = ctx.mesh(ctx.G.ball, ctx.toon(SAND), 0, hub, 0.15)
  hubBall.scale.setScalar(0.05 / 0.055)
  g.add(hubBall)
  return place(g, L.mill.x, L.mill.z)
}

/** Open prop box: three balls peek out, a hoop leans on its side. */
function propBox(ctx: DecorContext): THREE.Group {
  const g = new THREE.Group()
  const box = ctx.mesh(ctx.G.box, ctx.toon(TERRACOTTA_DEEP), 0, 0.17, 0)
  box.scale.set(0.5, 0.34, 0.32)
  const band = ctx.mesh(ctx.G.box, ctx.toon(SUN), 0, 0.27, 0.005)
  band.scale.set(0.52, 0.05, 0.33)
  g.add(box, band)
  for (const [x, c] of [
    [-0.14, SUN],
    [0, LAGOON],
    [0.14, BERRY],
  ] as const) {
    const b = ctx.mesh(ctx.G.ball, ctx.toon(c), x, 0.36, 0.02)
    b.scale.setScalar(0.07 / 0.055)
    g.add(b)
  }
  const ring = ctx.mesh(ctx.G.torus, ctx.toon(LAGOON), 0.3, 0.3, 0.12)
  ring.scale.set(0.3, 0.3, 0.15)
  ring.rotation.z = -0.3
  g.add(ring)
  return g
}

/** Slackline: two posts, a straight line and two guy ropes (never bends: a character on it wobbles). */
function slackline(ctx: DecorContext, root: THREE.Object3D, s: NonNullable<Landmarks['slack']>): void {
  for (const x of [s.x0, s.x1]) root.add(place(pole(s.y + 0.14, 0.04, WOOD), x, s.z))
  const line = ctx.mesh(ctx.G.cyl, ctx.toon(DUSK))
  ctx.stretch(line, new THREE.Vector3(s.x0, s.y, s.z), new THREE.Vector3(s.x1, s.y, s.z), 0.018)
  root.add(line)
  for (const [x, d] of [
    [s.x0, -1],
    [s.x1, 1],
  ] as const) {
    const guy = ctx.mesh(ctx.G.cyl, ctx.toon(DUSK))
    ctx.stretch(guy, new THREE.Vector3(x, s.y + 0.1, s.z), new THREE.Vector3(x + d * 0.35, 0, s.z - 0.1), 0.008)
    root.add(guy)
  }
}

/** The cliff, its still pool with rocks round it (the waterfall is an accent). */
function cliffAndPool(ctx: DecorContext, root: THREE.Object3D, rng: Rng, L: Landmarks): void {
  root.add(place(cliff(ctx, rng, L.cliff.width, L.cliff.height), L.cliff.x, L.cliff.z))
  const pool = place(patch(L.pool.rx, L.pool.rz, WATER_A), L.pool.x, L.pool.z)
  pool.position.y = 0.006
  const shine = place(patch(L.pool.rx * 0.5, L.pool.rz * 0.35, WATER_B), L.pool.x + 0.12, L.pool.z + 0.05)
  shine.position.y = 0.01
  root.add(pool, shine)
  for (const [dx, dz, s] of [
    [-0.75, 0.05, 0.22],
    [0.7, 0.02, 0.2],
    [0.45, 0.3, 0.14],
    [-0.4, 0.32, 0.12],
  ] as const)
    root.add(place(rock(rng, s), L.pool.x + dx * (L.narrow ? 0.7 : 1), L.pool.z + dz))
}

/** Caravan, canopy with crates, slackline, back crates, lantern posts and fence (three and seven days). */
function camp(ctx: DecorContext, root: THREE.Object3D, rng: Rng, L: Landmarks): void {
  if (L.caravan) root.add(place(caravan(ctx), L.caravan.x, L.caravan.z, 1, 0.25))
  if (L.canopy) {
    root.add(place(canopy(ctx), L.canopy.x, L.canopy.z))
    scatter(root, rng, 3, L.canopy.x - 0.5, L.canopy.x + 0.5, L.canopy.z - 0.15, L.canopy.z + 0.15, (r) => crate(ctx, r))
  }
  if (L.slack) slackline(ctx, root, L.slack)
  if (L.narrow) return
  for (const x of [-6.3, -3.9, 5.7, 6.4]) if (Math.abs(x) < L.half - 0.3) root.add(place(crate(ctx, rng), x, -1.35 - rng() * 0.25))
  for (const x of [-3.6, 0.2, 5.4]) root.add(place(lanternPost(0.85, SUN), x, -1.45))
  root.add(place(fence(-1.2, 1.2, 0.4, 0.3), 5.9, -1.75))
  if (L.wide) {
    // More camp along the back between the landmarks, none in front of the moon (014 T3).
    const more = new THREE.Group()
    scatter(more, rng, 18, -L.half + 3, L.half - 3, -1.95, -1.45, (r, i) => (i % 4 === 0 ? caravan(ctx) : i % 4 === 1 ? canopy(ctx) : i % 4 === 2 ? crate(ctx, r) : shrub(r)), [0.8, 1])
    addOutside(root, more, sunGap(L.b, SCENE_SKIES['spin-jam']))
    scatter(root, rng, 10, -L.half + 2, L.half - 2, -1.4, -1.2, (r) => crate(ctx, r))
  }
}

function flowerBed(root: THREE.Object3D, rng: Rng, x: number, z: number, count: number, rx = 0.4, rz = 0.25): void {
  root.add(place(flowerPatch(rng, { count, rx: rx / FLOWER_SCALE, rz: rz / FLOWER_SCALE, colours: BLOOMS, height: [0.16, 0.27] }), x, z, FLOWER_SCALE))
}

/** Low: about 0.2 tall once scaled; at z 1.13 their tops stop under the feet of the front row. */
function lowBed(root: THREE.Object3D, rng: Rng, x: number, count: number, rx = 0.5): void {
  root.add(place(flowerPatch(rng, { count, rx: rx / 1.4, rz: 0.06, colours: BLOOMS, height: [0.09, 0.14] }), x, 1.13, 1.4))
}

/** Bright beds up both sides and at the foot of the back landmarks, LOW ones along the front. */
function flowers(root: THREE.Object3D, rng: Rng, L: Landmarks): void {
  const { half, narrow } = L
  for (const side of [-1, 1]) {
    flowerBed(root, rng, side * (half - (narrow ? 0.35 : 0.6)), -0.3, narrow ? 7 : 12, narrow ? 0.32 : 0.55)
    flowerBed(root, rng, side * (half - 0.4), 0.45, narrow ? 6 : 9, 0.38, 0.2)
    lowBed(root, rng, side * (half - (narrow ? 0.7 : 1.4)), narrow ? 5 : 9, narrow ? 0.35 : 0.7)
  }
  if (narrow) {
    flowerBed(root, rng, L.pool.x + 0.7, L.pool.z + 0.25, 5, 0.3, 0.12)
    return
  }
  // Low beds across the front, the middle left open.
  for (let x = 2.0; x < half - 2.3; x += 2.2) for (const side of [-1, 1]) lowBed(root, rng, side * x + range(rng, -0.2, 0.2), 6, 0.45)
  if (L.caravan) flowerBed(root, rng, L.caravan.x + 0.1, L.caravan.z + 0.38, 8, 0.55, 0.12)
  if (L.canopy) flowerBed(root, rng, L.canopy.x + 0.95, L.canopy.z + 0.45, 6, 0.4, 0.1)
  if (L.slack) for (const x of [L.slack.x0, L.slack.x1]) flowerBed(root, rng, x + 0.05, L.slack.z + 0.2, 5, 0.25, 0.08)
  flowerBed(root, rng, L.pool.x + 0.95, L.pool.z + 0.22, 6, 0.32, 0.12)
  flowerBed(root, rng, 0.55, -1.3, 5, 0.3, 0.1)
  // Seven days: beds along the back between the landmarks, so no stretch looks bare.
  if (L.wide) for (let x = -half + 3; x < half - 3; x += range(rng, 1.6, 2.4)) flowerBed(root, rng, x, range(rng, -1.25, -1.05), 7, 0.5, 0.12)
}

/** Back of the picture: hills and a thick line of pines and round trees along the whole horizon. */
function horizon(root: THREE.Object3D, rng: Rng, L: Landmarks): void {
  const { half } = L
  for (let x = -half - 1; x < half + 1; x += range(rng, 1.5, 2.4)) root.add(place(hill(range(rng, 2.2, 3.4), range(rng, 0.5, 0.85), pick(rng, [OLIVE_DEEP, SPIN_BLOCK])), x, -2.3))
  // No tree in front of the moon (014 T3).
  const trees = new THREE.Group()
  scatter(trees, rng, Math.round(L.b.width / 0.5), -half + 0.1, half - 0.1, -2.3, -2.0, (r) => (r() < 0.5 ? pine(r, range(r, 1.1, 1.7)) : tree(r, range(r, 1.0, 1.5))))
  addOutside(root, trees, sunGap(L.b, SCENE_SKIES['spin-jam']))
}

/** Bushes and pines at the sides, rocks and grass at the front corners, grass along the back. */
function edges(root: THREE.Object3D, rng: Rng, L: Landmarks): void {
  const { half } = L
  for (const side of [-1, 1]) {
    root.add(place(pine(rng, 1.5), side * (half - 0.25), -1.2))
    root.add(place(shrub(rng), side * (half - 0.45), -0.55))
    root.add(place(rock(rng, 0.32), side * (half - 0.3), 0.95))
    scatter(root, rng, L.narrow ? 2 : 4, side > 0 ? half - 1.6 : -half + 0.2, side > 0 ? half - 0.2 : -half + 1.6, 0.85, 1.2, (r, i) => (i % 2 ? grass(r) : rock(r, 0.13)))
  }
  scatter(root, rng, Math.round(L.b.width / 1.2), -half + 0.2, half - 0.2, -1.25, -1.05, (r) => grass(r))
}

export function backdrop(ctx: BackdropContext): void {
  const { root } = ctx
  const rng = ctx.rng('backdrop')
  const L = landmarks(ctx.bounds)
  horizon(root, rng, L)
  cliffAndPool(ctx, root, rng, L)
  root.add(windmill(ctx, L))
  if (L.bigTop) root.add(place(bigTop(rng, L.bigTop.scale), L.bigTop.x, L.bigTop.z))
  // Bunting poles (the bunting itself sways: an accent).
  for (const x of [L.bunting.x0, L.bunting.x1]) root.add(place(pole(L.bunting.y + 0.12, 0.028), x, L.bunting.z))
  camp(ctx, root, rng, L)
  // The box the lone juggler fetches its poi and hoop from.
  root.add(place(propBox(ctx), L.propCrate.x, L.propCrate.z))
  edges(root, rng, L)
  flowers(root, rng, L)
  // A green parrot on top of the left bunting pole, turned towards the jugglers.
  const parrot = place(animal('bird', PARROT), L.bunting.x0, L.bunting.z, 1.5, 0.35)
  parrot.position.y = L.bunting.y + 0.12
  root.add(parrot)
  // Pale sawdust stage in the middle, so the shirts read against it.
  root.add(place(patch(L.narrow ? Math.min(2.1, L.half - 0.2) : 3.6, 0.95, MUTED), 0, 0.25))
}

export function accents(ctx: DecorContext): Accent[] {
  const L = landmarks(ctx.bounds)
  return [
    waterfall({ x: L.fall.x, z: L.fall.z, width: L.fall.width, top: L.fall.top, bottom: 0.02, speed: 1.1, period: 0.5 }),
    swayingBunting({ ...L.bunting, sag: 0.18, step: 0.3, colours: [TERRACOTTA, SAND, BERRY, OLIVE], speed: 2.0 }),
    // A dog trotting along the back, watching the show (slide + bob: 1 draw); it never passes in front.
    animalAccent({ kind: 'dog', x: L.dog.x0, x1: L.dog.x1, z: L.dog.z, scale: 1.6, motion: ['slide', 'bob'], slideS: L.wide ? 14 : 7, period: 0.32, bob: 0.03 }),
  ]
}
