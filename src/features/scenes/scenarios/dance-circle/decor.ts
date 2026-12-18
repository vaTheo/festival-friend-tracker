// Le cercle, the still decor and the moving parts (spike scenarios/dance-circle.ts): a dusk dancefloor
// under a stretch-tent canopy, speakers and an empty DJ booth at the back left, string art, totems
// (an owl on the first), flags, mushrooms, tents on the far hills, a painted mandala on the floor and
// bright flower patches; moving: slow light beams (one mesh), one waving flag, a dog nodding to the
// beat. Nothing stands between the viewer and the dance area.
import * as THREE from 'three'
import { BERRY, BLUSH, DOG_CREAM, DUSK, FLOWER_COLOURS, INK, MUTED, MUTED_INK, OLIVE, OLIVE_DEEP, SAND, SCENE_SKIES, SUN_GLOW, TERRACOTTA, TERRACOTTA_DEEP } from '@/domain/golden-hour'
import { TAU } from '@/domain/motion'
import { pick, range, type Rng } from '@/domain/seed'
import { flag } from '@/features/scenes/engine/accent-cloth'
import { animalAccent } from '@/features/scenes/engine/accent-living'
import { animal } from '@/features/scenes/engine/animals'
import { flowerPatch } from '@/features/scenes/engine/flowers'
import { WOOD } from '@/features/scenes/engine/props'
import type { Accent, BackdropContext, DecorContext } from '@/features/scenes/engine/scenario'
import { domeTent, flagPole, grass, hill, lanterns, mandalaFrame, mushroom, place, pole, ridgeTent, rock, scatter, shrub, speakerStack, stall } from '@/features/scenes/engine/scenery'
import { DOG_BEAT, landmarks, type Marks } from './layout'

/** No orange (FLOWER_COLOURS[4]): it vanished on the orange floor. */
const FLOOR_FLOWERS = FLOWER_COLOURS.filter((_, i) => i !== 4)
/** Flower patches are drawn this much bigger: a kit flower head is a 4-5 px dot, too small to read as flowers. */
const FLOWER_SCALE = 1.5

function stringArt(ctx: DecorContext, parent: THREE.Object3D, x: number, y: number, z: number, r: number, colours: readonly string[]) {
  const ring = ctx.mesh(ctx.G.torus, ctx.flat(colours[0]), x, y, z)
  ring.scale.set(r, r, r * 0.6)
  parent.add(ring)
  // Star of stretched threads inside the ring (UV string art), merged with the rest.
  const k = 5
  for (let i = 0; i < k; i++) {
    const a0 = (TAU * i) / k + Math.PI / 2
    const a1 = (TAU * (i + 2)) / k + Math.PI / 2
    const m = ctx.mesh(ctx.G.cyl, ctx.flat(colours[1 + (i % (colours.length - 1))]))
    ctx.stretch(m, new THREE.Vector3(x + Math.cos(a0) * r * 0.92, y + Math.sin(a0) * r * 0.92, z), new THREE.Vector3(x + Math.cos(a1) * r * 0.92, y + Math.sin(a1) * r * 0.92, z), 0.012)
    parent.add(m)
  }
  for (const side of [-1, 1]) {
    const string = ctx.mesh(ctx.G.cyl, ctx.flat(INK))
    ctx.stretch(string, new THREE.Vector3(x + side * r * 0.7, y + r * 0.7, z), new THREE.Vector3(x + side * r * 1.1, y + r * 1.9, z - 0.05), 0.006)
    parent.add(string)
  }
}

/** The empty DJ booth: a table with a cloth and a round sign, two decks, a laptop, a small roof on two posts. */
function booth(ctx: DecorContext): THREE.Group {
  const g = new THREE.Group()
  const table = ctx.mesh(ctx.G.box, ctx.toon(DUSK), 0, 0.27, 0)
  table.scale.set(0.95, 0.54, 0.42)
  const cloth = ctx.mesh(ctx.G.box, ctx.toon(TERRACOTTA_DEEP), 0, 0.3, 0.215)
  cloth.scale.set(0.97, 0.38, 0.02)
  const sign = ctx.mesh(ctx.G.circle, ctx.flat(MUTED), 0, 0.32, 0.23)
  sign.scale.setScalar(0.11)
  g.add(table, cloth, sign)
  for (const x of [-0.26, 0.26]) {
    const deck = ctx.mesh(ctx.G.cyl, ctx.toon(INK), x, 0.56, 0.02)
    deck.scale.set(0.12, 0.03, 0.12)
    g.add(deck)
  }
  const laptop = ctx.mesh(ctx.G.box, ctx.toon(MUTED_INK), 0, 0.66, -0.06)
  laptop.scale.set(0.2, 0.16, 0.015)
  laptop.rotation.x = -0.25
  g.add(laptop)
  for (const x of [-0.5, 0.5]) {
    const post = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), x, 0.65, -0.15)
    post.scale.set(0.025, 1.3, 0.025)
    g.add(post)
  }
  const roof = ctx.mesh(ctx.G.box, ctx.toon(BERRY), 0, 1.32, -0.05)
  roof.scale.set(1.2, 0.07, 0.55)
  roof.rotation.x = 0.2
  g.add(roof)
  return g
}

/** Psy totem as a pole of stacked diamonds and a cone tip: nothing like a head or a body. */
function pylon(ctx: DecorContext, rng: Rng, height: number): THREE.Group {
  const g = new THREE.Group()
  const p = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), 0, height / 2, 0)
  p.scale.set(0.035, height, 0.035)
  g.add(p)
  const colours = [TERRACOTTA, OLIVE, BERRY, SAND]
  const first = Math.floor(rng() * colours.length)
  for (let k = 0; k < 3; k++) {
    const d = ctx.mesh(ctx.G.box, ctx.toon(colours[(first + k) % colours.length]), 0, height * (0.38 + k * 0.2), 0)
    const w = 0.24 - k * 0.04
    d.scale.set(w, w, 0.06)
    d.rotation.z = Math.PI / 4
    g.add(d)
  }
  const tip = ctx.mesh(ctx.G.cone, ctx.toon(MUTED_INK), 0, height + 0.06, 0)
  tip.scale.set(0.07, 0.16, 0.07)
  g.add(tip)
  return g
}

function canopyPeak(ctx: DecorContext, colour: string, height: number): THREE.Group {
  const g = new THREE.Group()
  const p = ctx.mesh(ctx.G.cyl, ctx.toon(WOOD), 0, height / 2, 0)
  p.scale.set(0.03, height, 0.03)
  const cone = ctx.mesh(ctx.G.cone, ctx.toon(colour), 0, height - 0.24, 0)
  cone.scale.set(1.45, 0.5, 0.5)
  g.add(p, cone)
  return g
}

/** A flat ground ellipse `y` above the ground (floor paint: layered by height, not by depth offset). */
function disc(ctx: DecorContext, parent: THREE.Object3D, x: number, z: number, rx: number, rz: number, y: number, colour: string) {
  const m = ctx.mesh(ctx.G.circle, ctx.toon(colour), x, y, z)
  m.rotation.x = -Math.PI / 2
  m.scale.set(rx, rz, 1)
  parent.add(m)
}

interface Patch {
  count: number
  rx: number
  rz: number
  height: readonly [number, number]
  scale?: number
}

/** A bright flower patch at (x, z), drawn FLOWER_SCALE bigger; no leaves (invisible at 44 px, ~20 % of the triangles). */
function patchAt(root: THREE.Object3D, rng: Rng, x: number, z: number, p: Patch) {
  const s = p.scale ?? FLOWER_SCALE
  const patch = flowerPatch(rng, { count: p.count, rx: p.rx / s, rz: p.rz / s, colours: FLOOR_FLOWERS, height: [p.height[0] / s, p.height[1] / s], leaves: false })
  root.add(place(patch, x, z, s))
}

/**
 * Bright flowers: tall patches up both sides and round the booth, the speakers and the stall, a row
 * along the back of the floor, and LOW ones along the front edge (feet at z 0.7 stay clear).
 */
function flowers(ctx: DecorContext, root: THREE.Object3D, L: Marks) {
  const rng = ctx.rng('flowers')
  const { half, narrow } = L
  // Sides: three deep patches each, from the back of the floor to the front corner.
  for (const side of [-1, 1]) {
    const x = side * (half - (narrow ? 0.3 : 0.45))
    patchAt(root, rng, x, -0.75, { count: narrow ? 6 : 9, rx: narrow ? 0.25 : 0.4, rz: 0.22, height: [0.25, 0.42] })
    patchAt(root, rng, x - side * 0.1, 0.1, { count: narrow ? 5 : 9, rx: narrow ? 0.22 : 0.38, rz: 0.22, height: [0.22, 0.38] })
    patchAt(root, rng, x + side * 0.05, 0.85, { count: narrow ? 6 : 10, rx: narrow ? 0.28 : 0.45, rz: 0.16, height: [0.18, 0.32] })
  }
  // Front edge: low flowers in a row (heads ~5 px over the bottom edge, under the dancers' feet).
  const front = narrow ? 2 : Math.round(L.b.width / 2.4)
  for (let k = 0; k < front; k++) {
    const x = -half + 1.0 + ((2 * half - 2.0) * (k + 0.5)) / front + range(rng, -0.25, 0.25)
    patchAt(root, rng, x, 1.07, { count: narrow ? 4 : 6, rx: narrow ? 0.4 : 0.6, rz: 0.04, height: [0.08, 0.12], scale: 1.3 })
  }
  // Back of the floor, between the mushrooms: the ring's back row dances in front of them.
  const back = Math.max(2, Math.round(L.b.width / 1.8))
  for (let k = 0; k < back; k++) patchAt(root, rng, -half + (2 * half * (k + 0.5)) / back + range(rng, -0.3, 0.3), -1.2, { count: 7, rx: 0.45, rz: 0.08, height: [0.26, 0.4] })
  // Round the speakers, the booth, the dog and the stall.
  patchAt(root, rng, L.speakers.x + 0.45, -1.15, { count: 7, rx: 0.35, rz: 0.12, height: [0.2, 0.34] })
  if (L.booth) patchAt(root, rng, L.booth.x, -1.3, { count: 7, rx: 0.45, rz: 0.1, height: [0.18, 0.3] })
  if (!narrow) {
    patchAt(root, rng, L.dog.x + 0.55, -1.32, { count: 6, rx: 0.3, rz: 0.08, height: [0.18, 0.28] })
    patchAt(root, rng, L.b.right - 1.3, -0.75, { count: 8, rx: 0.5, rz: 0.1, height: [0.16, 0.26] })
  }
}

/** Mushrooms, bushes, grass and rocks at a side edge of the floor (x0..x1). */
function edgeCluster(root: THREE.Object3D, rng: Rng, x0: number, x1: number) {
  if (x1 - x0 < 0.2) return
  scatter(root, rng, Math.max(2, Math.round((x1 - x0) * 2.2)), x0, x1, -0.9, 0.95, edgePiece)
}

function edgePiece(r: Rng, i: number): THREE.Object3D {
  if (i % 4 === 0) return mushroom(r, range(r, 0.55, 0.85))
  if (i % 4 === 1) return shrub(r)
  return i % 4 === 2 ? grass(r) : rock(r, 0.15)
}

/** Far hills with little tents on their front slopes. */
function hills(root: THREE.Object3D, rng: Rng, half: number) {
  for (let x = -half - 1; x < half + 1.5; x += range(rng, 1.7, 2.6)) {
    const w = range(rng, 2.4, 3.6)
    const h = range(rng, 0.5, 0.85)
    root.add(place(hill(w, h, pick(rng, [SCENE_SKIES['dance-circle'].hill, DUSK, MUTED_INK])), x, -2.45))
    const tents = rng() < 0.75 ? 1 + Math.floor(rng() * 2) : 0
    for (let k = 0; k < tents; k++) {
      const dx = range(rng, -0.35, 0.35) * w * 0.5
      const dz = (w / 4) * 0.55
      const tent = place(rng() < 0.5 ? domeTent(rng) : ridgeTent(rng), x + dx, -2.45 + dz, 0.42)
      tent.position.y = h * Math.sqrt(Math.max(0, 1 - (dx / (w / 2)) ** 2 - 0.3)) - 0.06
      root.add(tent)
    }
  }
}

/** Totems (an owl on the first) in turn with still psy flags at the back, skipping the waving flag's spot. */
function totems(ctx: DecorContext, root: THREE.Object3D, rng: Rng, L: Marks) {
  const step = L.narrow ? 3 : 4.4
  for (let x = L.booth ? L.booth.x + 1.9 : -L.half + 1.2, i = 0; x < L.half - 0.6; x += step, i++) {
    if (Math.abs(x - L.flag.x) < 0.6) continue
    if (i % 2 === 1) {
      root.add(place(flagPole(rng, pick(rng, [TERRACOTTA, BERRY, OLIVE]), SAND, 0.72), x, -1.55))
      continue
    }
    const h = range(rng, 1.3, 1.55)
    root.add(place(pylon(ctx, rng, h), x, -1.4))
    if (i === 0) {
      // The owl watches the dance from the first totem (faces the camera).
      const owl = place(animal('owl'), x, -1.36, 2.2)
      owl.position.y = h + 0.02
      root.add(owl)
    }
  }
}

/**
 * The dance floor: a darker rug with a painted mandala in the middle (it marks where the circle
 * dances), little floor lights round its back half. Layers 1 mm apart, under the characters' shadows.
 */
function floor(ctx: DecorContext, root: THREE.Object3D, rng: Rng, L: Marks) {
  disc(ctx, root, L.cx, L.cz, L.span + 0.5, 1.0, 0.002, TERRACOTTA_DEEP)
  const mr = Math.min(L.narrow ? 1.45 : 2.2, L.span - 0.1)
  const mz = L.narrow ? 0.62 : 0.74
  disc(ctx, root, L.cx, L.cz, mr, mz, 0.003, SAND)
  disc(ctx, root, L.cx, L.cz, mr * 0.93, mz * 0.86, 0.0035, TERRACOTTA_DEEP)
  for (let k = 0; k < 12; k++) {
    const a = (TAU * k) / 12
    disc(ctx, root, L.cx + Math.sin(a) * mr * 0.66, L.cz + Math.cos(a) * mz * 0.62, 0.2, 0.07, 0.004, k % 2 ? BLUSH : SUN_GLOW)
  }
  disc(ctx, root, L.cx, L.cz, mr * 0.36, mz * 0.34, 0.004, BERRY)
  disc(ctx, root, L.cx, L.cz, mr * 0.15, mz * 0.15, 0.0045, SUN_GLOW)
  for (let a = Math.PI * 0.55; a <= Math.PI * 1.45; a += Math.PI / (L.narrow ? 6 : 10)) {
    const dot = ctx.mesh(ctx.G.ball, ctx.flat(pick(rng, [SUN_GLOW, BLUSH, SAND])), L.cx + Math.sin(a) * (L.span + 0.4), 0.03, L.cz + Math.cos(a) * 0.95)
    dot.scale.setScalar(0.7)
    root.add(dot)
  }
}

export function backdrop(ctx: BackdropContext) {
  const { bounds: b, root } = ctx
  const L = landmarks(b)
  const rng = ctx.rng('backdrop')
  const half = L.half
  hills(root, rng, half)
  // Stretch-tent canopy along the back, high; lanterns under it.
  L.canopy.forEach((x, i) => root.add(place(canopyPeak(ctx, [MUTED_INK, BERRY, TERRACOTTA_DEEP][i % 3], 2.2), x, -1.95)))
  root.add(place(lanterns(rng, -half + 0.3, half - 0.3, 1.55, 0.45, 0.12), 0, -1.85))
  // String art and mandalas hanging at the back, in turn.
  const artStep = L.narrow ? 2.6 : 3.4
  for (let x = -half + (L.narrow ? 1.6 : 2.6), i = 0; x < half - 0.5; x += artStep, i++) {
    if (i % 2 === 0) stringArt(ctx, root, x, 1.3 + (i % 3) * 0.08, -1.8, 0.26, [MUTED, TERRACOTTA, SAND, BERRY])
    else root.add(place(mandalaFrame(0.3), x, -1.8))
  }
  // Speakers and the empty booth at the back left.
  root.add(place(speakerStack(2, 2), L.speakers.x, L.speakers.z))
  if (L.booth) {
    root.add(place(booth(ctx), L.booth.x, L.booth.z))
    root.add(place(speakerStack(1, 2), L.booth.x + 0.95, L.booth.z + 0.05))
  }
  // Light posts (beam sources).
  for (const l of L.lamps) {
    root.add(place(pole(1.1, 0.03, DUSK), l.x, l.z))
    const globe = ctx.mesh(ctx.G.ball, ctx.flat(SUN_GLOW), l.x, 1.12, l.z)
    globe.scale.setScalar(1.3)
    root.add(globe)
  }
  totems(ctx, root, rng, L)
  floor(ctx, root, rng, L)
  // Mushrooms along the back of the floor and big clusters at the edges.
  scatter(root, rng, Math.round(b.width / 1.1), -half + 0.2, half - 0.2, -1.3, -1.15, (r) => mushroom(r, range(r, 0.3, 0.5)))
  edgeCluster(root, rng, -half + 0.1, L.cx - L.span - 0.6)
  edgeCluster(root, rng, L.cx + L.span + 0.6, half - 0.1)
  // Front corners only (nothing between the camera and the dance).
  for (const side of [-1, 1]) {
    root.add(place(mushroom(rng, 0.5, TERRACOTTA), side * (half - 0.25), 1.0))
    root.add(place(grass(rng, OLIVE_DEEP), side * (half - 0.5), 1.02))
  }
  flowers(ctx, root, L)
  if (!L.narrow) {
    root.add(place(stall(rng, TERRACOTTA), L.b.right - 1.3, -1.05))
    root.add(place(domeTent(rng), -half + 0.5, -0.6, 0.9))
    scatter(root, rng, Math.round(b.width / 2.5), -half + 0.4, half - 0.4, -2.05, -1.95, (r) => (r() < 0.5 ? shrub(r) : rock(r, 0.2)))
  }
}

// ---------------------------------------------------------------- moving parts

/** Beam width at its tip, and the most upright swing (|angle|), which sets the length cap under the bars. */
const BEAM_WIDTH = 0.3
const BEAM_UPRIGHT = 0.22

/** Slow narrow light beams from the booth roof and the light posts: one additive mesh, behind the dancers. */
function beams(ctx: DecorContext, L: Marks): Accent {
  const sources = [...(L.booth ? [{ x: L.booth.x, y: 1.36, z: L.booth.z - 0.1 }] : []), ...L.lamps.map((l) => ({ x: l.x, y: 1.16, z: l.z - 0.02 }))]
  const count = sources.length
  const position = new THREE.Float32BufferAttribute(new Float32Array(count * 9), 3)
  const colour = new THREE.Float32BufferAttribute(new Float32Array(count * 9), 3)
  const warm = new THREE.Color(SUN_GLOW)
  const blush = new THREE.Color(BLUSH)
  sources.forEach((_, k) => {
    const c = k % 2 ? blush : warm
    colour.setXYZ(k * 3, c.r, c.g, c.b)
    colour.setXYZ(k * 3 + 1, c.r * 0.15, c.g * 0.15, c.b * 0.15)
    colour.setXYZ(k * 3 + 2, c.r * 0.15, c.g * 0.15, c.b * 0.15)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', colour)
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'accent-beams'
  mesh.frustumCulled = false
  // Each beam ends under the bars even at its most upright: the booth's beam poked ~10 px of pink into them.
  const lengths = sources.map((s) => Math.min(1.3, (ctx.bounds.ceiling(s.z) - 0.05 - s.y) / Math.cos(BEAM_UPRIGHT)))
  return {
    object: mesh,
    update(time) {
      sources.forEach((s, k) => {
        // Beams lean towards the floor centre and swing slowly.
        const a = (s.x < L.cx ? -0.6 : 0.6) + 0.38 * Math.sin(time * (0.45 + 0.08 * k) + k * 1.7)
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        position.setXYZ(k * 3, s.x, s.y, s.z)
        for (const [j, w] of [
          [1, -BEAM_WIDTH / 2],
          [2, BEAM_WIDTH / 2],
        ] as const)
          position.setXYZ(k * 3 + j, s.x + w * ca - lengths[k] * sa, s.y + w * sa + lengths[k] * ca, s.z)
      })
      position.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export function accents(ctx: DecorContext): Accent[] {
  const L = landmarks(ctx.bounds)
  return [
    beams(ctx, L),
    flag({ x: L.flag.x, z: L.flag.z, height: 1.5, width: 0.5, colours: [TERRACOTTA, SAND, BERRY], speed: 2.4 }),
    // The dog nods to the beat (profile turned a little to the camera; 'rock' tips the nose up and down).
    animalAccent({ kind: 'dog', colour: DOG_CREAM, x: L.dog.x, z: L.dog.z, scale: 2, turn: -0.45, motion: ['rock', 'bob'], period: DOG_BEAT, rock: 0.16, bob: 0.03 }),
  ]
}
