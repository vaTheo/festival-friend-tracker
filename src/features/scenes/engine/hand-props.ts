// One-draw hand props (006, spike shared/kit.ts), in chibi LOCAL units (hand ≈ 0.1, character ≈ 0.9
// tall), origin at the grip (palm), +y towards the shoulder: what is held sticks out along -y. Each
// is ONE shared geometry in ONE toon colour, so every copy of a kind batches into one draw. Thrown in
// world space, scale them by bounds.characterScale. Never dispose these geometries.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { G, toon } from './characters'

function part(geometry: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, rz = 0): THREE.BufferGeometry {
  const g = geometry.clone()
  g.deleteAttribute('uv')
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz))
  return g.applyMatrix4(m)
}

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)
  if (!g) throw new Error('hand prop parts do not merge')
  return g
}

const UNIT_BALL = new THREE.SphereGeometry(1, 10, 7)
const RING = new THREE.TorusGeometry(1, 0.04, 5, 28)

/** Shared hand-prop geometries (chibi local units, origin at the grip). */
export const HAND = {
  /** Juggling ball, radius 0.055, centred. */
  ball: G.ball,
  /** Juggling club 0.33 long: knob at the palm, body along -y. */
  club: merged([part(UNIT_BALL, 0, 0.03, 0, 0.018, 0.018, 0.018), part(G.cyl, 0, -0.03, 0, 0.012, 0.12, 0.012), part(UNIT_BALL, 0, -0.19, 0, 0.042, 0.11, 0.042)]),
  /** Poi: handle at the palm, string and weighted ball 0.3 along -y. */
  poi: merged([part(UNIT_BALL, 0, 0, 0, 0.02, 0.02, 0.02), part(G.cyl, 0, -0.14, 0, 0.006, 0.28, 0.006), part(UNIT_BALL, 0, -0.3, 0, 0.05, 0.05, 0.05)]),
  /** Hoop of radius 0.32 in the xy plane, gripped at its top: centre at (0, -0.32, 0). */
  hoop: part(RING, 0, -0.32, 0, 0.32, 0.32, 0.32),
  /** Cup (chai), 0.09 tall, centred on the palm. */
  cup: merged([part(G.cyl, 0, 0, 0, 0.042, 0.09, 0.042), part(G.torus, 0.05, 0, 0, 0.022, 0.022, 0.022)]),
  /** Djembe drum 0.24 tall, origin at its BASE (stand it on the ground or between knees). */
  drum: merged([part(G.cyl, 0, 0.17, 0, 0.09, 0.14, 0.09), part(G.cone, 0, 0.06, 0, 0.07, 0.12, 0.07, Math.PI), part(G.cyl, 0, 0.01, 0, 0.05, 0.02, 0.05)]),
  /** Frisbee: flat disc radius 0.09, lying in the xz plane, centred. */
  frisbee: merged([part(G.cyl, 0, 0, 0, 0.09, 0.014, 0.09), part(G.torus, 0, 0, 0, 0.088, 0.088, 0.06, Math.PI / 2)]),
  /** Backpack 0.2 tall: origin at its back face centre, pack along -z (add it to `body` at z ≈ -0.12). */
  backpack: merged([part(G.box, 0, 0, -0.05, 0.16, 0.2, 0.1), part(G.box, 0, 0.07, -0.1, 0.15, 0.07, 0.04), part(G.box, 0, -0.06, -0.11, 0.12, 0.06, 0.03)]),
} as const

type HandProp = keyof typeof HAND

/** One-draw prop of `kind` in one toon colour (a mesh of a shared geometry). */
export function handProp(kind: HandProp, colour: string): THREE.Mesh {
  const m = new THREE.Mesh(HAND[kind], toon(colour))
  m.name = `prop-${kind}`
  // A scene pack worn on the body hides the outfit's back item (007 research R13).
  if (kind === 'backpack') m.userData.slot = 'back'
  return m
}
export const ball = (colour: string) => handProp('ball', colour)
export const club = (colour: string) => handProp('club', colour)
export const poi = (colour: string) => handProp('poi', colour)
export const hoop = (colour: string) => handProp('hoop', colour)
export const cup = (colour: string) => handProp('cup', colour)
export const drum = (colour: string) => handProp('drum', colour)
export const frisbee = (colour: string) => handProp('frisbee', colour)
export const backpack = (colour: string) => handProp('backpack', colour)
