// Outfit items on the chibis (feature 007, research R9-R11): each rigid piece is ONE shared geometry
// of a few primitives painted per vertex (fixed colours, so every wearer shares it and batches into
// the same slot kind). A copy hangs on the body part of its place, so every pose moves it for free;
// hand items get a held copy per grip and a socket copy on the body, `dress` (dress.ts) picks one.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { OUTFIT_ITEM_COLOURS as C } from '@/domain/golden-hour'
import { ITEMS, type ItemDef, type ItemKey } from '@/domain/outfit'
import { toonVertexColors } from './characters'

type Vec = readonly [number, number, number]

/** Clone of `source` painted (per triangle when `paint` is a function of its centroid), then placed. */
function piece(source: THREE.BufferGeometry, paint: string | ((centroid: THREE.Vector3) => string), at: Vec = [0, 0, 0], scale: Vec = [1, 1, 1], turn: Vec = [0, 0, 0]): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source.clone()
  g.deleteAttribute('uv')
  const position = g.getAttribute('position')
  const colour = new Float32Array(position.count * 3)
  const centroid = new THREE.Vector3()
  const corner = new THREE.Vector3()
  // THREE.Color stores linear values, as the shader reads them (research R10).
  const linear = new THREE.Color()
  for (let t = 0; t < position.count; t += 3) {
    centroid.set(0, 0, 0)
    for (let k = 0; k < 3; k++) centroid.add(corner.fromBufferAttribute(position, t + k))
    linear.set(typeof paint === 'string' ? paint : paint(centroid.divideScalar(3)))
    for (let k = 0; k < 3; k++) linear.toArray(colour, (t + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale))
  return g.applyMatrix4(matrix)
}

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)
  if (!g) throw new Error('outfit parts do not merge')
  return g
}

/** Alternating colours around the y axis (`sectors` per turn): patterns cost no shape. */
function sectors(colours: readonly string[], count: number) {
  return (c: THREE.Vector3) => colours[Math.floor(((Math.atan2(c.z, c.x) + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / count)) % colours.length]
}

// Unit primitives, sized per part by `piece`.
const BALL = new THREE.SphereGeometry(1, 10, 7)
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10)
const CONE = new THREE.ConeGeometry(1, 1, 10)
const DOME = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2)
const ring = (radius: number, tube: number, arc = Math.PI * 2) => new THREE.TorusGeometry(radius, tube, 5, 18, arc)
const FLAT: Vec = [Math.PI / 2, 0, 0]

// ---------- head (anchor frame: 0.12 above the head centre, tilted back 0.2; top ≤ 0.24 here) ----------

// Head and hair centre in the anchor frame; a headband arcs over the hair (radius 0.212).
const HEAD_Y = -0.12
const BAND_R = 0.228
const bandAt = (x: number) => HEAD_Y + Math.sqrt(BAND_R * BAND_R - x * x)
const HEADBAND = piece(ring(BAND_R, 0.016, Math.PI), C.ink, [0, HEAD_Y, 0])

const ELF_STRIPES = [C.pink, C.sun, C.lagoon, C.pink] as const
// A striped beanie over the hair, a cone on top, a floppy tip (the owner's "colorful elf hat", D78).
const ELF_HAT = merged([
  piece(ring(0.215, 0.03), C.white, [0, -0.05, 0], [1, 1, 1], FLAT),
  piece(DOME, (c) => ELF_STRIPES[Math.min(3, Math.floor(c.y * 4))], [0, -0.05, 0], [0.215, 0.18, 0.215]),
  piece(new THREE.ConeGeometry(0.08, 0.11, 10, 2), (c) => (c.y < 0 ? C.sun : C.lagoon), [0, 0.135, 0]),
])
// The floppy tip hangs from a pivot near the cone top (its own mesh: it swings, FR-010).
const ELF_TIP_PIVOT: Vec = [0, 0.17, 0]
const ELF_TIP_TURN = -1.45
const ELF_TIP = merged([
  piece(CONE, C.lime, [0, 0.085, 0], [0.03, 0.17, 0.03]).rotateZ(ELF_TIP_TURN),
  piece(BALL, C.sun, [0, 0.17, 0], [0.036, 0.036, 0.036]).rotateZ(ELF_TIP_TURN),
])

const MUSHROOM_SPOTS: readonly Vec[] = [[0, 0.185, 0], ...[0, 1, 2, 3, 4].map((i): Vec => [0.24 * Math.cos(i * 1.26), 0.12, 0.24 * Math.sin(i * 1.26)])]
const MUSHROOM_HAT = merged([
  piece(DOME, C.coral, [0, 0.02, 0], [0.29, 0.17, 0.29]),
  piece(CYL, C.sand, [0, 0.015, 0], [0.275, 0.02, 0.275]),
  ...MUSHROOM_SPOTS.map((at) => piece(BALL, C.white, at, [0.035, 0.03, 0.035])),
])

const BUCKET_HAT = merged([
  piece(new THREE.CylinderGeometry(0.15, 0.185, 0.12, 12), sectors([C.lagoon, C.sun], 12), [0, 0.07, 0]),
  piece(new THREE.CylinderGeometry(0.19, 0.27, 0.035, 12), sectors([C.sun, C.lagoon], 12), [0, 0.005, 0]),
  piece(new THREE.CylinderGeometry(0.182, 0.186, 0.02, 12), C.ink, [0, 0.03, 0]),
])

const CROWN_FLOWERS = [C.sun, C.coral, C.rose, C.white, C.glow, C.sky, C.violet] as const
const FLOWER_CROWN = merged([
  piece(ring(0.18, 0.024), C.leaf, [0, 0, 0], [1, 1, 1], FLAT),
  ...CROWN_FLOWERS.map((colour, i) => {
    const a = (i / CROWN_FLOWERS.length) * Math.PI * 2 + 0.2
    return piece(BALL, colour, [0.18 * Math.cos(a), 0.018, 0.18 * Math.sin(a)], [0.044, 0.036, 0.044])
  }),
])

const EAR_X = 0.12
const ear = (side: number, colour: string, size: number, z: number) =>
  piece(new THREE.ConeGeometry(0.07, 0.12, 3), colour, [side * EAR_X, bandAt(EAR_X) + 0.045, z], [size, size, 0.3 * size], [0, 0, -side * 0.45])
const CAT_EARS = merged([HEADBAND, ear(-1, C.ink, 1, 0), ear(1, C.ink, 1, 0)])
// The LED strip of each ear: its own mesh, unlit in "after" (FR-010).
const CAT_EARS_LED = merged([ear(-1, C.pink, 0.6, 0.016), ear(1, C.pink, 0.6, 0.016)])

const STALK_X = 0.06
const STALK = 0.1
const STALK_TILT = 0.35
const stalk = (side: number) => {
  const base = bandAt(STALK_X)
  const mid: Vec = [side * (STALK_X + (STALK / 2) * Math.sin(STALK_TILT)), base + (STALK / 2) * Math.cos(STALK_TILT), 0]
  const top: Vec = [side * (STALK_X + STALK * Math.sin(STALK_TILT)), base + STALK * Math.cos(STALK_TILT), 0]
  return [piece(CYL, C.lime, mid, [0.009, STALK, 0.009], [0, 0, -side * STALK_TILT]), piece(BALL, C.lime, top, [0.034, 0.034, 0.034])]
}
const ALIEN_ANTENNAE = merged([HEADBAND, ...stalk(-1), ...stalk(1)])

const TOP_HAT = merged([
  piece(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 14), C.ink, [0, 0.03, 0]),
  piece(new THREE.CylinderGeometry(0.15, 0.15, 0.17, 14), C.ink, [0, 0.12, 0]),
  piece(new THREE.CylinderGeometry(0.153, 0.153, 0.04, 14), C.coral, [0, 0.06, 0]),
])

const BANDANA = merged([
  piece(ring(0.205, 0.035), C.cyan, [0, -0.05, 0], [1, 1, 1], FLAT),
  piece(BALL, C.cyan, [0, -0.05, -0.21], [0.032, 0.032, 0.032]),
  ...[-1, 1].map((side) => piece(CONE, C.cyan, [side * 0.03, -0.1, -0.22], [0.024, 0.08, 0.012], [0.4, 0, side * 0.3 + Math.PI])),
])

// 015: a snug beanie, white at the brim turning yellow upwards in bands of the palette (items keep to
// OUTFIT_ITEM_COLOURS, so no blended colour), three yellow star points rising from its top.
const STAR_BANDS = [C.white, C.white, C.sand, C.glow, C.sun, C.sun] as const
const STAR_BEANIE = merged([
  piece(ring(0.216, 0.032), C.white, [0, -0.05, 0], [1, 1, 1], FLAT),
  piece(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), (c) => STAR_BANDS[Math.min(5, Math.floor(c.y * 6))], [0, -0.05, 0], [0.218, 0.16, 0.218]),
])
// The points hang from a pivot just under the beanie top (their own mesh: they sway, FR-004); bases sunk in it.
const STAR_PIVOT: Vec = [0, 0.09, 0]
// Wide apart, 4× the first lengths then a third less (owner, 015): far over the other hats, so the R15 squash in dress.ts
// flattens them under the festival bars on small stages.
const STAR_LEAN = 0.95
const starPoint = (side: number, height: number, radius: number) => {
  const base: Vec = [side * 0.08, side ? -0.02 : 0, 0]
  const lean = side * STAR_LEAN
  return piece(CONE, C.sun, [base[0] + (height / 2) * Math.sin(lean), base[1] + (height / 2) * Math.cos(lean), 0], [radius, height, radius * 0.55], [0, 0, -lean])
}
// Left, middle, right: one primitive each, in this order (the unit test reads them so).
const STAR_POINTS = merged([starPoint(-1, 0.29, 0.06), starPoint(0, 0.35, 0.067), starPoint(1, 0.29, 0.06)])

// ---------- face (anchor 0.19 in front of the head centre) ----------

const LENS_COLOURS = [C.sun, C.cyan, C.pink, C.lime, C.violet, C.white] as const
const lens = (side: number) => piece(new THREE.CylinderGeometry(0.052, 0.052, 0.01, 6), sectors(LENS_COLOURS, 6), [side * 0.075, -0.005, 0.03], [1, 1, 1], FLAT)
const KALEIDO_GLASSES = merged([
  lens(-1),
  lens(1),
  ...[-1, 1].map((side) => piece(ring(0.052, 0.01), C.ink, [side * 0.075, -0.005, 0.036])),
  piece(CYL, C.ink, [0, 0, 0.036], [0.01, 0.05, 0.01], [0, 0, Math.PI / 2]),
  ...[-1, 1].map((side) => piece(CYL, C.ink, [side * 0.128, -0.005, -0.03], [0.008, 0.13, 0.008], FLAT)),
])

// ---------- hands (grip frame: origin at the palm, +y towards the shoulder) ----------

// Raised over the crowd: the topper clears the head when the hand hangs at the hip.
const TOTEM_TOP = 0.72
const TOTEM_POLE = 0.82
const TOTEM_MID = 0.31
/** How far the totem's foot hangs under the palm: a planted totem stands on it (`dress`). */
export const TOTEM_FOOT = TOTEM_POLE / 2 - TOTEM_MID
const TOTEM = merged([
  piece(CYL, C.wood, [0, TOTEM_MID, 0.08], [0.014, TOTEM_POLE, 0.014]),
  piece(CYL, C.sun, [0, TOTEM_TOP, 0.08], [0.085, 0.02, 0.085], FLAT),
  piece(ring(0.085, 0.012), C.pink, [0, TOTEM_TOP, 0.08]),
  piece(BALL, C.violet, [0, TOTEM_TOP, 0.094], [0.03, 0.03, 0.012]),
  ...[C.lagoon, C.violet, C.lime].map((colour, i) => piece(CYL, colour, [(i - 1) * 0.045, TOTEM_TOP - 0.13, 0.08], [0.009, 0.14, 0.004], [0, 0, (i - 1) * 0.15])),
])

const CHAI = merged([
  piece(new THREE.CylinderGeometry(0.042, 0.036, 0.09, 10), C.wood),
  piece(CYL, C.chai, [0, 0.044, 0], [0.037, 0.006, 0.037]),
  piece(ring(0.022, 0.007), C.wood, [0.05, 0, 0]),
])

// The poi's handle and string are lit; the weighted ball is always unlit (its own mesh).
// The ball hangs just above the ground when the hand rests at the hip (palm 0.25 over the feet).
const POI = merged([piece(BALL, C.ink, [0, 0, 0], [0.02, 0.02, 0.02]), piece(CYL, C.sand, [0, -0.08, 0], [0.006, 0.16, 0.006])])
const POI_BALL = piece(BALL, C.cyan, [0, -0.18, 0], [0.045, 0.045, 0.045])
// Set aside: both poi clipped at the hip, strings short.
const POI_CLIPPED = merged([-1, 1].flatMap((s) => [piece(BALL, C.ink, [0, 0, s * 0.026], [0.02, 0.02, 0.02]), piece(CYL, C.sand, [0, -0.05, s * 0.026], [0.006, 0.1, 0.006])]))
const POI_CLIPPED_BALLS = merged([-1, 1].map((s) => piece(BALL, C.cyan, [0, -0.13, s * 0.026], [0.045, 0.045, 0.045])))

// Dot painting: a few triangles of the tube in sun or white, the rest wood.
const DIDGE_DOTS = (c: THREE.Vector3) => {
  const cell = Math.floor(((Math.atan2(c.z, c.x) + Math.PI) / (Math.PI * 2)) * 12) + Math.floor((c.y + 0.38) / 0.095)
  return cell % 4 === 0 ? C.sun : cell % 4 === 2 ? C.white : C.wood
}
const DIDGE_MOUTH: Vec = [0, 0.54, 0.06]
const DIDGERIDOO = merged([
  piece(new THREE.CylinderGeometry(0.024, 0.042, 0.76, 12, 8), DIDGE_DOTS, [0, 0.16, 0.06]),
  ...[[0.48, 0.027], [-0.16, 0.043]].map(([y, r]) => piece(ring(r, 0.008), C.ink, [0, y, 0.06], [1, 1, 1], FLAT)),
])

// ---------- back (anchor at the spine, 0.22 up the body, 0.12 behind) and waist ----------

// Seen mostly from the front: two upper lobes rising out past the shoulders, two small lower ones.
const WINGS = merged([
  ...[-1, 1].flatMap((s) => [
    piece(BALL, C.violet, [s * 0.17, 0.1, -0.03], [0.17, 0.12, 0.02], [0, 0, s * 0.75]),
    piece(BALL, C.pink, [s * 0.22, 0.15, -0.012], [0.04, 0.035, 0.01]),
    piece(BALL, C.mint, [s * 0.15, -0.08, -0.03], [0.11, 0.075, 0.018], [0, 0, -s * 0.6]),
  ]),
  piece(BALL, C.sun, [0, 0, -0.02], [0.03, 0.03, 0.03]),
])

// 011: a tall bag on the back whose flap bulges over the right shoulder; the unicorn's head sits on the
// flap beside the character's head (clear of its silhouette, and of the hair, radius 0.212), facing forward.
const UNICORN_BACKPACK = merged([
  piece(new THREE.BoxGeometry(0.22, 0.3, 0.1), C.white, [0.07, -0.02, -0.06]),
  piece(new THREE.BoxGeometry(0.13, 0.07, 0.03), C.flamingo, [0.07, -0.07, -0.115]),
  piece(BALL, C.white, [0.25, 0.12, 0.06], [0.075, 0.075, 0.09]),
  piece(BALL, C.white, [0.17, 0.09, -0.02], [0.06, 0.05, 0.06]),
  // Straps over the shirt.
  ...[-1, 1].map((s) => piece(new THREE.BoxGeometry(0.03, 0.26, 0.015), C.violet, [s * 0.07, -0.06, 0.235], [1, 1, 1], [-0.25, 0, 0])),
])
/** Where the head stands on the flap, in the back anchor frame: its pivot when it sways (dress.ts). */
const UNICORN_NECK: Vec = [0.28, 0.15, 0.09]
// About a third of the character's head (radius 0.2).
const UNICORN_R = 0.07
const uni = (x: number, y: number, z: number): Vec => [x, UNICORN_R + y, z]
const UNICORN_HEAD = merged([
  piece(BALL, C.white, uni(0, 0, 0), [UNICORN_R, UNICORN_R, UNICORN_R]),
  piece(BALL, C.white, uni(0, -0.02, 0.064), [0.044, 0.038, 0.044]),
  piece(CONE, C.sun, uni(0, 0.105, 0.013), [0.018, 0.085, 0.018], [0.3, 0, 0]),
  piece(BALL, C.flamingo, uni(0, 0.05, -0.05), [0.036, 0.036, 0.036]),
  piece(BALL, C.violet, uni(0, 0, -0.07), [0.033, 0.033, 0.033]),
  piece(BALL, C.violet, uni(0, -0.05, -0.055), [0.03, 0.03, 0.03]),
  ...[-1, 1].map((s) => piece(BALL, C.ink, uni(s * 0.036, 0.015, 0.057), [0.013, 0.013, 0.013])),
])

const FLAMINGO_RING = merged([
  piece(new THREE.TorusGeometry(0.2, 0.07, 8, 20), C.flamingo, [0, 0, 0], [1, 1, 1], FLAT),
  piece(CYL, C.flamingo, [0, 0.09, 0.25], [0.021, 0.16, 0.021], [-0.2, 0, 0]),
  piece(BALL, C.flamingo, [0, 0.18, 0.27], [0.045, 0.045, 0.045]),
  piece(CONE, C.mango, [0, 0.165, 0.32], [0.02, 0.06, 0.02], [Math.PI / 2 + 0.5, 0, 0]),
  ...[-1, 1].map((s) => piece(BALL, C.ink, [s * 0.03, 0.19, 0.295], [0.01, 0.01, 0.01])),
])

// ---------- wrists (arm frame, just above the hand) ----------

const bracelet = (top: string, bottom: string) =>
  merged([piece(ring(0.056, 0.013), top, [0, 0.017, 0], [1, 1, 1], FLAT), piece(ring(0.056, 0.013), bottom, [0, -0.017, 0], [1, 1, 1], FLAT)])
const BRACELET_L = bracelet(C.lime, C.pink)
const BRACELET_R = bracelet(C.cyan, C.lime)

// ---------- the table ----------

/** Where a copy hangs: a body part of the chibi, or a hand's grip. */
type Mount = 'head' | 'body' | 'armL' | 'armR' | 'gripL' | 'gripR'

/** held in a grip (L, R), set aside on the body (socket), played (didgeridoo), or simply worn. */
export type CopyRole = 'worn' | 'L' | 'R' | 'socket' | 'play'

/** When a piece is drawn unlit: in the "after" ambiance only, or always (the poi ball). */
type Glow = 'after' | 'always'

interface Part {
  geometry: THREE.BufferGeometry
  name: string
  glow?: Glow
  at?: Vec
}

interface CopySpec {
  role: CopyRole
  mount: Mount
  at: Vec
  turn?: Vec
  /** The first part is the copy's own mesh; the others hang under it (at most 3, research R19). */
  parts: readonly Part[]
}

const HEAD_ANCHOR = { mount: 'head', at: [0, 0.12, 0], turn: [-0.2, 0, 0] } as const
const FACE_ANCHOR = { mount: 'head', at: [0, 0, 0.19] } as const
const BACK_ANCHOR = { mount: 'body', at: [0, 0.22, -0.12] } as const
const WAIST_ANCHOR = { mount: 'body', at: [0, 0.02, 0] } as const

const worn = (anchor: Omit<CopySpec, 'role' | 'parts'>, ...parts: Part[]): CopySpec[] => [{ role: 'worn', ...anchor, parts }]
const held = (role: 'L' | 'R', ...parts: Part[]): CopySpec => ({ role, mount: role === 'L' ? 'gripL' : 'gripR', at: [0, 0, 0], parts })
const part = (name: string, geometry: THREE.BufferGeometry, glow?: Glow, at?: Vec): Part => ({ name, geometry, glow, at })

// Sockets on the body: long items slung across the back (topper under the head top), small ones at the hip.
const TOTEM_SOCKET = { mount: 'body', at: [0.12, -0.03, -0.2], turn: [0, 0, 0.7] } as const
const DIDGE_SOCKET = { mount: 'body', at: [-0.12, 0.02, -0.2], turn: [0, 0, -0.5] } as const
const CHAI_SOCKET = { mount: 'body', at: [-0.16, 0.04, 0.03] } as const
const POI_SOCKET = { mount: 'body', at: [0.15, 0.04, 0.02] } as const

/** Played: mouthpiece at the lips, bell on the ground in front (the body frame, seated or standing). */
function playedDidgeridoo(): Omit<CopySpec, 'role' | 'parts'> {
  const turn: Vec = [-0.8, 0, 0]
  const lips = new THREE.Vector3(0, 0.41, 0.2)
  const at = lips.sub(new THREE.Vector3(...DIDGE_MOUTH).applyEuler(new THREE.Euler(...turn)))
  return { mount: 'body', at: [at.x, at.y, at.z], turn }
}

const ART: Record<ItemKey, readonly CopySpec[]> = {
  'elf-hat': worn(HEAD_ANCHOR, part('base', ELF_HAT), part('tip', ELF_TIP, undefined, ELF_TIP_PIVOT)),
  'mushroom-hat': worn(HEAD_ANCHOR, part('cap', MUSHROOM_HAT)),
  'bucket-hat': worn(HEAD_ANCHOR, part('hat', BUCKET_HAT)),
  'flower-crown': worn(HEAD_ANCHOR, part('crown', FLOWER_CROWN)),
  'led-cat-ears': worn(HEAD_ANCHOR, part('frame', CAT_EARS), part('led', CAT_EARS_LED, 'after')),
  'alien-antennae': worn(HEAD_ANCHOR, part('antennae', ALIEN_ANTENNAE)),
  'top-hat': worn(HEAD_ANCHOR, part('hat', TOP_HAT)),
  bandana: worn(HEAD_ANCHOR, part('band', BANDANA)),
  'kaleido-glasses': worn(FACE_ANCHOR, part('glasses', KALEIDO_GLASSES)),
  totem: [held('L', part('totem', TOTEM)), held('R', part('totem', TOTEM)), { role: 'socket', ...TOTEM_SOCKET, parts: [part('totem', TOTEM)] }],
  poi: [
    held('L', part('poi', POI), part('ball', POI_BALL, 'always')),
    held('R', part('poi', POI), part('ball', POI_BALL, 'always')),
    { role: 'socket', ...POI_SOCKET, parts: [part('poi', POI_CLIPPED), part('ball', POI_CLIPPED_BALLS, 'always')] },
  ],
  chai: [held('L', part('cup', CHAI)), held('R', part('cup', CHAI)), { role: 'socket', ...CHAI_SOCKET, parts: [part('cup', CHAI)] }],
  didgeridoo: [
    held('L', part('didgeridoo', DIDGERIDOO)),
    { role: 'socket', ...DIDGE_SOCKET, parts: [part('didgeridoo', DIDGERIDOO)] },
    { role: 'play', ...playedDidgeridoo(), parts: [part('didgeridoo', DIDGERIDOO)] },
  ],
  wings: worn(BACK_ANCHOR, part('wings', WINGS)),
  'unicorn-backpack': worn(BACK_ANCHOR, part('pack', UNICORN_BACKPACK), part('head', UNICORN_HEAD, undefined, UNICORN_NECK)),
  'flamingo-ring': worn(WAIST_ANCHOR, part('ring', FLAMINGO_RING)),
  'glow-bracelets': [
    { role: 'worn', mount: 'armL', at: [0, -0.155, 0], parts: [part('bracelets', BRACELET_L, 'after')] },
    { role: 'worn', mount: 'armR', at: [0, -0.155, 0], parts: [part('bracelets', BRACELET_R, 'after')] },
  ],
  'star-beanie': worn(HEAD_ANCHOR, part('beanie', STAR_BEANIE), part('points', STAR_POINTS, undefined, STAR_PIVOT)),
}

// ---------- wearing ----------

let unlitVC: THREE.MeshBasicMaterial | null = null

/** Glowing pieces: the vertex colours unlit (batched with the per-instance unlit mark, 006 R7). */
function unlitVertexColors(): THREE.MeshBasicMaterial {
  return (unlitVC ??= new THREE.MeshBasicMaterial({ vertexColors: true }))
}

/** The chibi parts an item can hang on. */
interface OutfitMounts {
  head: THREE.Object3D
  body: THREE.Object3D
  armL: THREE.Object3D
  armR: THREE.Object3D
  grips: { L: THREE.Object3D; R: THREE.Object3D }
}

/** One copy of the worn item; `home` is its place on its mount, which `dress` returns to every frame. */
export interface ItemCopy {
  role: CopyRole
  node: THREE.Mesh
  home: { readonly position: THREE.Vector3; readonly quaternion: THREE.Quaternion }
}

export interface WornItem extends ItemDef {
  key: ItemKey
  /** In table order; hand items: held copies shown, socket and played copies hidden until `dress` says. */
  copies: readonly ItemCopy[]
}

function mountOf(m: OutfitMounts, mount: Mount): THREE.Object3D {
  return mount === 'gripL' ? m.grips.L : mount === 'gripR' ? m.grips.R : m[mount]
}

function build(key: ItemKey, p: Part, glow: boolean): THREE.Mesh {
  const lit = p.glow === 'always' || (p.glow === 'after' && glow) ? unlitVertexColors() : toonVertexColors()
  const m = new THREE.Mesh(p.geometry, lit)
  m.name = `outfit-${key}-${p.name}`
  m.userData.outfit = key
  if (p.at) m.position.set(...p.at)
  return m
}

/**
 * Hangs `item` on the chibi (nothing for "Rien" or a key this version does not know, FR-015).
 * `glow`: the stage is in the "after" ambiance, so LED and glow sticks are drawn unlit (FR-010).
 */
export function wear(mounts: OutfitMounts, item: ItemKey | 'none', glow = false): WornItem | null {
  const def = ITEMS.find((i) => i.key === item)
  if (!def) return null
  const copies = ART[def.key].map((spec) => {
    const [first, ...rest] = spec.parts
    const node = build(def.key, first, glow)
    node.name = `outfit-${def.key}`
    node.userData.copy = spec.role
    node.position.set(...spec.at)
    if (spec.turn) node.rotation.set(...spec.turn)
    // Until `dress` decides: a one-hand item in the left hand (free most often, research R12).
    node.visible = spec.role === 'worn' || spec.role === 'L' || (spec.role === 'R' && def.hands === 2)
    for (const p of rest) node.add(build(def.key, p, glow))
    mountOf(mounts, spec.mount).add(node)
    return { role: spec.role, node, home: { position: node.position.clone(), quaternion: node.quaternion.clone() } }
  })
  return { ...def, copies }
}
