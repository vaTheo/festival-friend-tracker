// Still-picture kit (006, spike shared/scenery.ts): simple toon objects for a scene's `backdrop`
// (world units, standing on y = 0, built at the origin: place them with `place`). Everything here is
// posed once and never moves; `mergeStatic` folds the plain opaque meshes into two draws. Flowers
// and animals live in flowers.ts and animals.ts.
import * as THREE from 'three'
import { BERRY, DUSK, INK, MUTED, MUTED_INK, OLIVE, OLIVE_DEEP, SAND, TERRACOTTA, TERRACOTTA_DEEP, WHITE, type SceneSky } from '@/domain/golden-hour'
import { lerp } from '@/domain/motion'
import { pick, range, type Rng } from '@/domain/seed'
import { sunRadiusPx } from './background'
import { CHARACTER_SCALE } from './characters'
import { bakeParts, G, mesh, toon, toonVertexColors } from './materials'
import { flat } from './prop-materials'
import { bush, festoon, flagBanner, hippieTent, lycraSail, mandala, speaker, tipi, WOOD, type Piece } from './props'
import { STILL_TIME, type Bounds } from './scenario'

/** Engine props are built in chibi units: this many world units per engine unit. */
export const S = CHARACTER_SCALE

/** Background colours, quieter than the shirts. */
export const QUIET = {
  leaf: OLIVE,
  leafDeep: OLIVE_DEEP,
  wood: WOOD,
  rock: MUTED_INK,
  canvas: MUTED,
  sand: SAND,
  clay: TERRACOTTA,
  clayDeep: TERRACOTTA_DEEP,
  plum: BERRY,
  night: DUSK,
  ink: INK,
} as const
/** Quiet tent / flag / bunting colours. */
export const QUIET_CLOTH = [TERRACOTTA, OLIVE, MUTED, BERRY, TERRACOTTA_DEEP, SAND] as const

/** A mesh inside its own group, so `place` can scale the group without losing the mesh's own size. */
function wrapped(m: THREE.Mesh): THREE.Group {
  return new THREE.Group().add(m)
}

/** A group holding `object` scaled by `scale` (engine props are in chibi units). */
function scaled(object: THREE.Object3D, scale: number): THREE.Group {
  object.scale.setScalar(scale)
  return new THREE.Group().add(object)
}

/** Puts `object` at ground (x, z) with a uniform scale and a yaw (OVERWRITES its scale and yaw); returns it. */
export function place<T extends THREE.Object3D>(object: T, x: number, z: number, scale = 1, turn = 0): T {
  object.position.set(x, 0, z)
  object.scale.setScalar(scale)
  object.rotation.y = turn
  return object
}

/** An engine `Piece` posed once at the still time, as a plain static object. */
export function stillPiece(piece: Piece, time = STILL_TIME): THREE.Object3D {
  piece.update(time)
  return piece.obj
}

/** `n` objects from `make` at seeded spots in x0..x1 × z0..z1, added to `parent` back to front. */
export function scatter(parent: THREE.Object3D, rng: Rng, n: number, x0: number, x1: number, z0: number, z1: number, make: (rng: Rng, i: number) => THREE.Object3D, scale: [number, number] = [1, 1]): void {
  const spots = Array.from({ length: n }, (_, i) => ({ i, x: range(rng, x0, x1), z: range(rng, z0, z1), s: range(rng, scale[0], scale[1]) }))
  spots.sort((a, b) => a.z - b.z)
  for (const spot of spots) parent.add(place(make(rng, spot.i), spot.x, spot.z, spot.s))
}

/** Round tree: trunk and 2-3 leafy blobs; about `height` (default 1.5) tall. */
export function tree(rng: Rng, height = 1.5, colour: string = pick(rng, [OLIVE, OLIVE_DEEP])): THREE.Group {
  const group = new THREE.Group()
  const trunk = mesh(G.cyl, toon(WOOD), 0, height * 0.3, 0)
  trunk.scale.set(0.05, height * 0.6, 0.05)
  group.add(trunk)
  const n = 2 + Math.floor(rng() * 2)
  for (let i = 0; i < n; i++) {
    const r = height * range(rng, 0.17, 0.24)
    const blob = mesh(G.ball, toon(colour), range(rng, -0.12, 0.12) * height, height * (0.62 + i * 0.13), range(rng, -0.05, 0.05))
    blob.scale.setScalar(r / 0.055)
    group.add(blob)
  }
  return group
}

/** Pine: trunk and three stacked cones; about `height` (default 1.7) tall. */
export function pine(rng: Rng, height = 1.7, colour: string = OLIVE_DEEP): THREE.Group {
  const group = new THREE.Group()
  const trunk = mesh(G.cyl, toon(WOOD), 0, height * 0.12, 0)
  trunk.scale.set(0.045, height * 0.24, 0.045)
  group.add(trunk)
  for (let i = 0; i < 3; i++) {
    const cone = mesh(G.cone, toon(colour), 0, height * (0.38 + i * 0.2), 0)
    const w = height * (0.3 - i * 0.07) * range(rng, 0.9, 1.1)
    cone.scale.set(w, height * 0.36, w)
    group.add(cone)
  }
  return group
}

/** Engine olive bush (three leafy balls), at character scale. */
export function shrub(rng: Rng): THREE.Group {
  return scaled(bush(rng), S)
}

/** Grass tuft: three thin cones. */
export function grass(rng: Rng, colour: string = pick(rng, [OLIVE, OLIVE_DEEP])): THREE.Group {
  const group = new THREE.Group()
  for (let i = 0; i < 3; i++) {
    const blade = mesh(G.cone, toon(colour), (i - 1) * 0.05, 0.08, 0)
    blade.scale.set(0.025, range(rng, 0.14, 0.22), 0.025)
    blade.rotation.z = (i - 1) * 0.35
    group.add(blade)
  }
  return group
}

/** Big soft hill (half dome) `width` wide, `height` tall: put it at the horizon. */
export function hill(width: number, height: number, colour: string = OLIVE_DEEP): THREE.Group {
  const dome = mesh(G.dome, toon(colour))
  dome.scale.set(width / 2, height, width / 4)
  return wrapped(dome)
}

/** Rock: one squashed blob, `size` world units wide. */
export function rock(rng: Rng, size = 0.3, colour: string = MUTED_INK): THREE.Group {
  const blob = mesh(G.blob, toon(colour), 0, size * 0.15, 0)
  blob.scale.set(size * 2.5 * range(rng, 0.9, 1.2), size * 2.5 * range(rng, 0.45, 0.7), size * 2.5)
  blob.rotation.y = rng() * Math.PI
  return wrapped(blob)
}

/** Wall of stacked rocks `width` × `height` (behind a waterfall, a cliff at the edge). */
export function rockWall(rng: Rng, width: number, height: number, colour: string = MUTED_INK): THREE.Group {
  const group = new THREE.Group()
  const cols = Math.max(2, Math.round(width / 0.35))
  const rows = Math.max(1, Math.round(height / 0.3))
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const blob = mesh(G.blob, toon(r % 2 ? colour : TERRACOTTA_DEEP), (c / (cols - 1) - 0.5) * width * (1 - (r * 0.1) / rows), 0.15 + r * (height / rows), range(rng, -0.05, 0.05))
      blob.scale.set(range(rng, 1.1, 1.4), range(rng, 0.9, 1.2), 0.9)
      group.add(blob)
    }
  }
  return group
}

const PYRAMID = new THREE.ConeGeometry(1, 1, 4)

/** Dome tent (half sphere and a dark door): nobody inside, no face. */
export function domeTent(rng: Rng, colour: string = pick(rng, QUIET_CLOTH)): THREE.Group {
  const shell = mesh(G.dome, toon(colour))
  shell.scale.set(0.45, 0.42, 0.36)
  const door = mesh(G.circle, flat(DUSK), 0, 0.04, 0.355)
  door.scale.set(0.12, 0.2, 1)
  return new THREE.Group().add(shell, door)
}

/** Ridge tent (four-sided pyramid seen from a corner). */
export function ridgeTent(rng: Rng, colour: string = pick(rng, QUIET_CLOTH)): THREE.Group {
  const body = mesh(PYRAMID, toon(colour), 0, 0.25, 0)
  body.scale.set(0.5, 0.5, 0.4)
  body.rotation.y = Math.PI / 4
  return wrapped(body)
}

/** Engine striped tipi at character scale. */
export function tipiTent(rng: Rng): THREE.Group {
  return scaled(tipi(rng), S * 0.8)
}

/** Engine hippie big top (patchwork, rainbow roof, sun finial posed still). Big: ~1.9 world units. */
export function bigTop(rng: Rng, scale = 1): THREE.Group {
  return scaled(stillPiece(hippieTent(rng)), S * scale)
}

/** Engine psy flag on a pole, posed still (about 2.3 world units: mind the ceiling). */
export function flagPole(rng: Rng, colour: string, colour2: string, scale = 1): THREE.Group {
  return scaled(stillPiece(flagBanner(rng, colour, colour2)), S * scale)
}

/** Engine string-art mandala on two poles, posed still. */
export function mandalaFrame(radius = 0.35): THREE.Group {
  return scaled(stillPiece(mandala(radius)), S)
}

/** Engine lycra sail, posed still. */
export function sail(w: number, h: number, y: number, colour: string): THREE.Group {
  return new THREE.Group().add(stillPiece(lycraSail(w, h, y, -w * 0.45, colour)))
}

/** Engine festoon of paper lanterns from x0 to x1 at height y (world units), posed still. */
export function lanterns(rng: Rng, x0: number, x1: number, y: number, step = 0.4, sag = 0.15): THREE.Group {
  return new THREE.Group().add(stillPiece(festoon(rng, x0, x1, y, step, sag)))
}

/** Stack of engine speakers `cols` × `rows`. */
export function speakerStack(cols = 1, rows = 2): THREE.Group {
  const group = new THREE.Group()
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const box = speaker()
      box.position.set((c - (cols - 1) / 2) * 0.34 * S, r * 0.6 * S, 0)
      box.scale.setScalar(S)
      group.add(box)
    }
  }
  return group
}

/** Giant decor mushroom (stem and cap), `height` tall. */
export function mushroom(rng: Rng, height = 0.6, colour: string = pick(rng, [TERRACOTTA, BERRY, TERRACOTTA_DEEP])): THREE.Group {
  const stem = mesh(G.cyl, toon(SAND), 0, height * 0.4, 0)
  stem.scale.set(height * 0.1, height * 0.8, height * 0.1)
  const cap = mesh(G.dome, toon(colour), 0, height * 0.75, 0)
  cap.scale.set(height * 0.42, height * 0.3, height * 0.42)
  return new THREE.Group().add(stem, cap)
}

const TOTEM_COLOURS = [TERRACOTTA, OLIVE, BERRY, MUTED, TERRACOTTA_DEEP] as const

/** Totem of stacked plain blocks and a disc on top (no face, no figure), `height` tall. */
export function totem(rng: Rng, height = 1.8): THREE.Group {
  const group = new THREE.Group()
  const n = 4
  const h = (height * 0.85) / n
  for (let i = 0; i < n; i++) {
    const block = mesh(i % 2 ? G.box : G.cyl, toon(TOTEM_COLOURS[(i + Math.floor(rng() * 5)) % TOTEM_COLOURS.length]), 0, h * (i + 0.5), 0)
    const w = 0.22 + (i % 2) * 0.06
    block.scale.set(w, h * 0.96, w)
    group.add(block)
  }
  const disc = mesh(G.circle, toon(MUTED), 0, height * 0.92, 0.02)
  disc.scale.setScalar(0.16)
  return group.add(disc)
}

/** Wooden fence from x0 to x1 (posts every `step`) along z = 0 of the object. */
export function fence(x0: number, x1: number, step = 0.4, height = 0.35): THREE.Group {
  const group = new THREE.Group()
  const n = Math.max(2, Math.round((x1 - x0) / step) + 1)
  for (let i = 0; i < n; i++) {
    const post = mesh(G.cyl, toon(WOOD), x0 + ((x1 - x0) * i) / (n - 1), height / 2, 0)
    post.scale.set(0.025, height, 0.025)
    group.add(post)
  }
  for (const y of [height * 0.45, height * 0.85]) {
    const rail = mesh(G.box, toon(WOOD), (x0 + x1) / 2, y, 0)
    rail.scale.set(x1 - x0, 0.03, 0.02)
    group.add(rail)
  }
  return group
}

/** Market or chai stall: counter, two posts and a roof. */
export function stall(rng: Rng, colour: string = pick(rng, QUIET_CLOTH)): THREE.Group {
  const counter = mesh(G.box, toon(WOOD), 0, 0.22, 0)
  counter.scale.set(0.8, 0.44, 0.3)
  const roof = mesh(G.box, toon(colour), 0, 0.92, 0.02)
  roof.scale.set(0.95, 0.06, 0.45)
  roof.rotation.x = 0.25
  const group = new THREE.Group().add(counter, roof)
  for (const side of [-1, 1]) {
    const post = mesh(G.cyl, toon(WOOD), side * 0.38, 0.45, -0.1)
    post.scale.set(0.025, 0.9, 0.025)
    group.add(post)
  }
  return group
}

/** Log seat `length` long, lying along x. */
export function logSeat(length = 0.7): THREE.Group {
  const log = mesh(G.cyl, toon(WOOD), 0, 0.07, 0)
  log.scale.set(0.07, length, 0.07)
  log.rotation.z = Math.PI / 2
  return wrapped(log)
}

/** Lantern post: a pole and a warm ball. */
export function lanternPost(height = 0.9, colour: string = SAND): THREE.Group {
  const pole = mesh(G.cyl, toon(WOOD), 0, height / 2, 0)
  pole.scale.set(0.02, height, 0.02)
  const lamp = mesh(G.ball, flat(colour), 0, height + 0.04, 0)
  lamp.scale.setScalar(1.4)
  return new THREE.Group().add(pole, lamp)
}

/** Flat ground patch (sand, path, dance-floor rug): ellipse rx × rz just above the ground. */
export function patch(rx: number, rz: number, colour: string = SAND): THREE.Group {
  const disc = mesh(G.circle, toon(colour), 0, 0.004, 0)
  disc.rotation.x = -Math.PI / 2
  disc.scale.set(rx, rz, 1)
  return wrapped(disc)
}

/** Pole of a given height (flags, hammock posts, a slackline anchor). */
export function pole(height: number, radius = 0.025, colour: string = WOOD): THREE.Group {
  const p = mesh(G.cyl, toon(colour), 0, height / 2, 0)
  p.scale.set(radius, height, radius)
  return wrapped(p)
}

/** Downward triangle, unit width, top edge at y = 0, facing the camera. */
const PENNANT = new THREE.ShapeGeometry(pennantShape())

function pennantShape(): THREE.Shape {
  const shape = new THREE.Shape()
  shape.moveTo(-0.5, 0)
  shape.lineTo(0, -0.9)
  shape.lineTo(0.5, 0)
  shape.closePath()
  return shape
}

/** Point of a rope from (x0, y) to (x1, y) sagging by `sag`, at `u` in [0, 1]. */
function ropeAt(x0: number, x1: number, y: number, sag: number, u: number): THREE.Vector3 {
  return new THREE.Vector3(lerp(x0, x1, u), y - Math.sin(u * Math.PI) * sag, 0)
}

/** Static bunting: rope from (x0, y) to (x1, y) sagging by `sag`, small flat pennants every `step`. */
export function bunting(x0: number, x1: number, y: number, colours: readonly string[] = QUIET_CLOTH, step = 0.22, sag = 0.15): THREE.Group {
  const group = new THREE.Group()
  const n = Math.max(2, Math.round((x1 - x0) / step))
  for (let i = 0; i < n; i++) {
    const a = ropeAt(x0, x1, y, sag, i / n)
    const b = ropeAt(x0, x1, y, sag, (i + 1) / n)
    const rope = mesh(G.cyl, toon(INK))
    rope.position.copy(a).add(b).multiplyScalar(0.5)
    rope.scale.set(0.006, a.distanceTo(b), 0.006)
    rope.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2
    const flag = mesh(PENNANT, flat(colours[i % colours.length]), (a.x + b.x) / 2, (a.y + b.y) / 2, 0.005)
    flag.scale.setScalar(step * 0.8)
    group.add(rope, flag)
  }
  return group
}

/** Ground x range in front of the sky's sun or moon, widened by `margin` (about a tree's half crown). */
type SunGap = readonly [number, number]

/** Widest share of the stage width a sun clearing may take: narrow cells keep most of their back decor (R5). */
export const SUN_GAP_MAX_SHARE = 0.4

/**
 * Where the scene's sun or moon sits, as a world x range: tall back decor (trees, tents) stays out of
 * it so the disc shows on every festival seed (014 T3). The camera only tilts about x, so screen x maps
 * straight to world x. Capped at SUN_GAP_MAX_SHARE of the width: on a ~90 px phone day cell the disc
 * may then sit partly behind trees.
 */
export function sunGap(bounds: Bounds, sky: SceneSky, margin = 0.5): SunGap {
  const x = (sky.sunX - 0.5) * bounds.width
  const r = Math.min(sunRadiusPx(bounds.heightPx, bounds.freeHeightPx) / bounds.pxPerUnit + margin, (bounds.width * SUN_GAP_MAX_SHARE) / 2)
  return [x - r, x + r]
}

/**
 * Moves the children of `group` standing outside `gap` (all of them when `gap` is null) to `parent`,
 * marked `userData.sunClear` so tests can check the clearing.
 */
export function addOutside(parent: THREE.Object3D, group: THREE.Object3D, gap: SunGap | null): void {
  for (const child of [...group.children]) {
    if (gap && child.position.x >= gap[0] && child.position.x <= gap[1]) continue
    child.userData.sunClear = true
    parent.add(child)
  }
}

/** A pine or a round tree, for the treeline. */
function treelineTree(rng: Rng): THREE.Group {
  return rng() < 0.45 ? pine(rng, range(rng, 1.2, 1.8)) : tree(rng, range(rng, 1.1, 1.6))
}

/**
 * A quick dense treeline: hills at the horizon, then trees and pines from `z0` back to `z1` across
 * x0..x1 (about one every `every` world units). The cheapest way to fill the back of a stage.
 * `hills` is the scene's hill mix (its sky's `hills`, 014), `null` for none; no tree stands in `gap`
 * (the sun's place: the same seeded trees elsewhere).
 */
export function treeline(parent: THREE.Object3D, rng: Rng, x0: number, x1: number, z0 = -1.5, z1 = -2.2, every = 0.6, hills: readonly string[] | null = null, gap: SunGap | null = null): void {
  if (hills) {
    for (let x = x0 - 1; x < x1 + 1; x += range(rng, 1.6, 2.6)) parent.add(place(hill(range(rng, 2, 3.2), range(rng, 0.45, 0.8), pick(rng, hills)), x, -2.3))
  }
  const trees = new THREE.Group()
  scatter(trees, rng, Math.max(2, Math.round((x1 - x0) / every)), x0, x1, z1, z0, treelineTree)
  addOutside(parent, trees, gap)
}

const flatVC = new THREE.MeshBasicMaterial({ color: WHITE, vertexColors: true })

function mergeable(node: THREE.Mesh): 'toon' | 'flat' | null {
  if (node instanceof THREE.InstancedMesh || Array.isArray(node.material) || !node.layers.isEnabled(0)) return null
  const m = node.material
  const plain = !m.transparent && m.opacity === 1 && m.side === THREE.FrontSide && !m.vertexColors && m.depthWrite && m.depthTest
  if (!plain) return null
  if (m instanceof THREE.MeshToonMaterial) return !m.map && m.customProgramCacheKey() === 'rim' ? 'toon' : null
  if (m instanceof THREE.MeshBasicMaterial) return !m.map && !m.alphaMap ? 'flat' : null
  return null
}

function collectMergeable(node: THREE.Object3D, parts: Record<'toon' | 'flat', THREE.Mesh[]>): void {
  if (!node.visible) return
  if (node instanceof THREE.Mesh) {
    const kind = mergeable(node)
    if (kind) parts[kind].push(node)
  }
  for (const child of node.children) collectMergeable(child, parts)
}

/**
 * Merges the plain opaque toon and flat meshes under `root` into one toon and one flat mesh (2 draws);
 * the parts stay as hidden proxies (layer 1). Returns the geometries made: the caller frees them.
 */
export function mergeStatic(root: THREE.Object3D): THREE.BufferGeometry[] {
  const parts: Record<'toon' | 'flat', THREE.Mesh[]> = { toon: [], flat: [] }
  collectMergeable(root, parts)
  const made: THREE.BufferGeometry[] = []
  for (const kind of ['toon', 'flat'] as const) {
    const list = parts[kind]
    if (list.length < 2) continue
    const geometry = bakeParts(list, root, kind === 'toon')
    const merged = new THREE.Mesh(geometry, kind === 'toon' ? toonVertexColors() : flatVC)
    merged.name = `merged-${kind}`
    merged.frustumCulled = false
    root.add(merged)
    for (const part of list) part.layers.set(1)
    made.push(geometry)
  }
  return made
}
