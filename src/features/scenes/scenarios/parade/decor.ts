// La parade, the still picture and the moving parts (spike scenarios/parade/decor.ts): the main
// alley of the festival village. Stalls, tents and flag lines at the back, lantern arches and crates
// at the side edges, the alley itself clear. Accents: swaying bunting over the stall roofs, one
// lantern swinging in the left arch, a goose waddling along the back kerb. Everything is placed from
// ONE pure function of bounds (`landmarks`).
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ALLEY, BERRY, CORAL, DUSK, FLOWER_COLOURS, INK, LAGOON, MANGO, MUTED, OLIVE, OLIVE_DEEP, SAND, SCENE_SKIES, SUN, TANGERINE, TERRACOTTA, TERRACOTTA_DEEP, WHITE } from '@/domain/golden-hour'
import { clamp } from '@/domain/motion'
import { range, type Rng } from '@/domain/seed'
import { swayingBunting } from '@/features/scenes/engine/accent-cloth'
import { animal } from '@/features/scenes/engine/animals'
import { flowerPatch } from '@/features/scenes/engine/flowers'
import { WOOD } from '@/features/scenes/engine/props'
import type { Accent, BackdropContext, Bounds, DecorContext } from '@/features/scenes/engine/scenario'
import { bunting, domeTent, grass, hill, lanternPost, lanterns, place, QUIET_CLOTH, ridgeTent, rock, scatter, shrub, tipiTent } from '@/features/scenes/engine/scenery'
import { mergeStatic } from '@/features/scenes/engine/static-merge'
import { addOutside, sunGap } from '@/features/scenes/engine/treeline'

/** x of every market stall along the back of the alley (the dragon snacks at one of them). */
export function stallXs(b: Bounds): number[] {
  const step = 1.15
  const n = Math.max(2, Math.floor((b.width - 0.6) / step))
  return Array.from({ length: n }, (_, i) => -((n - 1) * step) / 2 + i * step)
}

export function landmarks(b: Bounds) {
  const half = b.width / 2
  return {
    half,
    arches: [-1, 1].map((s) => ({ x: s * (half - 0.5), z: -1.3 })),
    archHalf: 0.38,
    archPost: 1.15,
    bunting: { x0: -half + 1.0, x1: half - 1.0, y: 1.22, z: -1.42 },
    goose: { x0: b.left + 0.3, x1: b.right - 0.3, z: -1.2 },
    stallZ: -1.58,
  }
}

type Make = (ctx: DecorContext) => THREE.Group

/** Market stall: counter, posts, striped awning (roof + valance) and goods on the counter. */
function marketStall(ctx: DecorContext, rng: Rng, colour: string, colour2: string): THREE.Group {
  const g = new THREE.Group()
  const counter = ctx.mesh(ctx.G.box, ctx.toon(WOOD), 0, 0.22, 0)
  counter.scale.set(0.8, 0.44, 0.3)
  const front = ctx.mesh(ctx.G.box, ctx.toon(colour2), 0, 0.3, 0.152)
  front.scale.set(0.7, 0.1, 0.01)
  const roof = ctx.mesh(ctx.G.box, ctx.toon(colour), 0, 0.9, 0.02)
  roof.scale.set(0.95, 0.06, 0.45)
  roof.rotation.x = 0.25
  const valance = ctx.mesh(ctx.G.box, ctx.toon(colour2), 0, 0.82, 0.25)
  valance.scale.set(0.95, 0.08, 0.02)
  g.add(counter, front, roof, valance)
  for (const side of [-1, 1]) {
    const post = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), side * 0.38, 0.42, 0.1)
    post.scale.set(0.025, 0.84, 0.025)
    g.add(post)
  }
  const goods = [SUN, CORAL, OLIVE, MANGO, BERRY]
  const k = 3 + Math.floor(rng() * 3)
  for (let i = 0; i < k; i++) {
    const item = ctx.mesh(rng() < 0.5 ? ctx.G.ball : ctx.G.cyl, ctx.toon(goods[Math.floor(rng() * goods.length)]), -0.3 + (0.6 * i) / (k - 1), 0.49, range(rng, -0.05, 0.05))
    if (item.geometry === ctx.G.ball) item.scale.setScalar(range(rng, 0.9, 1.3))
    else item.scale.set(0.045, range(rng, 0.06, 0.12), 0.045)
    g.add(item)
  }
  return g
}

const barrel: Make = (ctx) => {
  const g = new THREE.Group()
  const body = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), 0, 0.16, 0)
  body.scale.set(0.12, 0.32, 0.12)
  const band = ctx.mesh(ctx.G.cyl, ctx.toon(DUSK), 0, 0.22, 0)
  band.scale.set(0.125, 0.03, 0.125)
  g.add(body, band)
  return g
}

const crate: Make = (ctx) => {
  const g = new THREE.Group()
  const box = ctx.mesh(ctx.G.box, ctx.toon(TERRACOTTA_DEEP), 0, 0.12, 0)
  box.scale.set(0.3, 0.24, 0.22)
  const top = ctx.mesh(ctx.G.box, ctx.toon(SUN), 0.02, 0.27, 0)
  top.scale.set(0.22, 0.06, 0.16)
  g.add(box, top)
  return g
}

const pot: Make = (ctx) => {
  const g = new THREE.Group()
  const p = ctx.mesh(ctx.G.cyl, ctx.toon(TERRACOTTA), 0, 0.09, 0)
  p.scale.set(0.09, 0.18, 0.09)
  const leaves = ctx.mesh(ctx.G.ball, ctx.toon(OLIVE), 0, 0.25, 0)
  leaves.scale.set(2.2, 1.8, 2.2)
  g.add(p, leaves)
  return g
}

/** Lantern arch at a side edge: two posts and a round top, paper lanterns hanging across it. */
function arch(ctx: BackdropContext, rng: Rng, x: number, z: number, w: number, h: number): void {
  const mat = ctx.toon(TERRACOTTA)
  for (const s of [-1, 1]) {
    const post = ctx.mesh(ctx.G.cyl, mat, x + s * w, h / 2, z)
    post.scale.set(0.04, h, 0.04)
    ctx.root.add(post)
  }
  const pts = Array.from({ length: 7 }, (_, i) => {
    const a = Math.PI * (i / 6)
    return new THREE.Vector3(x - Math.cos(a) * w, h + Math.sin(a) * w * 0.8, z)
  })
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = ctx.mesh(ctx.G.cyl, ctx.toon(i % 2 ? SUN : TERRACOTTA))
    ctx.stretch(seg, pts[i], pts[i + 1], 0.045)
    ctx.root.add(seg)
  }
  const string = lanterns(rng, x - w + 0.05, x + w - 0.05, h - 0.02, 0.16, 0.08)
  string.position.z = z + 0.02
  ctx.root.add(string)
}

export function backdrop(ctx: BackdropContext): void {
  const { bounds: b, root } = ctx
  const L = landmarks(b)
  const half = L.half
  const rng = ctx.rng('alley')
  // Horizon: low hills only (the band behind the dragon stays calm).
  for (let x = -half - 1; x < half + 1; x += range(rng, 1.6, 2.4)) root.add(place(hill(range(rng, 2.2, 3.2), range(rng, 0.3, 0.5), rng() < 0.5 ? SCENE_SKIES.parade.hill : OLIVE_DEEP), x, -2.3))
  // Tents of the village behind the stalls, dense over the whole width.
  // None in front of the sun (014 T3).
  const tents = new THREE.Group()
  scatter(tents, rng, Math.round(b.width / 0.55), -half + 0.2, half - 0.2, -2.2, -1.85, (r, i) => (i % 4 === 0 ? tipiTent(r) : i % 4 === 1 ? ridgeTent(r) : domeTent(r)), [0.75, 1.0])
  addOutside(root, tents, sunGap(b, SCENE_SKIES.parade, 0.3))
  // Flag lines strung over the tents.
  for (let x = -half + 0.3; x < half - 1.2; x += 2.6) {
    const line = bunting(x, x + 2.2, 0.78, QUIET_CLOTH, 0.2, 0.1)
    line.position.z = -1.95
    root.add(line)
    for (const px of [x, x + 2.2]) {
      const p = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), px, 0.4, -1.95)
      p.scale.set(0.02, 0.8, 0.02)
      root.add(p)
    }
  }
  // The row of stalls along the back of the alley, with barrels and lantern posts in the gaps.
  const awnings = [TERRACOTTA, OLIVE, BERRY, TANGERINE, LAGOON, MUTED]
  const xs = stallXs(b)
  const step = 1.15
  const n = xs.length
  const catAt = Math.floor(n * 0.62)
  for (let i = 0; i < n; i++) {
    const x = xs[i]
    const c = awnings[i % awnings.length]
    root.add(place(marketStall(ctx, rng, c, i % 2 ? SAND : WHITE), x, L.stallZ + range(rng, -0.04, 0.04)))
    if (i === catAt) {
      // A ginger cat sitting on the awning, watching the alley (still).
      const cat = place(animal('cat'), x + 0.18, L.stallZ + 0.05, 1.7, Math.PI - 0.5)
      cat.position.y = 0.93
      root.add(cat)
    }
    if (i < n - 1) root.add(place(i % 3 === 0 ? lanternPost(0.85, SUN) : i % 3 === 1 ? barrel(ctx) : crate(ctx), x + step / 2, L.stallZ + 0.12))
  }
  // Kerb along the back of the alley and the alley paving itself (inside left..right: round corners).
  const kerb = ctx.mesh(ctx.G.box, ctx.toon(TERRACOTTA_DEEP), (b.left + b.right) / 2, 0.025, -1.14)
  kerb.scale.set(b.right - b.left + 0.4, 0.05, 0.06)
  root.add(kerb)
  const paving = ctx.mesh(ctx.G.box, ctx.toon(ALLEY), (b.left + b.right) / 2, 0.002, -0.06)
  paving.scale.set(b.right - b.left, 0.002, 2.1)
  root.add(paving)
  // Lantern arches at both side edges.
  for (const a of L.arches) arch(ctx, rng, a.x, a.z, L.archHalf, L.archPost)
  // Side edges and front corners: crates, barrels, pots, bushes, rocks (outside the feet range).
  for (const s of [-1, 1]) {
    const edge = s * (half - 0.25)
    root.add(place(lanternPost(0.9, SUN), edge, -0.55))
    root.add(place(pot(ctx), edge + s * 0.02, 0.2))
    root.add(place(shrub(rng), s * (half - 0.15), -0.95, 0.8))
    root.add(place(barrel(ctx), s * (half - 0.35), 0.95))
    root.add(place(crate(ctx), s * (half - 0.12), 1.05, 1, s * 0.3))
    root.add(place(rock(rng, 0.2), s * (half - 0.6), 1.15))
    scatter(root, rng, 3, s * (half - 0.5) - 0.2, s * (half - 0.5) + 0.2, 0.85, 1.15, (r) => grass(r))
  }
  flowers(root, ctx.rng('flowers'), b)
  // A faint row of cobbles marks the alley edges (flat, kerb-high at most).
  scatter(root, rng, Math.round(b.width / 0.9), b.left + 0.2, b.right - 0.2, 1.0, 1.12, (r) => {
    const c = ctx.mesh(ctx.G.circle, ctx.toon(r() < 0.5 ? SAND : TERRACOTTA), 0, 0.006, 0)
    c.rotation.x = -Math.PI / 2
    c.scale.set(0.06, 0.035, 1)
    const g = new THREE.Group()
    g.add(c)
    return g
  })
}

/** Bright flower beds: along the back kerb, big clumps at both side edges, low tufts along the front. */
function flowers(root: THREE.Object3D, rng: Rng, b: Bounds): void {
  const half = b.width / 2
  const loud = [FLOWER_COLOURS[0], FLOWER_COLOURS[2], FLOWER_COLOURS[3], FLOWER_COLOURS[5], FLOWER_COLOURS[1]]
  // Back kerb beds (behind every character): one every ~2 units.
  const nb = Math.max(2, Math.round((b.right - b.left) / 2))
  for (let i = 0; i < nb; i++) {
    const x = b.left + 0.3 + ((b.right - b.left - 0.6) * (i + 0.5)) / nb + range(rng, -0.25, 0.25)
    root.add(place(flowerPatch(rng, { count: 6, rx: 0.42, rz: 0.06, height: [0.2, 0.3], leaves: false }), x, -1.27, 1.25))
  }
  // Side edges: tall clumps outside the feet range, from the arches to the front corners.
  for (const s of [-1, 1]) {
    root.add(place(flowerPatch(rng, { count: 9, rx: 0.32, rz: 0.2, height: [0.3, 0.44] }), s * (half - 0.42), -0.25, 1.35))
    root.add(place(flowerPatch(rng, { count: 8, rx: 0.3, rz: 0.16, height: [0.24, 0.36] }), s * (half - 0.3), 0.55, 1.35))
    root.add(place(flowerPatch(rng, { count: 7, rx: 0.32, rz: 0.06, height: [0.16, 0.26] }), s * (half - 0.95), 1.12, 1.3))
  }
  // Front edge: low tufts (they must not reach the feet of the front row), the middle kept sparse.
  const nf = Math.max(1, Math.round((b.right - b.left - 2) / 1.9))
  for (let i = 0; i < nf; i++) {
    const x = b.left + 1 + ((b.right - b.left - 2) * (i + 0.5)) / nf + range(rng, -0.3, 0.3)
    root.add(place(flowerPatch(rng, { count: 8, rx: 0.5, rz: 0.03, height: [0.08, 0.12], colours: loud, kinds: ['daisy', 'pompom', 'tulip'], leaves: false }), x, 1.17, 1.5))
  }
}

/** One lantern swinging about its hook under the left arch: string and paper ball in ONE mesh. */
function swingingLantern(ctx: DecorContext, x: number, y: number, z: number): Accent {
  const string = ctx.G.cyl.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, -0.08, 0), new THREE.Quaternion(), new THREE.Vector3(0.008, 0.16, 0.008)))
  const ball = ctx.G.ball.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, -0.27, 0), new THREE.Quaternion(), new THREE.Vector3(2.0, 2.6, 2.0)))
  const cap = ctx.G.cyl.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, -0.13, 0), new THREE.Quaternion(), new THREE.Vector3(0.05, 0.04, 0.05)))
  for (const g of [string, ball, cap]) g.deleteAttribute('uv')
  const geometry = mergeGeometries([string, ball, cap])
  if (!geometry) throw new Error('lantern parts do not merge')
  for (const g of [string, ball, cap]) g.dispose()
  const mesh = new THREE.Mesh(geometry, ctx.flat(CORAL))
  const pivot = new THREE.Group()
  pivot.name = 'accent-lantern'
  pivot.position.set(x, y, z)
  pivot.add(mesh)
  return {
    object: pivot,
    update(time) {
      pivot.rotation.z = Math.sin(time * 1.9) * 0.32
      pivot.rotation.x = Math.sin(time * 1.3 + 1) * 0.12
    },
    dispose() {
      geometry.dispose()
    },
  }
}

/** A white goose waddling along the back kerb: one merged toon draw + its eye (flat). Turns via the camera. */
function goose(ctx: DecorContext, x0: number, x1: number, z: number): Accent {
  const group = new THREE.Group()
  group.name = 'accent-goose'
  const inner = new THREE.Group()
  group.add(inner)
  const white = ctx.toon(WHITE)
  const orange = ctx.toon(MANGO)
  const body = ctx.mesh(ctx.G.ball, white, 0, 0.17, 0)
  body.scale.set(3.2, 2.1, 2.2)
  const neck = ctx.mesh(ctx.G.cyl, white, 0.13, 0.31, 0)
  neck.scale.set(0.035, 0.22, 0.035)
  neck.rotation.z = -0.25
  const head = ctx.mesh(ctx.G.ball, white, 0.17, 0.43, 0)
  head.scale.setScalar(1.15)
  const beak = ctx.mesh(ctx.G.cone, orange, 0.26, 0.42, 0)
  beak.scale.set(0.028, 0.1, 0.028)
  beak.rotation.z = -Math.PI / 2
  const tail = ctx.mesh(ctx.G.cone, white, -0.19, 0.23, 0)
  tail.scale.set(0.05, 0.12, 0.05)
  tail.rotation.z = 0.9
  const eye = ctx.mesh(ctx.G.ball, ctx.flat(INK), 0.2, 0.45, 0.05)
  eye.scale.setScalar(0.22)
  const eye2 = ctx.mesh(ctx.G.ball, ctx.flat(INK), 0.2, 0.45, -0.05)
  eye2.scale.setScalar(0.22)
  inner.add(body, neck, head, beak, tail, eye, eye2)
  for (const s of [-1, 1]) {
    const leg = ctx.mesh(ctx.G.cyl, orange, 0, 0.04, s * 0.05)
    leg.scale.set(0.014, 0.08, 0.014)
    inner.add(leg)
  }
  const made = mergeStatic(inner)
  const A = (x1 - x0) / 2
  const xc = (x0 + x1) / 2
  const w = 0.42 / Math.max(A, 0.5)
  return {
    object: group,
    update(time) {
      const th = w * time + 2.1
      const c = clamp(3 * Math.cos(th), -1, 1)
      group.position.set(xc + A * Math.sin(th), Math.abs(Math.sin(time * 7)) * 0.02, z)
      group.rotation.y = -Math.PI / 2 + (c * Math.PI) / 2
      inner.rotation.x = Math.sin(time * 7) * 0.12
    },
    dispose() {
      for (const g of made) g.dispose()
    },
  }
}

export function accents(ctx: DecorContext): Accent[] {
  const L = landmarks(ctx.bounds)
  const left = L.arches[0]
  return [
    swayingBunting({ ...L.bunting, sag: 0.1, step: 0.26, colours: [TANGERINE, SUN, LAGOON, WHITE, CORAL] }),
    swingingLantern(ctx, left.x, L.archPost + L.archHalf * 0.8 - 0.02, left.z + 0.05),
    goose(ctx, L.goose.x0, L.goose.x1, L.goose.z),
  ]
}
