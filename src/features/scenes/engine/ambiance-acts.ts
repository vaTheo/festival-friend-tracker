// Poses of the shared before/after acts: the campers' loop (arrive, pitch, wave, chat, strike camp,
// walk off), the sleepers, the click reactions and a cast change, each a pure function of time.
import { bump, clamp, easeInOut, lerp, lerpAngle, seg, wrap, yawTo, type Spot, type TimedClick } from '@/domain/motion'
import type { PeopleChange } from '@/domain/scene-people'
import type { Rng } from '@/domain/seed'
import { PAIR_DX, PERSON_DZ, tentSpots, type Ground, type PileSlot } from './ambiance-layout'
import { EXIT_MARGIN, STRIDE } from './kit'
import { camSide, type Bounds, type Character } from './scenario'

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
export const MOVE_S = 1.2
const JOIN_S = 3.2
const SETTLE_S = 0.6
export const GET_UP_S = 0.5
/** Sitters turn this far (radians) towards a neighbour, in turn. */
const SIT_TURN = 0.3
/** Hip height of a chibi in its own units: a sleeper sits up around it. */
const HIP = 0.2

/** Everything a pose sets; numbers blend across a cast change, flags come from the newer pose. */
export interface Pose {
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

export const STILL: Pose = { x: 0, z: 0, y: 0, yaw: 0, pitch: 0, visible: true, stride: 0, walk: 0, sit: 0, lie: 0, crouch: 0, bow: 0, hammer: 0, wave: 0, chat: 0, worn: false, dropped: false }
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

export function camp(ids: readonly string[], ground: Ground, b: Bounds, from: -1 | 1, rng: (label: string) => Rng): Camp {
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
export function tentHeight(u: number, at: number): number {
  if (u < at || u >= STRIKE_AT + STRIKE_S) return 0
  if (u >= STRIKE_AT) return 0.1 + 0.9 * (1 - easeInOut(seg(STRIKE_AT, STRIKE_AT + STRIKE_S, u)))
  const k = seg(at, at + PITCH_S, u)
  // Poles go in with a wobble: a little overshoot before it stands.
  return 0.1 + 0.9 * (easeInOut(k) + 0.15 * Math.sin(Math.PI * k) * k)
}

export function camperPose(c: Camper, time: number): Pose {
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
export function sleeperPose(slot: PileSlot, body: number): Pose {
  if (slot.sit) return { ...STILL, x: slot.x, z: slot.z, yaw: slot.dir * SIT_TURN, sit: 1 }
  return { ...STILL, x: slot.x - (slot.dir * body) / 2, z: slot.z, yaw: (-slot.dir * Math.PI) / 2, lie: 1, pitch: slot.pitch }
}

/** Legs, root height and pitch for sitting, crouching, lying (flat or head end raised) and a lift. */
export function bend(c: Character, p: Pose, S: number) {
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

export function apply(c: Character, p: Pose, time: number, phase: number, S: number) {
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
export function reaction(clicks: readonly TimedClick[], id: string, time: number, duration: number, f: (s: number) => number): number {
  let v = 0
  for (const click of clicks) if (click.id === id && time >= click.time && time - click.time < duration) v = Math.max(v, f(time - click.time))
  return v
}

const toppleCurve = (s: number) => easeInOut(seg(0, 0.5, s)) * (1 - easeInOut(seg(1.6, 2.2, s)))
const staggerCurve = (s: number) => bump(0, 0.9, s)
const sitUpCurve = (s: number) => easeInOut(seg(0, 0.45, s)) * (1 - easeInOut(seg(1.9, 2.4, s)))
export const yawnCurve = (s: number) => bump(0.35, 2, s)

/** The backpack's weight: settled, it tips its wearer onto its back, legs kicking; walking, a stagger. */
export function topple(c: Character, p: Pose, clicks: readonly TimedClick[], time: number): boolean {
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
export function yawn(c: Character, p: Pose, clicks: readonly TimedClick[], time: number, S: number, most = 1): Pose {
  const k = reaction(clicks, c.id, time, YAWN_S, sitUpCurve) * p.lie * most
  if (k === 0) return p
  const head = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) }
  return { ...p, x: p.x + head.x * HIP * S * k, z: p.z + head.z * HIP * S * k, lie: p.lie - k, sit: p.sit + k, yaw: p.yaw * (1 - 0.35 * k) }
}

export interface Act {
  pose(id: string, time: number, previous: boolean): Pose
}

export function stagePose(act: Act, change: PeopleChange | null, id: string, time: number, b: Bounds, from: -1 | 1): Pose {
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
