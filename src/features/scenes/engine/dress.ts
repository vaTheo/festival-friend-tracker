// The outfit pass (007, research R12-R16): after a scene posed its characters and the world matrices
// are current, `dress` decides where the worn item is this frame and poses its moving pieces. It
// reads only scene time, the pose just set and what the scene said (`busyHands`, `itemMoment`), and
// sets every transform it touches each frame, so poses stay pure in time (006 FR-014). Copies are
// only shown or hidden, never re-parented: the cast batch keeps its slots.
import * as THREE from 'three'
import type { ItemKey } from '@/domain/outfit'
import { fnv1a } from '@/domain/seed'
import { WATER_Y } from './background'
import { TOTEM_FOOT, type ItemCopy, type WornItem } from './outfits'
import type { Bounds, Character, HandPlace, ItemMoment, Side } from './scenario'

export interface DressContext {
  /** Scene time (s). */
  time: number
  /** Null before the first layout: no ceiling to fit under. */
  bounds: Bounds | null
  /** The stage has the lagoon: the flamingo ring floats on it. */
  water: boolean
  /** A frozen picture (reduced motion, still mode): every motion at amplitude 0, the neutral pose. */
  still?: boolean
}

/** Which item joins which moment (FR-010). */
const MOMENT_ITEMS: Record<ItemMoment, readonly ItemKey[]> = {
  music: ['didgeridoo'],
  solo: ['poi', 'totem'],
  lead: ['totem'],
  quiet: ['chai'],
}
/** Long items: slung on the back when set aside, so hidden face up, and stowed when the body is not upright. */
const LONG: readonly ItemKey[] = ['totem', 'didgeridoo']
/** Body up (world y of its up axis) under this: not upright (lying, toppled, bent far over). */
const UPRIGHT = 0.5
/** Body back (world y of its -z axis) under this: lying face up, the back against the ground. */
const FACE_UP = -0.6
/** Root this high (world): in the air (a lift, a jump), the wings open wide. */
const IN_AIR = 0.2
/** A ring this far under the water goes down with the body instead of floating detached (R14). */
const RING_FLOAT_DEPTH = 0.5
/** Tilts tried for a held long item under the ceiling, up to about 70° (R15). */
const TILTS = [0.35, 0.7, 1.0, 1.22] as const
/** Planted totem beside its character, root-local units (its right side, a little in front). */
const PLANT_AT = new THREE.Vector3(0.32, 0, 0.05)

// Scratch, the pass runs per character per frame: no allocation.
const v = new THREE.Vector3()
const w = new THREE.Vector3()
const q = new THREE.Quaternion()
const qa = new THREE.Quaternion()
const e = new THREE.Euler()
const m = new THREE.Matrix4()
const mi = new THREE.Matrix4()
const s = new THREE.Vector3()
const box = new THREE.Box3()
const extent = new THREE.Box3()

const phases = new WeakMap<Character, number>()

/** Per-person phase in [0, 2π): two wearers of one item never swing together. */
function phaseOf(c: Character): number {
  let phase = phases.get(c)
  if (phase === undefined) {
    phase = ((fnv1a(`person:${c.id}:wear`) % 6283) / 1000) % (Math.PI * 2)
    phases.set(c, phase)
  }
  return phase
}

function armOf(c: Character, side: Side): THREE.Group {
  return side === 'L' ? c.armL : c.armR
}

/** A visible scene prop (anything not an outfit item) in that hand's grip makes the hand busy by itself. */
function gripBusy(c: Character, side: Side): boolean {
  for (const child of armOf(c, side).children) {
    if (child.name !== `grip-${side}`) continue
    return child.children.some((prop) => prop.visible && prop.userData.outfit === undefined)
  }
  return false
}

function busy(c: Character, side: Side): boolean {
  return c.dressing[side] || gripBusy(c, side)
}

/** R12: a one-hand item in the left hand, else the right, else its socket; a two-hand item needs both. */
function handPlace(hands: number, leftBusy: boolean, rightBusy: boolean): HandPlace {
  if (hands === 2) return leftBusy || rightBusy ? 'socket' : 'both'
  return !leftBusy ? 'L' : !rightBusy ? 'R' : 'socket'
}

/** Where the item would play `kind` now, or null: no such move, or its hands are taken. */
export function momentHand(c: Character, worn: WornItem, kind: ItemMoment): HandPlace | null {
  if (!MOMENT_ITEMS[kind].includes(worn.key)) return null
  const place = handPlace(worn.hands, busy(c, 'L'), busy(c, 'R'))
  return place === 'socket' ? null : place
}

/** A sip every 6 s that lasts 1.2 s: 0 at rest, 1 with the cup at the lips. */
function sip(time: number, phase: number): number {
  const u = (((time + phase) % 6) + 6) % 6
  return u < 1.2 ? Math.sin((Math.PI * u) / 1.2) : 0
}

/** The arms of a moment, set right when the scene asks (the scene then skips its own arm pose). */
export function poseMoment(c: Character, kind: ItemMoment, hand: HandPlace, time: number): void {
  const phase = phaseOf(c)
  const side: Side = hand === 'R' ? 'R' : 'L'
  if (kind === 'music') {
    // Both hands on the tube, the body pulsing on the beat.
    c.armL.rotation.set(-0.95, 0, 0.3)
    c.armR.rotation.set(-0.95, 0, -0.3)
    c.body.scale.y *= 1 + 0.03 * Math.max(0, Math.sin(time * Math.PI * 4 + phase))
  } else if (kind === 'solo' && hand === 'both') {
    c.armsOut(0.75)
  } else if (kind === 'solo' || kind === 'lead') {
    c.armsUp(kind === 'lead' ? 0.95 : 1, side)
  } else {
    const k = sip(time, phase)
    const inward = side === 'L' ? 1 : -1
    armOf(c, side).rotation.set(-0.7 - 1.7 * k, 0, inward * 0.35 * k)
    c.head.rotation.x -= 0.2 * k
  }
}

/** World y of the body's up axis and of its back (-z) axis. */
function bodyAxes(c: Character): { up: number; back: number } {
  const el = c.body.matrixWorld.elements
  const up = el[5] / Math.hypot(el[4], el[5], el[6])
  const back = -el[9] / Math.hypot(el[8], el[9], el[10])
  return { up, back }
}

/** A visible scene prop on the body tagged for that slot (the arrival backpack: 'back'). */
function slotTaken(c: Character, slot: 'back' | 'waist'): boolean {
  return c.body.children.some((child) => child.visible && child.userData.slot === slot)
}

/** World box of the visible meshes under `node` (box corners, as the bar-band checks measure); scratch. */
function extentOf(node: THREE.Object3D): THREE.Box3 {
  extent.makeEmpty()
  node.traverseVisible((n) => {
    const mesh = n as THREE.Mesh
    if (!mesh.isMesh) return
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    extent.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld))
  })
  return extent
}

/**
 * How far (world y) the visible meshes under `node` rise over the ceiling; <= 0: under the bars. The ceiling
 * is linear in z (tilted orthographic camera), so the box's nearer or farther face bounds it: exact on
 * screen where the grip's depth alone was not (a top leaning back sits under a lower ceiling, T167).
 */
function overCeiling(node: THREE.Object3D, bounds: Bounds): number {
  node.updateMatrixWorld(true)
  const { min, max } = extentOf(node)
  return max.y - Math.min(bounds.ceiling(min.z), bounds.ceiling(max.z))
}

function home(copy: ItemCopy) {
  copy.node.position.copy(copy.home.position)
  copy.node.quaternion.copy(copy.home.quaternion)
  copy.node.scale.set(1, 1, 1)
  copy.node.visible = true
}

/** Sets `node`'s local transform so its world transform is `world` (its parent's matrix is current). */
function placeWorld(node: THREE.Object3D, world: THREE.Matrix4) {
  mi.copy(node.parent!.matrixWorld).invert().multiply(world)
  mi.decompose(node.position, node.quaternion, node.scale)
  node.updateMatrixWorld(true)
}

/** A held item upright in the body frame (it ignores the arm's swing), turned by `turn` around the body's z. */
function upright(copy: ItemCopy, c: Character, side: Side, turn: number) {
  qa.copy(armOf(c, side).quaternion).invert()
  copy.node.quaternion.copy(qa).multiply(q.setFromAxisAngle(v.set(0, 0, 1), turn))
}

const underCeiling = (node: THREE.Object3D, bounds: Bounds): boolean => overCeiling(node, bounds) <= 0

/** How far (world x) the visible meshes under `node` reach past a stage side; <= 0: inside (SC-005). */
function overSides(node: THREE.Object3D, bounds: Bounds): number {
  node.updateMatrixWorld(true)
  const { min, max } = extentOf(node)
  return Math.max(-bounds.width / 2 - min.x, max.x - bounds.width / 2)
}

/** Inside the stage's side edges (SC-005: an item never leaves the stage). */
const insideSides = (node: THREE.Object3D, bounds: Bounds): boolean => overSides(node, bounds) <= 0

function heldFits(node: THREE.Object3D, c: Character, bounds: Bounds): boolean {
  const { x } = c.root.position
  return underCeiling(node, bounds) && (x < bounds.left || x > bounds.right || insideSides(node, bounds))
}

/**
 * R15: a held long item tilts outwards under the ceiling, or inwards when outwards would leave the stage
 * (a wearer at an edge, T167); false when no tilt up to 70° fits. A wearer still walking in from off
 * stage is only held to the ceiling, so it keeps the item in hand.
 */
function fitsTilted(copy: ItemCopy, c: Character, side: Side, sway: number, bounds: Bounds): boolean {
  if (heldFits(copy.node, c, bounds)) return true
  const out = side === 'L' ? 1 : -1
  for (const way of [out, -out]) {
    for (const tilt of TILTS) {
      upright(copy, c, side, sway + way * tilt)
      if (heldFits(copy.node, c, bounds)) return true
    }
  }
  return false
}

function dressHands(c: Character, worn: WornItem, ctx: DressContext, amp: number) {
  const { time } = ctx
  const phase = phaseOf(c)
  const long = LONG.includes(worn.key)
  const { up, back } = bodyAxes(c)
  const state = c.dressing
  let place = state.momentHand ?? handPlace(worn.hands, busy(c, 'L'), busy(c, 'R'))
  if (long && up < UPRIGHT) place = 'socket'
  const playing = state.moment === 'music' && place !== 'socket'
  const planted = worn.key === 'totem' && place === 'socket' && state.plant
  let socket: ItemCopy | null = null
  let stowed = false
  for (const copy of worn.copies) {
    home(copy)
    if (copy.role === 'socket') {
      socket = copy
      continue
    }
    if (copy.role === 'play') {
      copy.node.visible = playing
      continue
    }
    const side: Side = copy.role === 'R' ? 'R' : 'L'
    copy.node.visible = !playing && (place === side || place === 'both')
    if (!copy.node.visible) continue
    if (worn.key === 'poi') {
      // Hanging from the hand in the body frame; a solo spins them round the hands, the two in turn.
      const spin = state.moment === 'solo' ? (side === 'L' ? -1 : 1) * (7 * time + phase) : amp * 0.35 * Math.sin(2.4 * time + phase + (side === 'L' ? 0 : Math.PI))
      upright(copy, c, side, spin)
      continue
    }
    const sway = worn.key === 'totem' ? (state.moment === 'solo' ? 0.5 * Math.sin(3 * time + phase) : state.moment === 'lead' ? 0 : amp * 0.05 * Math.sin(1.7 * time + phase)) : 0
    upright(copy, c, side, sway)
    if (long && ctx.bounds && !fitsTilted(copy, c, side, sway, ctx.bounds)) {
      copy.node.visible = false
      stowed = true
    }
  }
  if (!socket) return
  socket.node.visible = place === 'socket' || stowed
  if (planted) {
    // Standing on the ground beside the seated character, upright, facing as it does.
    c.root.localToWorld(v.copy(PLANT_AT))
    v.y = TOTEM_FOOT * c.root.scale.y
    q.setFromEuler(e.set(0, c.root.rotation.y, 0))
    placeWorld(socket.node, m.compose(v, q, s.setScalar(c.root.scale.y)))
  } else if (long && back < FACE_UP) {
    socket.node.visible = false
  } else if (long && socket.node.visible && ctx.bounds && !insideSides(socket.node, ctx.bounds)) {
    // Slung the other way across the back when its end would poke past a stage side (SC-005, T167).
    socket.node.position.x = -socket.home.position.x
    socket.node.quaternion.copy(socket.home.quaternion).invert()
  }
}

function dressHead(c: Character, worn: WornItem, ctx: DressContext, amp: number) {
  const { time } = ctx
  const phase = phaseOf(c)
  const copy = worn.copies[0]
  home(copy)
  const node = copy.node
  if (worn.key === 'elf-hat') {
    // The tip swings and lags behind the head's tilt.
    node.children[0].rotation.z = amp * (0.25 * Math.sin(3.1 * time + phase) - 0.8 * c.head.rotation.z)
  } else if (worn.key === 'alien-antennae') {
    node.scale.y = 1 + amp * 0.08 * Math.sin(9 * time + phase)
    node.quaternion.multiply(q.setFromAxisAngle(v.set(0, 0, 1), amp * 0.08 * Math.sin(4.5 * time + phase)))
  } else if (worn.key === 'star-beanie') {
    // The star points rock a little on the beanie top, lagging the head's tilt (015 FR-004).
    // Back to full size every frame: `squash` below shrinks from the current scale.
    node.children[0].scale.setScalar(1)
    node.children[0].rotation.set(amp * 0.05 * Math.sin(2.3 * time + phase), 0, amp * (0.12 * Math.sin(3.4 * time + phase) - 0.4 * c.head.rotation.z))
  }
  const bounds = ctx.bounds
  if (!bounds) return
  let over = overCeiling(node, bounds)
  if (worn.key === 'star-beanie') {
    // 015: the long star points shrink first (all axes: still a star, not a flat fan), so the beanie keeps
    // its shape: under the bars, then inside the stage sides (they reach far out).
    const tips = node.children[0]
    if (over > 0) over = squash(tips, node, bounds, overCeiling, over, true) ?? 0
    const out = overSides(node, bounds)
    if (out > 0) squash(tips, node, bounds, overSides, out, true)
  }
  if (over <= 0) return
  // R15: squash in y; with no room even flat, the item hides.
  if (squash(node, node, bounds, overCeiling, over, false) !== null) node.visible = false
}

/**
 * Scales `target` in y (or on all axes) so `over(whole)` drops to 0, given its value `full` at the current
 * scale. The overshoot is a max of lines in the scale (convex), so the chord from flat to the current size
 * gives a scale that fits. Returns null when it fits; else the overshoot left with `target` flat.
 * Module functions only, no closure: it runs every frame for each head-item wearer.
 */
function squash(target: THREE.Object3D, whole: THREE.Object3D, bounds: Bounds, over: (n: THREE.Object3D, b: Bounds) => number, full: number, uniform: boolean): number | null {
  const size = target.scale.y
  scaleTo(target, 1e-3, uniform)
  const flat = over(whole, bounds)
  if (flat >= 0) return flat
  scaleTo(target, size * Math.min(1, -flat / (full - flat)), uniform)
  return null
}

function scaleTo(target: THREE.Object3D, k: number, uniform: boolean) {
  if (uniform) target.scale.setScalar(k)
  else target.scale.y = k
}

function dressBack(c: Character, worn: WornItem, ctx: DressContext, amp: number) {
  const copy = worn.copies[0]
  home(copy)
  if (slotTaken(c, 'back')) {
    copy.node.visible = false
    return
  }
  const faceUp = bodyAxes(c).back < FACE_UP
  const phase = phaseOf(c)
  if (worn.key === 'unicorn-backpack') {
    copy.node.visible = !faceUp
    // The head rocks on its flap (011 FR-005): side to side, nodding a little; upright in still mode.
    const t = 2.4 * ctx.time + phase
    copy.node.children[0].rotation.set(amp * 0.08 * Math.sin(1.3 * t), 0, amp * 0.14 * Math.sin(t))
    return
  }
  if (faceUp) copy.node.scale.x = 0.35
  else if (c.root.position.y > IN_AIR) copy.node.scale.x = 1 + amp * (0.1 + 0.12 * Math.cos(10 * ctx.time + phase))
  else copy.node.scale.x = 1 + amp * (-0.25 + 0.25 * Math.cos(6 * ctx.time + phase))
}

/** R14: around the waist, level in the world (yaw only), floating on the water when the waist is under it. */
function dressWaist(c: Character, worn: WornItem, ctx: DressContext, amp: number) {
  const copy = worn.copies[0]
  home(copy)
  if (slotTaken(c, 'waist')) {
    copy.node.visible = false
    return
  }
  c.body.localToWorld(w.copy(copy.home.position))
  if (ctx.water && w.y < WATER_Y && w.y > WATER_Y - RING_FLOAT_DEPTH) w.y = WATER_Y
  q.setFromEuler(e.set(amp * 0.06 * Math.sin(2 * ctx.time + phaseOf(c)), c.root.rotation.y, 0, 'YXZ'))
  placeWorld(copy.node, m.compose(w, q, s.setScalar(c.root.scale.y)))
}

/** Dresses `c` for this frame; its world matrices must be current, and the item's are on return. */
export function dress(c: Character, ctx: DressContext): void {
  const worn = c.wear
  if (!worn || !c.root.visible) return
  const amp = ctx.still ? 0 : 1
  switch (worn.place) {
    case 'hand':
    case 'hands':
      dressHands(c, worn, ctx, amp)
      break
    case 'head':
    case 'face':
      dressHead(c, worn, ctx, amp)
      break
    case 'back':
      dressBack(c, worn, ctx, amp)
      break
    case 'waist':
      dressWaist(c, worn, ctx, amp)
      break
    case 'wrists':
      break
  }
  for (const copy of worn.copies) copy.node.updateMatrixWorld(true)
}
