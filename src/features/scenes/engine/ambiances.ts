// Shared "before" and "after" acts (006 T123, FR-024, scenes.md "The scene follows the calendar"),
// built instead of a scene's own acts outside the festival's dates, in its decor through its spot list
// (`Scenario.ambianceSpots`). Before: the friends walk in with backpacks, drop them, pitch small
// tents in pairs, wave, then sit and chat; at the loop's end they strike camp and walk off, to arrive
// again. After: they sleep in a pile with floating "z". Every pose is a pure function of (time, cast,
// change, clicks, bounds) like the scenes' (FR-014); a cast change moves everyone to the new layout.
import * as THREE from 'three'
import { SAND } from '@/domain/golden-hour'
import { bump, clamp, easeInOut, lerp, lerpAngle, seg, wrap, yawTo, type Spot, type TimedClick } from '@/domain/motion'
import type { PeopleChange } from '@/domain/scene-people'
import { pick, type Rng } from '@/domain/seed'
import { handProp } from './hand-props'
import { EXIT_MARGIN, goodbye, STRIDE } from './kit'
import { mark } from './marks'
import { camSide, type AmbianceSpots, type Bounds, type Character, type ScenarioContext, type Stage } from './scenario'
import { domeTent, QUIET_CLOTH } from './scenery'

/** Seconds of one "before" loop: arrive, pitch, wave, chat, strike camp, walk off. */
export const BEFORE_LOOP = 30
/** Loop seconds when every camper stands or sits at its spot by a pitched tent. */
export const SETTLED = { from: 9, to: 23 } as const
/** Seconds a backpack topple lasts (click before the festival). */
export const TOPPLE_S = 2.4
/** Seconds a sleeper takes to sit up, yawn and flop back (click after the festival). */
export const YAWN_S = 2.6
/** Acts that use one hand (007 FR-011): the hand item moves to the other (scenes.md lists them). */
export const ONE_HAND_ACTS = ['hammer'] as const

// The "before" loop (seconds): arrivals spread over STAGGER_S, walks clamped to WALK_MIN..WALK_MAX.
const STAGGER_S = 1.6
const WALK_V = 2.4
const WALK_MIN = 1.2
const WALK_MAX = 3.4
const DROP_S = 0.6
const PITCH_S = 2.6
const WAVE_S = 2.2
const STRIKE_AT = 23.5
const STRIKE_S = 1
const PICKUP_S = 0.6
const LEAVE_STAGGER_S = 0.8
/** A cast change: stayers move to the new layout, newcomers walk in then settle, leavers get up first. */
const MOVE_S = 1.2
const JOIN_S = 3.2
const SETTLE_S = 0.6
const GET_UP_S = 0.5
// Tents (scale of the scenery dome tent) and campers: two per tent, one at each side.
const TENT_SCALE = 0.95
const TENT_GAP = 1.7
const PAIR_DX = 0.55
const PERSON_DZ = 0.2
// The pile (013): spoons. Everyone lies the same way, pressed together, each one a little behind and
// towards the heads, so the faces make a staircase (the camera barely tilts: depth alone hides a
// face). Friends who do not fit lie with their head on the front one's legs, or doze sitting behind.
// Sizes are in bodies (character heights).
/** Head centre from a lying sleeper's body middle, and from its feet. */
const HEAD_FROM_MID = 0.24
const HEAD_REACH = 0.74
/** Step between two spoons' heads: a face width and a little air. */
const SPOON_STEP = 0.47
/** Depth between two spoons, and the most the whole row may take. */
const SPOON_DZ = 0.06
const SPOON_DEPTH = 0.45
/** A sleeper on the front one's legs: its slot's head that far past the front face, lying flat. Its
 * head end is raised by this pitch (radians) about its feet, which stay on the ground: its head lands
 * on the front one's lap (thighs and hips). A lift of the whole body left its legs in the air (owner). */
const ON_LEGS_REACH = 0.42
const ON_LEGS_PITCH = 0.56
/** A sitter's middle stays this far past an on-legs face, towards the heads' side. */
const ON_LEGS_CLEAR = 0.62
/** Sitters doze behind the spoons, these far apart (widest that fits first) and this far back; a sitter's head top over its seat. */
const SIT_STEPS = [0.6, 0.5, 0.4]
const SIT_BACK = 0.25
/** The sitters' row sits this far from the spoons' middles towards their feet: the feet, not the faces, stay on the ground strip. */
const SIT_TOWARDS_FEET = 0.25
const SIT_TOP = 0.9
/** Sitters turn this far (radians) towards a neighbour, in turn. */
const SIT_TURN = 0.3
const LYING_TOP = 0.37
const FACE_OUT = 0.3
/** Headroom kept for the tallest worn items (007) by a sleeper sitting up in a yawn. */
const ITEM_ROOM = 0.25
/** Hip height of a chibi in its own units: a sleeper sits up around it. */
const HIP = 0.2
const Z_MARKS = 3
const Z_PERIOD = 2.4

type Ground = AmbianceSpots['ground']

/** A sleeper's place in the pile: body middle (x, z) lying flat, head end raised by `pitch`, head side (-1 left); a sitter turns towards `dir`. */
export interface PileSlot extends Spot {
  pitch: number
  dir: -1 | 1
  sit: boolean
}

/** Tent spots on `ground`, two campers each: up to three staggered rows, at most TENT_GAP apart. */
export function tentSpots(ground: Ground, count: number): Spot[] {
  const lo = Math.min(ground.x0 + PAIR_DX, (ground.x0 + ground.x1) / 2)
  const span = Math.max(0, ground.x1 - PAIR_DX - lo)
  const depth = ground.front - ground.back - PERSON_DZ
  const fit = Math.floor(span / TENT_GAP) + 1
  const rows = Math.max(1, Math.min(depth >= 0.8 ? 3 : depth >= 0.35 ? 2 : 1, Math.ceil(count / fit)))
  const back = ground.back
  const front = Math.max(back, ground.front - PERSON_DZ)
  return Array.from({ length: count }, (_, k) => {
    const row = k % rows
    const inRow = Math.ceil((count - row) / rows)
    const j = Math.floor(k / rows)
    const gap = inRow > 1 ? Math.min(TENT_GAP, span / (inRow - 1 + (rows > 1 ? 0.5 : 0))) : 0
    const stagger = rows > 1 && row % 2 === 1 ? gap / 2 : 0
    const width = (inRow - 1) * gap + (rows > 1 ? gap / 2 : 0)
    const x = lo + (span - width) / 2 + j * gap + stagger
    return { x, z: rows > 1 ? lerp(back, front, row / (rows - 1)) : (back + front) / 2 }
  })
}

/**
 * The sleep pile of `n` around `pile` on `ground`, under `room` (height free above the ground), heads
 * towards `head`: spoons on the ground, one lying on the front one's legs, sitters behind.
 * Every face stays seen and everyone rests on the ground or on someone (owner, 013).
 */
export function pileSlots(ground: Ground, pile: Spot, n: number, body = 1.4, room = Infinity, half = Infinity, head: -1 | 1 = -1): PileSlot[] {
  const found = fittedPile(ground, pile, n, body, room, half, head)
  if (found) return found
  // Nothing keeps everyone seen (a small stage): a third doze sitting behind (their faces stay above),
  // the rest as spoons, all squeezed onto the stage; faces overlap (owner: fine there).
  const depth = Math.max(0, ground.front - ground.back)
  const sitters = n >= 3 && SIT_TOP * body <= room ? Math.ceil(n / 3) : 0
  const shape = pileShape(n - sitters, 0, sitters, body, clamp(pile.z + depth / 4, ground.back, ground.front), depth, head, ground, SIT_STEPS[SIT_STEPS.length - 1])
  return squeezed(shape, feasible(shape, ground, half, body), ground, half, body, pile.x)
}

/** The pile of `n` that keeps every face seen and everyone resting on something, or null when none fits. */
function fittedPile(ground: Ground, pile: Spot, n: number, body: number, room: number, half: number, head: -1 | 1): PileSlot[] | null {
  const depth = Math.max(0, ground.front - ground.back)
  const front = clamp(pile.z + depth / 4, ground.back, ground.front)
  const wanted = n >= 3 ? Math.ceil(n / 4) : 0
  const sitRoom = SIT_TOP * body <= room
  // Sitters: the wanted share first, more if the spoons are full, fewer as a last resort.
  const sitterCounts = [...Array.from({ length: n - wanted + 1 }, (_, k) => wanted + k), ...Array.from({ length: wanted }, (_, k) => wanted - 1 - k)]
  for (const sitters of sitRoom ? sitterCounts : [0]) {
    const lying = n - sitters
    // One friend at most lies on the front one's legs: a second would lie past its feet, on nothing.
    for (const onLegs of lying > 2 ? [1, 0] : [0]) {
      // Sitters spread out when the stage allows (room for hats between them), closer on small stages.
      for (const step of SIT_STEPS) {
        const shape = pileShape(lying - onLegs, onLegs, sitters, body, front, depth, head, ground, step)
        const span = feasible(shape, ground, half, body)
        if (span.lo <= span.hi) return placed(shape, clamp(pile.x, span.lo, span.hi))
      }
    }
  }
  return null
}

interface Interval {
  lo: number
  hi: number
}

const placed = (slots: PileSlot[], cx: number) => slots.map((s) => ({ ...s, x: s.x + cx }))

/**
 * Slots around x = 0 (the front face): `spoons` lying, `onLegs` (0 or 1) lying on the front one's legs, `sitters`
 * dozing behind the spoons.
 */
function pileShape(spoons: number, onLegs: number, sitters: number, body: number, at: number, depth: number, head: -1 | 1, ground: Ground, sitStep: number): PileSlot[] {
  const slots: PileSlot[] = []
  // With sitters, the spoons leave SIT_BACK of the ground's depth for their row (never inside a body).
  const spoonDepth = Math.max(0, Math.min(depth - (sitters > 0 ? SIT_BACK * body : 0), SPOON_DEPTH * body))
  const dz = spoons > 1 ? Math.min(SPOON_DZ * body, spoonDepth / (spoons - 1)) : 0
  // The whole pile (spoons, then the sitters' row) stays on the ground strip in depth.
  const deep = (spoons - 1) * dz + (sitters > 0 ? SIT_BACK * body : 0)
  const front = clamp(at, Math.min(ground.front, ground.back + deep), ground.front)
  const back = ground.back
  for (let k = 0; k < spoons; k++) {
    const face = head * k * SPOON_STEP * body
    slots.push({ x: face - head * HEAD_FROM_MID * body, z: front - k * dz, pitch: 0, dir: head, sit: false })
  }
  // On the legs: a head past the front face on the feet side, lying the same way, feet on the ground,
  // head end raised onto the front one's lap.
  if (onLegs > 0) {
    const face = -head * ON_LEGS_REACH * body
    slots.push({ x: face - head * HEAD_FROM_MID * body, z: front, pitch: ON_LEGS_PITCH, dir: head, sit: false })
  }
  // Sitters behind the lying bodies (on the ground strip; their faces show above the pile), turned a
  // little in turn.
  const rowZ = Math.max(back, front - (spoons - 1) * dz - SIT_BACK * body)
  const middle = spoons > 0 ? slots.slice(0, spoons).reduce((sum, t) => sum + t.x, 0) / spoons - head * SIT_TOWARDS_FEET * body : 0
  // Never behind the ones lying on the legs: their raised faces would hide a sitter's. The row moves
  // to the heads' side of the nearest one's face (ON_LEGS_CLEAR past it).
  const step = sitStep * body
  let start = middle - ((sitters - 1) / 2) * step
  if (onLegs > 0) {
    const clear = -head * (ON_LEGS_REACH - ON_LEGS_CLEAR) * body
    start = head === 1 ? Math.max(start, clear) : Math.min(start, clear - (sitters - 1) * step)
  }
  for (let k = 0; k < sitters; k++) slots.push({ x: start + k * step, z: rowZ, pitch: 0, dir: k % 2 === 0 ? 1 : -1, sit: true })
  return slots
}

/** The pile middles that keep every foot on `ground` and every head within `half` of the stage middle and near `ground`. */
function feasible(slots: readonly PileSlot[], ground: Ground, half: number, body: number): Interval {
  let lo = -Infinity
  let hi = Infinity
  for (const s of slots) {
    const feet = s.sit ? s.x : s.x - (s.dir * body) / 2
    const face = s.sit ? s.x : feet + s.dir * HEAD_REACH * body
    // Faces may pass the clear strip by FACE_OUT only: further, the scene's decor would hide them.
    lo = Math.max(lo, ground.x0 - feet, -half - face, ground.x0 - FACE_OUT * body - face)
    hi = Math.min(hi, ground.x1 - feet, half - face, ground.x1 + FACE_OUT * body - face)
  }
  return { lo, hi }
}

/** The fallback: the pile squeezed closer until it fits the stage (faces overlap: owner OK there), never one spot twice. */
function squeezed(slots: PileSlot[], span: Interval, ground: Ground, half: number, body: number, at: number): PileSlot[] {
  if (span.lo <= span.hi) return placed(slots, clamp(at, span.lo, span.hi))
  // Down to 2 % of the spacing: still never one spot twice (each step keeps them apart).
  for (let k = 0.9; k > 0.02; k *= 0.8) {
    const tight = slots.map((s) => ({ ...s, x: slots[0].x + (s.x - slots[0].x) * k }))
    const sp = feasible(tight, ground, half, body)
    if (sp.lo <= sp.hi) return placed(tight, clamp(at, sp.lo, sp.hi))
  }
  return placed(slots, (span.lo + span.hi) / 2)
}

/** Everything a pose sets; numbers blend across a cast change, flags come from the newer pose. */
interface Pose {
  x: number
  z: number
  /** Lift above the ground (a hop). */
  y: number
  yaw: number
  /** Head end raised (radians) about the feet when lying: a sleeper on the front one's legs. */
  pitch: number
  visible: boolean
  stride: number
  walk: number
  sit: number
  lie: number
  crouch: number
  bow: number
  hammer: number
  wave: number
  chat: number
  /** Backpack on the back / on the ground by the camper's spot. */
  worn: boolean
  dropped: boolean
}

const STILL: Pose = { x: 0, z: 0, y: 0, yaw: 0, pitch: 0, visible: true, stride: 0, walk: 0, sit: 0, lie: 0, crouch: 0, bow: 0, hammer: 0, wave: 0, chat: 0, worn: false, dropped: false }
const NUMBERS = ['x', 'z', 'y', 'pitch', 'sit', 'lie', 'crouch', 'bow', 'hammer', 'wave', 'chat'] as const

function blend(a: Pose, b: Pose, k: number): Pose {
  const out = { ...b, yaw: lerpAngle(a.yaw, b.yaw, k) }
  for (const key of NUMBERS) out[key] = lerp(a[key], b[key], k)
  return out
}

/** A walk from `from` to `to` at progress k, facing the way (blended towards the camera). */
function walking(from: Spot, to: Spot, k: number, base: Partial<Pose> = {}): Pose {
  const d = Math.hypot(to.x - from.x, to.z - from.z)
  return { ...STILL, ...base, x: lerp(from.x, to.x, k), z: lerp(from.z, to.z, k), yaw: yawTo(from, to, 0.25), stride: k * d * STRIDE, walk: 1 }
}

/** One camper of the "before" act in one layout. */
interface Camper {
  spot: Spot
  tent: Spot
  /** Side of its tent it stands on: its pack lies further out. */
  side: -1 | 1
  partner: Spot | null
  enter: Spot
  exit: Spot
  arriveAt: number
  walkIn: number
  leaveAt: number
  walkOut: number
  /** When its tent starts going up (the first of the pair to drop its pack). */
  tentAt: number
}

interface Camp {
  campers: Map<string, Camper>
  tents: { spot: Spot; at: number }[]
}

const walkTime = (a: Spot, b: Spot, v: number) => clamp(Math.hypot(b.x - a.x, b.z - a.z) / v, WALK_MIN, WALK_MAX)

function camp(ids: readonly string[], ground: Ground, b: Bounds, from: -1 | 1, rng: (label: string) => Rng): Camp {
  const spots = tentSpots(ground, Math.ceil(ids.length / 2))
  const campers = new Map<string, Camper>()
  ids.forEach((id, i) => {
    const tent = spots[Math.floor(i / 2)]
    const side = i % 2 === 0 ? -1 : 1
    const spot = { x: clamp(tent.x + side * PAIR_DX, ground.x0, ground.x1), z: tent.z + PERSON_DZ }
    const mate = i % 2 === 0 ? i + 1 : i - 1
    const enter = { x: from * (b.width / 2 + EXIT_MARGIN), z: spot.z }
    const exit = { x: -from * (b.width / 2 + EXIT_MARGIN), z: spot.z }
    const arriveAt = STAGGER_S * rng(`arrive:${id}`)()
    const walkIn = walkTime(enter, spot, WALK_V)
    campers.set(id, {
      spot,
      tent,
      side,
      partner: mate < ids.length ? { x: tent.x - side * PAIR_DX, z: spot.z } : null,
      enter,
      exit,
      arriveAt,
      walkIn,
      leaveAt: STRIKE_AT + STRIKE_S + PICKUP_S + LEAVE_STAGGER_S * rng(`leave:${id}`)(),
      walkOut: walkTime(spot, exit, WALK_V),
      tentAt: arriveAt + walkIn + DROP_S,
    })
  })
  const tents = spots.map((spot, k) => ({ spot, at: Math.min(...ids.slice(2 * k, 2 * k + 2).map((id) => campers.get(id)?.tentAt ?? Infinity)) }))
  for (const [id, c] of campers) c.tentAt = tents[Math.floor(ids.indexOf(id) / 2)].at
  return { campers, tents }
}

/** Height of a tent pitched at `at` (0: packed away), at loop time u. */
function tentHeight(u: number, at: number): number {
  if (u < at || u >= STRIKE_AT + STRIKE_S) return 0
  if (u >= STRIKE_AT) return 0.1 + 0.9 * (1 - easeInOut(seg(STRIKE_AT, STRIKE_AT + STRIKE_S, u)))
  const k = seg(at, at + PITCH_S, u)
  // Poles go in with a wobble: a little overshoot before it stands.
  return 0.1 + 0.9 * (easeInOut(k) + 0.15 * Math.sin(Math.PI * k) * k)
}

function camperPose(c: Camper, time: number): Pose {
  const u = wrap(time, BEFORE_LOOP)
  const arrived = c.arriveAt + c.walkIn
  const dropEnd = arrived + DROP_S
  const tentDone = c.tentAt + PITCH_S
  const waveAt = Math.max(dropEnd, tentDone)
  const idleAt = waveAt + WAVE_S
  const atTent = yawTo(c.spot, c.tent, 0.3)
  const chatting = c.partner ? yawTo(c.spot, c.partner, 0.45) : 0
  const at: Pose = { ...STILL, x: c.spot.x, z: c.spot.z, dropped: true }
  if (u < c.arriveAt) return { ...STILL, x: c.enter.x, z: c.enter.z, visible: false, worn: true }
  if (u < arrived) return walking(c.enter, c.spot, (u - c.arriveAt) / c.walkIn, { worn: true })
  if (u < dropEnd) {
    const worn = u < arrived + DROP_S / 2
    return { ...at, yaw: lerpAngle(yawTo(c.enter, c.spot, 0.25), atTent, seg(arrived, arrived + 0.3, u)), bow: bump(arrived, dropEnd, u), worn, dropped: !worn }
  }
  if (u < waveAt) return { ...at, yaw: atTent, crouch: seg(dropEnd, dropEnd + 0.25, u) * (1 - seg(waveAt - 0.25, waveAt, u)), hammer: 1 }
  if (u < idleAt) return { ...at, yaw: lerpAngle(atTent, 0, seg(waveAt, waveAt + 0.3, u)), wave: 1, y: 0.12 * bump(waveAt, waveAt + 0.45, u) }
  if (u < STRIKE_AT) {
    const sit = seg(idleAt, idleAt + 0.5, u) * (1 - seg(STRIKE_AT - 0.4, STRIKE_AT, u))
    return { ...at, yaw: lerpAngle(0, chatting, seg(idleAt, idleAt + 0.5, u) * (1 - seg(STRIKE_AT - 0.4, STRIKE_AT, u))), sit, chat: 1 }
  }
  const packed = STRIKE_AT + STRIKE_S
  if (u < packed) return { ...at, yaw: lerpAngle(0, atTent, seg(STRIKE_AT, STRIKE_AT + 0.3, u)), crouch: bump(STRIKE_AT, packed, u), hammer: 0.4 * bump(STRIKE_AT, packed, u) }
  if (u < c.leaveAt) {
    const worn = u >= packed + PICKUP_S / 2
    return { ...at, yaw: lerpAngle(atTent, 0, seg(packed, packed + 0.3, u)), bow: bump(packed, packed + PICKUP_S, u), worn, dropped: !worn }
  }
  if (u < c.leaveAt + c.walkOut) return walking(c.spot, c.exit, (u - c.leaveAt) / c.walkOut, { worn: true })
  return { ...STILL, x: c.exit.x, z: c.exit.z, visible: false, worn: true }
}

/** One sleeper of the "after" act in one layout: lying feet at (x, z) towards `dir`, or sitting turned towards `dir`. */
function sleeperPose(slot: PileSlot, body: number): Pose {
  if (slot.sit) return { ...STILL, x: slot.x, z: slot.z, yaw: slot.dir * SIT_TURN, sit: 1 }
  return { ...STILL, x: slot.x - (slot.dir * body) / 2, z: slot.z, yaw: (-slot.dir * Math.PI) / 2, lie: 1, pitch: slot.pitch }
}

/** Legs, root height and pitch for sitting, crouching, lying (flat or head end raised) and a lift. */
function bend(c: Character, p: Pose, S: number) {
  const legs = (-Math.PI / 2) * p.sit - 0.7 * p.crouch
  c.legL.rotation.x += legs
  c.legR.rotation.x += legs
  // Lying, the back is on the ground (0.13); a raised head end lowers the feet so they stay on it.
  c.root.position.y += -0.15 * S * p.sit - 0.08 * S * p.crouch + (0.13 - 0.17 * Math.sin(p.pitch)) * S * p.lie + p.y
  c.shadow.position.y += 0.15 * p.sit + 0.08 * p.crouch
  c.lean(0.45 * p.crouch + 0.5 * p.bow)
  if (p.lie > 0) c.root.rotation.x = (-Math.PI / 2 + p.pitch) * p.lie
  if (p.lie > 0.3 || p.y > 0.05) c.shadow.visible = false
}

function apply(c: Character, p: Pose, time: number, phase: number, S: number) {
  c.place(p.x, p.z).face(p.yaw)
  c.root.visible = p.visible
  if (p.walk > 0) c.walk(p.stride, p.walk)
  bend(c, p, S)
  const side = camSide(p.yaw)
  if (p.hammer > 0) c.armsUp((0.25 + 0.45 * Math.abs(Math.sin(time * 9 + phase))) * p.hammer, side).busyHands(side)
  if (p.wave > 0.5) c.wave(time, side)
  if (p.chat > 0) c.head.rotation.x += 0.1 * p.chat * Math.max(0, Math.sin(time * 2.3 + phase * 3))
}

/** Largest value of the reaction curve `f` over the clicks on `id` still playing: a click mid-reaction never snaps. */
function reaction(clicks: readonly TimedClick[], id: string, time: number, duration: number, f: (s: number) => number): number {
  let v = 0
  for (const click of clicks) if (click.id === id && time >= click.time && time - click.time < duration) v = Math.max(v, f(time - click.time))
  return v
}

const toppleCurve = (s: number) => easeInOut(seg(0, 0.5, s)) * (1 - easeInOut(seg(1.6, 2.2, s)))
const staggerCurve = (s: number) => bump(0, 0.9, s)
const sitUpCurve = (s: number) => easeInOut(seg(0, 0.45, s)) * (1 - easeInOut(seg(1.9, 2.4, s)))
const yawnCurve = (s: number) => bump(0.35, 2, s)

/** The backpack's weight: settled, it tips its wearer onto its back, legs kicking; walking, a stagger. */
function topple(c: Character, p: Pose, clicks: readonly TimedClick[], time: number): boolean {
  if (p.walk > 0) {
    const k = reaction(clicks, c.id, time, 0.9, staggerCurve)
    if (k > 0) {
      c.lean(-0.5 * k)
      c.armsOut(0.8 * k)
      c.armL.rotation.x = Math.sin(time * 16) * 0.8 * k
      c.armR.rotation.x = -Math.sin(time * 16) * 0.8 * k
    }
    return false
  }
  const k = reaction(clicks, c.id, time, TOPPLE_S, toppleCurve)
  if (k === 0) return false
  c.root.rotation.x = -1.25 * k
  const kick = Math.sin(time * 14) * 0.35 * k
  c.legL.rotation.x += -0.6 * k + kick
  c.legR.rotation.x += -0.6 * k - kick
  c.armsOut(0.7 * k)
  c.armL.rotation.x = kick
  c.armR.rotation.x = -kick
  return true
}

/** A click wakes a sleeper: it sits up around its hips, stretches its arms in a yawn and flops back. */
function yawn(c: Character, p: Pose, clicks: readonly TimedClick[], time: number, S: number, most = 1): Pose {
  const k = reaction(clicks, c.id, time, YAWN_S, sitUpCurve) * p.lie * most
  if (k === 0) return p
  const head = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) }
  return { ...p, x: p.x + head.x * HIP * S * k, z: p.z + head.z * HIP * S * k, lie: p.lie - k, sit: p.sit + k, yaw: p.yaw * (1 - 0.35 * k) }
}

/** The scene's ground inside the feet range, widened (still on stage) to hold one sleeper lying across. */
function roomy(g: Ground, b: Bounds, body: number): Ground {
  const need = Math.min(body + 0.1, b.right - b.left)
  const x0 = Math.max(g.x0, b.left)
  const x1 = Math.min(g.x1, b.right)
  if (x1 - x0 >= need) return { ...g, x0, x1 }
  const lo = clamp((x0 + x1) / 2 - need / 2, b.left, b.right - need)
  return { ...g, x0: lo, x1: lo + need }
}

interface Act {
  pose(id: string, time: number, previous: boolean): Pose
}

function stagePose(act: Act, change: PeopleChange | null, id: string, time: number, b: Bounds, from: -1 | 1): Pose {
  const now = act.pose(id, time, false)
  if (!change) return now
  const s = time - change.at
  if (change.previous.includes(id)) return blend(act.pose(id, time, true), now, easeInOut(clamp(s / MOVE_S)))
  // A newcomer walks in from the side to where the act will want it, then settles into the act.
  const target = act.pose(id, change.at + JOIN_S, false)
  const enter = { x: from * (b.width / 2 + EXIT_MARGIN), z: target.z }
  const walkS = clamp(Math.hypot(target.x - enter.x, target.z - enter.z) / WALK_V, 1, JOIN_S - SETTLE_S)
  if (s < 0) return { ...STILL, x: enter.x, z: enter.z, visible: false, worn: true }
  if (s < walkS) return walking(enter, target, s / walkS, { worn: now.worn || now.dropped })
  const standing = { ...STILL, x: target.x, z: target.z, yaw: yawTo(enter, target, 0.25), worn: now.worn || now.dropped }
  return s < JOIN_S ? blend(standing, now, easeInOut(seg(walkS, JOIN_S, s))) : now
}

/** The "before" or "after" act of `ctx` in its scene's decor (`spots`), built instead of the scene's own. */
export function ambianceStage(ctx: ScenarioContext, spots: AmbianceSpots): Stage {
  const b = ctx.bounds
  const S = b.characterScale
  const body = b.characterHeight
  const ground = roomy(spots.ground, b, body)
  // They come in by the side nearest their ground and leave by the other.
  const from: -1 | 1 = (ground.x0 + ground.x1) / 2 > 0 ? 1 : -1
  const before = ctx.ambiance === 'before'
  const ids = ctx.cast.map((m) => m.personId)
  const previous = ctx.change?.previous ?? ids
  const camps = before ? { now: camp(ids, ground, b, from, ctx.rng), was: camp(previous, ground, b, from, ctx.rng) } : null
  // Room above the pile: its top lying head or sitter stays under the festival bars.
  const room = b.ceiling(spots.pile.z) - 0.05
  const half = b.width / 2 - 0.15
  // The heads' side is drawn once per festival: piles differ between festivals, not between frames.
  const headSide: -1 | 1 = ctx.rng('pile-heads')() < 0.5 ? -1 : 1
  // The pile may have its own, narrower ground (the lagoon's cliff); the tents keep the scene's.
  const bed = spots.pileGround ? roomy(spots.pileGround, b, body) : ground
  const piles = { now: pileSlots(bed, spots.pile, ids.length, body, room, half, headSide), was: pileSlots(bed, spots.pile, previous.length, body, room, half, headSide) }
  const act: Act = {
    pose(id, time, was) {
      if (camps) {
        const c = (was ? camps.was : camps.now).campers.get(id)
        return c ? camperPose(c, time) : STILL
      }
      const slot = was ? piles.was[previous.indexOf(id)] : piles.now[ids.indexOf(id)]
      return slot ? sleeperPose(slot, body) : STILL
    },
  }
  const phases = new Map([...ctx.cast, ...ctx.leavers].map((m) => [m.personId, ctx.rng(`phase:${m.personId}`)() * 6]))
  // Each sleeper's own cuddle (013), drawn once: which touches it adds to the shared sleep.
  const touches = new Map(ctx.cast.map((m) => [m.personId, ctx.rng(`sleep:${m.personId}`)()]))
  const characters = ctx.cast.map((m) => ctx.makeCharacter(m))
  const leavers = ctx.leavers.map((m) => ctx.makeCharacter(m, { leaver: true }))
  const packs = new Map<string, { worn: THREE.Mesh; dropped: THREE.Mesh }>()
  if (before) {
    for (const c of [...characters, ...leavers]) {
      const colour = pick(ctx.rng(`pack:${c.id}`), QUIET_CLOTH)
      const worn = handProp('backpack', colour)
      worn.position.set(0, 0.03, -0.12)
      c.body.add(worn)
      const dropped = handProp('backpack', colour)
      dropped.name = 'ambiance-pack'
      dropped.scale.setScalar(S)
      ctx.root.add(dropped)
      packs.set(c.id, { worn, dropped })
    }
  }
  const tentCount = camps ? Math.max(camps.now.tents.length, camps.was.tents.length) : 0
  const tents = Array.from({ length: tentCount }, (_, k) => {
    const g = new THREE.Group()
    g.name = 'ambiance-tent'
    g.add(domeTent(ctx.rng(`tent:${k}`)))
    ctx.root.add(g)
    return g
  })
  const zs = before ? [] : Array.from({ length: Z_MARKS }, () => mark('z', SAND))
  for (const z of zs) ctx.root.add(z)
  const head = new THREE.Vector3()

  function packsFor(c: Character, p: Pose, toppled: boolean) {
    const pack = packs.get(c.id)
    if (!pack) return
    pack.worn.visible = p.worn || toppled
    pack.dropped.visible = p.visible && p.dropped && !toppled
    const side = c.index % 2 === 0 ? -1 : 1
    pack.dropped.position.set(p.x + side * 0.32, 0.1 * S, p.z - 0.12)
    pack.dropped.rotation.y = side * 0.5
  }

  function poseTents(time: number) {
    if (!camps) return
    const k = ctx.change ? easeInOut(clamp((time - ctx.change.at) / MOVE_S)) : 1
    const u = wrap(time, BEFORE_LOOP)
    tents.forEach((g, j) => {
      const now = camps.now.tents[j]
      const was = camps.was.tents[j]
      const tent = now ?? was
      const spot = now && was ? { x: lerp(was.spot.x, now.spot.x, k), z: lerp(was.spot.z, now.spot.z, k) } : tent.spot
      const presence = now && was ? 1 : now ? k : 1 - k
      const h = tentHeight(u, tent.at) * presence
      g.visible = h > 0.01
      g.position.set(spot.x, 0, spot.z)
      g.scale.set(TENT_SCALE * Math.max(presence, 0.01), TENT_SCALE * Math.max(h, 0.01), TENT_SCALE * Math.max(presence, 0.01))
    })
  }

  function poseZs(time: number) {
    zs.forEach((z, j) => {
      const t = time + j * (Z_PERIOD / Z_MARKS)
      const u = wrap(t, Z_PERIOD) / Z_PERIOD
      const sleeper = characters.length ? characters[(Math.floor(t / Z_PERIOD) * 7 + j * 3) % characters.length] : null
      z.visible = false
      if (!sleeper || !sleeper.root.visible || sleeper.root.rotation.x > -0.9) return
      sleeper.headWorld(head)
      const size = 0.24 * Math.sin(Math.PI * u)
      if (size < 0.02) return
      const zz = head.z + 0.3
      z.visible = true
      z.scale.setScalar(size)
      z.position.set(head.x + 0.2 + 0.25 * u, Math.min(head.y + 0.25 + 0.55 * u, b.ceiling(zz) - size - 0.05), zz)
    })
  }

  function update(time: number, clicks: readonly TimedClick[]) {
    characters.forEach((c) => {
      const phase = phases.get(c.id) ?? 0
      let p = stagePose(act, ctx.change, c.id, time, b, from)
      const sitter = p.sit > 0.9
      // A sleeper sits up only as far as the bars allow (013); one on the legs is already partly up.
      if (!before) {
        const up = p.pitch / (Math.PI / 2)
        p = yawn(c, p, clicks, time, S, clamp((clamp((room - ITEM_ROOM * body - LYING_TOP * body) / ((SIT_TOP - LYING_TOP) * body)) - up) / (1 - up)))
      }
      apply(c, p, time, phase, S)
      if (before) {
        const toppled = p.visible && topple(c, p, clicks, time)
        packsFor(c, p, toppled)
        // The chat by the tents is a quiet moment: a chai cup is sipped (FR-010); a topple flails instead.
        if (!toppled && p.chat > 0.5) c.itemMoment('quiet', time)
      } else sleep(c, p, clicks, time, phase, sitter)
    })
    for (const c of leavers) farewell(c, time)
    poseTents(time)
    poseZs(time)
  }

  /** A sleeper breathes and cuddles (an arm over the one in front, an arm over the head, a bent leg); a leg kicks in a dream; a sitter dozes behind. */
  function sleep(c: Character, p: Pose, clicks: readonly TimedClick[], time: number, phase: number, sitter: boolean) {
    const stretch = reaction(clicks, c.id, time, YAWN_S, yawnCurve)
    if (stretch > 0) {
      // Up on the legs or sitting, arms stretch out, not up: raised arms would reach the bars.
      if (sitter || p.pitch > 0.05) c.armsOut(0.9 * stretch)
      else c.armsUp(0.95 * stretch)
      if (!sitter) c.head.rotation.x = -0.35 * stretch
      c.squash(-0.08 * stretch)
      return
    }
    const touch = touches.get(c.id) ?? 0
    if (sitter) {
      c.eyesClosed()
      // A sitter dozes behind the spoons, bent over them, head nodding, tilted onto its neighbour (013).
      c.squash(0.03 * Math.sin(time * 1.7 + phase))
      // A light doze: dropped further, the head would show its hair, not its face.
      c.head.rotation.x += 0.25
      c.lean(0.2)
      c.tilt(-Math.sign(p.yaw) * 0.3)
      ;(touch < 0.5 ? c.armL : c.armR).rotation.x = -0.9
      return
    }
    if (p.lie < 0.9) return
    c.eyesClosed()
    c.squash(0.04 * Math.sin(time * 1.7 + phase))
    // Spoons: the arm on the camera side goes over the one lying in front (whichever way the heads point).
    const inFront = p.yaw > 0 ? 'L' : 'R'
    if (touch < 0.75) {
      if (inFront === 'L') c.armL.rotation.z = -1.35
      else c.armR.rotation.z = 1.35
    }
    const other = inFront === 'L' ? 'R' : 'L'
    if (touch >= 0.75 || phase > 4) c.armsUp(0.85, other)
    // No head tilt lying: a hat would swing onto the next face of the staircase.
    if (touch > 0.4) c.legR.rotation.x -= 0.6
    const dream = bump(0, 0.6, wrap(time + phase * 2, 9))
    c.legL.rotation.x -= 0.5 * dream
  }

  /** A leaver gets up from where it was (sitting or asleep), then waves and walks off (the kit's goodbye). */
  function farewell(c: Character, time: number) {
    const change = ctx.change
    if (!change) return
    const was = act.pose(c.id, change.at, true)
    goodbye(c, { x: was.x, z: was.z }, time, change, b, { waveS: GET_UP_S + 0.3 })
    const k = 1 - easeInOut(seg(0, GET_UP_S, time - change.at))
    if (k > 0) {
      c.face(lerpAngle(c.root.rotation.y, was.yaw, k))
      bend(c, { ...STILL, sit: was.sit * k, lie: was.lie * k, y: was.y * k, pitch: was.pitch }, S)
    }
    if (!was.visible) c.root.visible = false
    const pack = packs.get(c.id)
    if (pack) {
      pack.worn.visible = true
      pack.dropped.visible = false
    }
  }

  return { characters, update }
}
