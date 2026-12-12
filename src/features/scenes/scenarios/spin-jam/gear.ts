// Le spin jam, the props (spike scenarios/spin-jam.ts): poi with a pale trail arc and a waist hoop held
// by every character (shown from its Gear), clubs and balls in the air or on the ground as ONE
// instanced draw per kind, and the big hoop of the hand-holding chain. Outfits (007 R12, R13, R17):
// a hand holding a ball or a club is busy, the waist hoop takes the waist, a poi wearer spins its own
// poi instead of the scene's (the trails move onto them), and poi and hoop solos are item moments.
import * as THREE from 'three'
import { CORAL, LAGOON, MAGENTA, MANGO, SAND, SPIN_TRAIL, SUN, WHITE } from '@/domain/golden-hour'
import { arc, lerp } from '@/domain/motion'
import { toon } from '@/features/scenes/engine/characters'
import { HAND } from '@/features/scenes/engine/hand-props'
import type { Bounds, Character } from '@/features/scenes/engine/scenario'
import type { End, Flyer, Gear } from './act-kit'

const CLUB_COLOURS = [WHITE, LAGOON, SUN, MAGENTA, SAND, MANGO]
// No magenta ball: it vanished against the pink sky.
const BALL_COLOURS = [SUN, LAGOON, WHITE, MANGO, CORAL, SAND]
// Instance capacity (the visible `count` changes per frame; never compare against it).
const CLUB_MAX = 32
const BALL_MAX = 24
/** Arc of the poi trail (rad): a pale arc behind each spinning head. */
const TRAIL_ARC = 2.4

/** The held props of one character. */
interface HeldGear {
  poiR: THREE.Mesh
  poiL: THREE.Mesh
  trailR: THREE.Mesh
  trailL: THREE.Mesh
  hoop: THREE.Mesh
  /** Trails on the wearer's own poi (R17), null: no poi worn. */
  own: { R: THREE.Mesh; L: THREE.Mesh } | null
}

export interface Props {
  clubs: THREE.InstancedMesh
  balls: THREE.InstancedMesh
  chainHoop: THREE.Mesh
  held: HeldGear[]
  /** ~22 px clubs and balls: bigger ones hid the jugglers' faces. */
  clubScale: number
  ballScale: number
  dispose(): void
}

// Shared by every spin jam stage (never disposed): poi and hoop toon colours batch with the cast.
const POI = toon(SUN)
const TRAIL = toon(SPIN_TRAIL)
const HOOP = toon(LAGOON)
const WAIST_HOOP = new THREE.TorusGeometry(0.3, 0.028, 5, 26)
const trailGeometry = (radius: number) => new THREE.TorusGeometry(radius, 0.03, 4, 14, TRAIL_ARC).rotateZ(-Math.PI / 2 - TRAIL_ARC)
const TRAIL_GEOMETRY = trailGeometry(0.3)
/** The outfit poi's ball hangs 0.18 under the palm (`engine/outfits.ts`): its trail arcs there. */
const OWN_TRAIL_GEOMETRY = trailGeometry(0.18)
const CHAIN_HOOP = new THREE.TorusGeometry(0.42, 0.035, 5, 30)
/** Club centred on its middle, body pointing +y (chibi local units). */
const CLUB = HAND.club.clone().rotateZ(Math.PI).translate(0, -0.17, 0)

function trail(geometry: THREE.BufferGeometry, parent: THREE.Object3D): THREE.Mesh {
  const m = new THREE.Mesh(geometry, TRAIL)
  m.name = 'poi-trail'
  parent.add(m)
  return m
}

/** Trails on the held copies of the wearer's own poi; null when it wears no poi. */
function ownTrails(c: Character): HeldGear['own'] {
  if (c.wear?.key !== 'poi') return null
  const node = (side: 'L' | 'R') => c.wear?.copies.find((k) => k.role === side)?.node
  const R = node('R')
  const L = node('L')
  if (!R || !L) return null
  const own = { R: trail(OWN_TRAIL_GEOMETRY, R), L: trail(OWN_TRAIL_GEOMETRY, L) }
  // The engine spins the right poi counter-clockwise (the arc as built), the left one clockwise.
  own.L.rotation.y = Math.PI
  return own
}

function heldGear(c: Character): HeldGear {
  const poiR = c.hold(new THREE.Mesh(HAND.poi, POI), 'R')
  const poiL = c.hold(new THREE.Mesh(HAND.poi, POI), 'L')
  // Same kind as the outfit poi (R17): named so the swap is readable in the graph.
  poiR.name = 'prop-poi'
  poiL.name = 'prop-poi'
  poiR.scale.setScalar(1.45)
  poiL.scale.setScalar(1.45)
  const hoop = new THREE.Mesh(WAIST_HOOP, HOOP)
  // The hoop takes the waist: a flamingo ring hides while it spins (R13).
  hoop.userData.slot = 'waist'
  c.body.add(hoop)
  return { poiR, poiL, trailR: trail(TRAIL_GEOMETRY, poiR), trailL: trail(TRAIL_GEOMETRY, poiL), hoop, own: ownTrails(c) }
}

function instanced(geometry: THREE.BufferGeometry, max: number, name: string): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geometry, toon(WHITE), max)
  m.name = name
  m.frustumCulled = false
  m.setColorAt(0, new THREE.Color(WHITE))
  return m
}

export function makeProps(root: THREE.Group, characters: readonly Character[], scale: number): Props {
  const clubs = instanced(CLUB, CLUB_MAX, 'spin-clubs')
  const balls = instanced(HAND.ball, BALL_MAX, 'spin-balls')
  const chainHoop = new THREE.Mesh(CHAIN_HOOP, HOOP)
  chainHoop.name = 'chain-hoop'
  chainHoop.rotation.y = 0.95
  root.add(clubs, balls, chainHoop)
  return {
    clubs,
    balls,
    chainHoop,
    held: characters.map(heldGear),
    clubScale: scale * 1.4,
    ballScale: scale * 1.8,
    dispose() {
      clubs.dispose()
      balls.dispose()
    },
  }
}

/** Shows the poi (with trails while spinning) and the waist hoop of one character. */
export function applyGear(c: Character, g: Gear, held: HeldGear): void {
  // A poi wearer never shows the scene's poi: its own hang in its hands instead (R17).
  const scenePoi = g.poi !== null && !held.own
  held.poiR.visible = scenePoi
  held.poiL.visible = scenePoi
  if (g.poi !== null) {
    held.poiR.rotation.z = g.poi - c.armR.rotation.z
    held.poiL.rotation.z = (g.poiL ?? -g.poi) - c.armL.rotation.z
  }
  // The trail follows the spin: +1 counter-clockwise (arc as built), -1 clockwise (turned round).
  const trail = g.poi !== null ? (g.trail ?? 0) : 0
  held.trailR.visible = trail !== 0
  held.trailL.visible = trail !== 0
  held.trailR.rotation.y = trail > 0 ? 0 : Math.PI
  held.trailL.rotation.y = trail > 0 ? Math.PI : 0
  held.hoop.visible = g.hoop !== null
  if (g.hoop) {
    const a = g.hoop.angle
    const k = 1 - g.hoop.drop
    held.hoop.position.set(Math.cos(a) * 0.05 * k, 0.02 - g.hoop.drop * 0.2, Math.sin(a) * 0.05)
    held.hoop.rotation.set(Math.PI / 2 + Math.sin(a) * 0.18 * k, 0, Math.cos(a) * 0.1 * k)
  }
}

/**
 * Poi and hoop solos are item moments: the worn poi spins, the totem is swung high (the engine poses
 * the arms over the scene's). Runs after `applyGear` and `markHands`, so busy hands are known.
 */
export function joinSolo(c: Character, g: Gear, held: HeldGear, time: number): void {
  const on = g.solo === true && c.itemMoment('solo', time)
  if (!held.own) return
  held.own.R.visible = on
  held.own.L.visible = on
}

/** A ball or a club in a hand (drawn at `handWorld`, outside the grips) makes that hand busy (R12). */
export function markHands(characters: readonly Character[], list: readonly Flyer[]): void {
  for (const fl of list) {
    for (const end of fl.b ? [fl.a, fl.b] : [fl.a]) if ('side' in end) characters[end.i].busyHands(end.side)
  }
}

const v = new THREE.Vector3()
const w = new THREE.Vector3()
const p = new THREE.Vector3()
const m4 = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e3 = new THREE.Euler()
const sc = new THREE.Vector3()
const colour = new THREE.Color()

function endPoint(characters: readonly Character[], end: End, out: THREE.Vector3): THREE.Vector3 {
  if ('side' in end) return characters[end.i].handWorld(end.side, out)
  if ('head' in end) return characters[end.head].headWorld(out).setY(out.y + 0.3)
  return out.set(end.x, end.y, end.z)
}

/** Roll of a resting club: held ones lean out towards where the holder faces (never over the face). */
function clubRest(characters: readonly Character[], end: End): number {
  if ('side' in end) {
    const yaw = characters[end.i].root.rotation.y
    const out = Math.abs(Math.sin(yaw)) > 0.3 ? Math.sign(Math.sin(yaw)) : end.side === 'R' ? 1 : -1
    return -out * 1.05
  }
  return 'head' in end ? 0 : Math.PI / 2
}

/** 1: the club's centre sits half a club from the grip (in a hand); 0: at the point itself. */
const clubLift = (end: End): number => ('side' in end ? 1 : 0)

/** Clubs and balls of this frame, after the characters are posed (hands are read from them). */
export function drawFlyers(P: Props, characters: readonly Character[], bounds: Bounds, list: readonly Flyer[]): void {
  let nc = 0
  let nb = 0
  for (const fl of list) {
    endPoint(characters, fl.a, v)
    if (fl.b) {
      endPoint(characters, fl.b, w)
      const mid = (v.y + w.y) / 2
      // Peak under the bars, counting the grip offset plus half a club for a spinning club.
      const h = Math.min(fl.h, bounds.ceiling((v.z + w.z) / 2) - (fl.kind === 'club' ? 0.85 : 0.3) - mid)
      arc(p, v, w, Math.max(0, h), fl.u)
    } else p.copy(v)
    if (fl.kind === 'club') {
      if (nc >= CLUB_MAX) continue
      // Rest pose at each end (lean in the hand, flat on the ground) blended along the flight, so a
      // throw starts and ends exactly where the held club was.
      const ra = clubRest(characters, fl.a)
      const rb = fl.b ? clubRest(characters, fl.b) : ra
      const u = fl.b ? fl.u : 0
      const lean = lerp(ra, rb, u)
      const off = lerp(clubLift(fl.a), fl.b ? clubLift(fl.b) : 0, u) * 0.17 * P.clubScale
      p.x += -Math.sin(lean) * off
      p.y += Math.cos(lean) * off
      if (!fl.b && !('side' in fl.a) && !('head' in fl.a)) p.y = 0.06
      q.setFromEuler(e3.set(0, 0, lean + fl.spin))
      P.clubs.setMatrixAt(nc, m4.compose(p, q, sc.setScalar(P.clubScale)))
      P.clubs.setColorAt(nc, colour.set(CLUB_COLOURS[fl.colour % CLUB_COLOURS.length]))
      nc++
    } else {
      if (nb >= BALL_MAX) continue
      if (!fl.b && 'side' in fl.a) p.y += 0.06
      P.balls.setMatrixAt(nb, m4.compose(p, q.identity(), sc.setScalar(P.ballScale)))
      P.balls.setColorAt(nb, colour.set(BALL_COLOURS[fl.colour % BALL_COLOURS.length]))
      nb++
    }
  }
  P.clubs.count = nc
  P.balls.count = nb
  P.clubs.visible = nc > 0
  P.balls.visible = nb > 0
  for (const m of [P.clubs, P.balls]) {
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }
}
