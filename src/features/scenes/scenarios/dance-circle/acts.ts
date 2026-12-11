// Le cercle, the acts (spike scenarios/dance-circle.ts): what each group size does, as pure data of
// one frame (an Actor per person: place, yaw, pose, held hands, comic mark, star burst). Alone:
// stomp, look for friends, dance with the dog; two: mirror, orbit, back to back, high five; three to
// five: a hand-holding ring with solos at the front; six and more: ring, arm wave, conga; a narrow
// stage seats a big group (or any group too cramped for a ring) in two rows for a photo.
import { angleTo, clamp, lerp, mixSpot, smoothstep, TAU, timeline, type Spot, type Vec3 } from '@/domain/motion'
import type { Side } from '@/features/scenes/engine/scenario'
import { congaGap, makePath, pathAt, ring, ringFits, ringRz, ringSpot, ringYaw, rowSpots, smooth, soft, toward, type Marks, type Path } from './layout'

/** Height (world) where held hands meet in the ring. */
const HAND_Y = 0.5

export interface Hand {
  side: Side
  at: Vec3
  /** Longest arm stretch allowed (1 = real arm); a rubber arm reads as "holding hands" at 44 px. */
  max: number
}

export type Pose =
  | { k: 'stand' }
  | { k: 'walk' }
  | { k: 'stomp'; pump: boolean }
  | { k: 'search'; look: Spot }
  | { k: 'shrug'; u: number }
  | { k: 'mirror'; move: number; u: number; cam: Side }
  | { k: 'groove'; look: Spot }
  | { k: 'b2b'; push: number; lurch: number; look: Spot }
  | { k: 'crouch'; u: number }
  | { k: 'jump'; u: number }
  | { k: 'cheer' }
  | { k: 'ring'; up: number; late: boolean }
  | { k: 'clap'; look: Spot }
  | { k: 'solo'; u: number; dizzy: boolean }
  | { k: 'tada' }
  | { k: 'bow'; u: number }
  | { k: 'lookaround'; u: number }
  | { k: 'conga'; lead: boolean; kick: number; lost: boolean }
  | { k: 'greet'; look: Spot }
  | { k: 'copy'; u: number; seated: boolean }
  | { k: 'fallen' }
  | { k: 'waveup'; up: number }
  | { k: 'seat'; up: number; clap: boolean }
  | { k: 'nod'; look: Spot }

export interface Actor {
  x: number
  z: number
  yaw: number
  pose: Pose
  /** Feet move: a walk cycle is added from the measured speed. */
  walking?: boolean
  hands?: Hand[]
  mark?: '?' | '!'
  /** Spark burst centre (high five, leap). */
  burst?: Vec3
}

/** The group of one moment: its landmarks, size and conga path (made once per build). */
export interface Plan {
  L: Marks
  n: number
  path: Path
}

export type ActKind = 'none' | 'solo' | 'duo' | 'ring' | 'big' | 'rows'

export function plan(L: Marks, n: number): Plan {
  return { L, n, path: makePath(L, n) }
}

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z })

/** Which act a group of `n` dances on these landmarks. */
export function actOf(L: Marks, n: number): ActKind {
  if (n === 0) return 'none'
  if (n === 1) return 'solo'
  if (n === 2) return 'duo'
  if (L.narrow && (n > 6 || !ringFits(L, n))) return 'rows'
  return n <= 5 ? 'ring' : 'big'
}

/** The act at `t`, feet kept on stage: on the smallest stages a bump or a packed row may reach past the edge. */
export function groupActors(P: Plan, t: number): Actor[] {
  const actors = act(P, t)
  for (const a of actors) a.x = clamp(a.x, P.L.b.left, P.L.b.right)
  return actors
}

function act(P: Plan, t: number): Actor[] {
  switch (actOf(P.L, P.n)) {
    case 'none':
      return []
    case 'solo':
      return solo(P.L, t)
    case 'duo':
      return duo(P.L, t)
    case 'rows':
      return rowsAct(P.L, P.n, t)
    case 'ring':
      return ringAct(P.L, P.n, t)
    case 'big':
      return bigAct(P, t)
  }
}

// ---------------------------------------------------------------- alone

/** Turned to the speakers' side in three-quarter view: aimed AT the speakers it showed the back of the head. */
const atSpeakers = (L: Marks, x: number) => (L.speakers.x < x ? -0.6 : 0.6)

function solo(L: Marks, t: number): Actor[] {
  const { index, u } = timeline(t, [4.5, 1.3, 1.3, 1.1, 5.0, 2.0, 0.8, 1.4])
  const z = 0.1
  const home = L.cx - 0.3
  const left = home - Math.min(0.9, L.span * 0.6)
  const right = home + Math.min(0.9, L.span * 0.6)
  const far = (side: number): Spot => ({ x: home + side * 8, z: 0.6 })
  switch (index) {
    case 0:
      return [{ x: home, z, yaw: atSpeakers(L, home), pose: { k: 'stomp', pump: true } }]
    case 1:
      return [{ x: lerp(home, left, smooth(u)), z, yaw: -0.5, pose: { k: 'search', look: far(-1) }, walking: true }]
    case 2:
      return [{ x: lerp(left, right, smooth(u)), z, yaw: 0.5, pose: { k: 'search', look: far(1) }, walking: true, mark: '?' }]
    case 3:
      return [{ x: right, z, yaw: 0, pose: { k: 'shrug', u }, mark: u < 0.6 ? '?' : undefined }]
    case 4:
      return [withTheDog(L, { x: right, z }, { x: home, z }, u)]
    case 5:
      return [{ x: home, z, yaw: -0.35, pose: { k: 'crouch', u } }]
    case 6:
      return [{ x: home, z, yaw: -0.2, pose: { k: 'jump', u } }]
    default:
      return [{ x: home, z, yaw: 0, pose: { k: 'cheer' } }]
  }
}

/** Nobody came... but the dog nods to the beat: "!", walks over, waves to it, they head-bang together, back home. */
function withTheDog(L: Marks, from: Spot, home: Spot, u: number): Actor {
  const near = { x: L.dog.x + (L.narrow ? 0.7 : 0.85), z: -0.6 }
  if (u < 0.1) return { ...from, yaw: -0.7, pose: { k: 'search', look: L.dog }, mark: '!' }
  if (u < 0.32) return { ...mixSpot(from, near, smooth((u - 0.1) / 0.22)), yaw: -0.8, pose: { k: 'walk' }, walking: true }
  if (u < 0.5) return { ...near, yaw: -0.8, pose: { k: 'greet', look: L.dog } }
  if (u < 0.82) return { ...near, yaw: -0.7, pose: { k: 'nod', look: L.dog } }
  return { ...mixSpot(near, home, smooth((u - 0.82) / 0.18)), yaw: 0.8, pose: { k: 'walk' }, walking: true }
}

// ---------------------------------------------------------------- two

const DUO = [4.2, 4.0, 2.8, 0.6, 2.0, 0.9, 1.6]
const SIDES = [-1, 1] as const
const camSide = (side: number): Side => (side < 0 ? 'L' : 'R')

function duo(L: Marks, t: number): Actor[] {
  const { index, u } = timeline(t, DUO)
  const m = { x: L.cx, z: -0.05 }
  // Never closer than the back-to-back spot, even on the smallest stage (sides would swap).
  const sp = clamp(L.span - 0.2, 0.42, 0.85)
  switch (index) {
    case 0:
      return SIDES.map((side) => mirror(m, sp, side, u))
    case 1:
      return orbit(m, sp, u)
    case 2:
      return SIDES.map((side, i) => backToBack(m, sp, side, i, u))
    case 3:
      return SIDES.map((side) => ({ x: m.x + side * lerp(0.3, 0.42, u), z: m.z, yaw: side * lerp(1.1, -1.0, smooth(u)), pose: { k: 'stand' } }))
    case 4:
      return SIDES.map((side) => ({ x: m.x + side * 0.42, z: m.z, yaw: -side * 1.0, pose: { k: 'crouch', u } }))
    case 5:
      return SIDES.map((side) => highFive(m, side, u))
    default: {
      const g = smooth(clamp((u - 0.45) / 0.55))
      const moving = g > 0 && g < 1
      return SIDES.map((side) => ({ x: m.x + side * lerp(0.42, sp, g), z: m.z, yaw: moving ? side * 1.2 : -side * 0.6, pose: moving ? { k: 'walk' } : { k: 'cheer' }, walking: moving }))
    }
  }
}

/** Mirror: same move on the same beat, opposite arms; they sway in depth together. */
function mirror(m: Spot, sp: number, side: -1 | 1, u: number): Actor {
  const beat = (u * DUO[0]) / 0.6
  const z = m.z + 0.22 * Math.sin(TAU * u * 2)
  return { x: m.x + side * sp, z, yaw: -side * 0.75, pose: { k: 'mirror', move: Math.floor(beat) % 4, u: beat % 1, cam: camSide(side) } }
}

/** Orbit round each other, always facing the partner (soft turn: never a back view). */
function orbit(m: Spot, sp: number, u: number): Actor[] {
  const th = -Math.PI / 2 + TAU * smooth(u)
  const spots = [0, 1].map((i) => ({ x: m.x + Math.sin(th + i * Math.PI) * sp, z: m.z + Math.cos(th + i * Math.PI) * 0.5 }))
  return spots.map((p, i) => {
    const o = spots[1 - i]
    return { x: p.x, z: p.z, yaw: soft(angleTo(p.x, p.z, o.x, o.z), 1.3), pose: { k: 'groove', look: o }, walking: true }
  })
}

/** Back to back: they slide together, then bump each other with the bum in turn; "!" on the third bump. */
function backToBack(m: Spot, sp: number, side: -1 | 1, i: number, u: number): Actor {
  const g = smooth(clamp(u / 0.18))
  const tt = Math.max(0, u * DUO[2] - 0.5)
  const bump = Math.floor(tt / 0.75)
  const pulse = Math.sin(Math.PI * ((tt / 0.75) % 1))
  const pusher = bump % 2 === i
  const lurch = !pusher && tt > 0 ? pulse : 0
  const x = m.x + side * lerp(sp, 0.3, g) + side * 0.42 * lurch
  const pose: Pose = g < 1 ? { k: 'walk' } : { k: 'b2b', push: pusher && tt > 0 ? pulse : 0, lurch, look: { x: m.x - side, z: m.z } }
  return { x, z: m.z, yaw: g < 1 ? -side * 0.9 : side * 1.4, pose, walking: g < 1, mark: lurch > 0.6 && bump === 2 ? '!' : undefined }
}

/** The drop: both jump; rubber arms make the camera-side hands meet ABOVE the heads, where it reads at 44 px. */
function highFive(m: Spot, side: -1 | 1, u: number): Actor {
  const five = at(m.x, 4 * u * (1 - u) * 0.7 + 1.75, m.z + 0.1)
  return { x: m.x + side * 0.42, z: m.z, yaw: -side * 1.0, pose: { k: 'jump', u }, hands: [{ side: camSide(side), at: five, max: 3.4 }], burst: u > 0.4 && u < 0.85 ? five : undefined }
}

// ---------------------------------------------------------------- three to five: the ring

/** Each ring member holds both neighbours: hands meet half way, at HAND_Y + lift. */
function ringHands(spots: readonly Spot[], yaws: readonly number[], i: number, lift: (i: number, j: number) => number): Hand[] {
  const n = spots.length
  const me = spots[i]
  const rx = Math.cos(yaws[i])
  const rz = -Math.sin(yaws[i])
  const others = [(i + n - 1) % n, (i + 1) % n].map((j) => ({ j, dot: (spots[j].x - me.x) * rx + (spots[j].z - me.z) * rz }))
  others.sort((a, b) => a.dot - b.dot)
  return others.map(({ j }, k) => ({ side: k === 0 ? 'L' : 'R', at: at((me.x + spots[j].x) / 2, HAND_Y + lift(i, j), (me.z + spots[j].z) / 2), max: 3.2 }))
}

const noLift = () => 0
const RING = [5, 4, 0.8, 1.9, 0.8, 0.8, 1.9, 0.8, 2.0, 0.9, 1.3]

function ringAct(L: Marks, n: number, t: number): Actor[] {
  const { index, u, loop } = timeline(t, RING)
  // About three quarters of a turn, rounded to whole places: at the turnaround (the slowest moment)
  // the ring is back on its rest layout, where nobody stands exactly behind someone.
  const R = (TAU * Math.round(0.75 * n)) / n
  if (index <= 1) return ringTurn(L, n, index, u, R, loop % n)
  const spots = ring(L, n, 0)
  if (index <= 7) return ringSolo(L, n, spots, index, u, loop)
  return dropAct(
    spots.map((p) => ({ ...p, yaw: ringYaw(L, p) })),
    index - 8,
    u,
  )
}

/** The ring turns, then back; on the way back one (`late`) keeps going a beat too long and bumps a neighbour. */
function ringTurn(L: Marks, n: number, index: number, u: number, R: number, late: number): Actor[] {
  const rot = index === 0 ? R * smooth(u) : R * (1 - smooth(u))
  const over = index === 1 ? 0.5 * Math.sin(Math.PI * clamp(u / 0.32)) : 0
  const spots = Array.from({ length: n }, (_, i) => ringSpot(L, n, i, rot + (i === late ? over : 0)))
  const yaws = spots.map((p) => ringYaw(L, p))
  return spots.map((p, i) => ({
    x: p.x,
    z: p.z,
    yaw: yaws[i],
    pose: { k: 'ring', up: 0, late: i === late && over > 0.15 },
    walking: true,
    hands: ringHands(spots, yaws, i, noLift),
    mark: i === late && index === 1 && u > 0.04 && u < 0.3 ? '!' : undefined,
  }))
}

/** Two solos in turn at the FRONT of the ring (in its middle the soloist hid behind the front dancers). */
function ringSolo(L: Marks, n: number, spots: readonly Spot[], index: number, u: number, loop: number): Actor[] {
  const centre = { x: L.cx, z: L.cz + ringRz(n) + 0.08 }
  const second = index >= 5
  const s = (loop * 2 + (second ? 1 : 0)) % n
  const step = index - (second ? 5 : 2)
  // Every other loop the second soloist ends dizzy.
  const dizzy = second && loop % 2 === 1
  const soloist = step === 0 ? mixSpot(spots[s], centre, smooth(u)) : step === 1 ? centre : mixSpot(centre, spots[s], smooth(u))
  return spots.map((p, i): Actor => {
    if (i !== s) return { x: p.x, z: p.z, yaw: soft(angleTo(p.x, p.z, soloist.x, soloist.z), 1.2), pose: step === 2 && u > 0.5 ? { k: 'groove', look: soloist } : { k: 'clap', look: soloist } }
    if (step === 1) return { ...centre, yaw: 0, pose: { k: 'solo', u, dizzy }, burst: u > 0.65 ? at(centre.x, 1.9, centre.z) : undefined, mark: dizzy && u > 0.9 ? '?' : undefined }
    return { ...soloist, yaw: 0, pose: dizzy && step === 2 ? { k: 'solo', u: 1, dizzy: true } : { k: 'walk' }, walking: true, mark: dizzy && step === 2 ? '?' : undefined }
  })
}

/** The drop (crouch lower and lower, jump all together, cheer), shared by every group size >= 3. */
function dropAct(spots: readonly { x: number; z: number; yaw: number }[], step: number, u: number): Actor[] {
  return spots.map((p) => ({
    ...p,
    pose: step === 0 ? { k: 'crouch', u } : step === 1 ? { k: 'jump', u } : { k: 'cheer' },
    burst: step === 1 && u > 0.4 && u < 0.8 ? at(p.x, 1.95, p.z) : undefined,
  }))
}

// ---------------------------------------------------------------- six and more: ring, wave, conga

const BIG = [5, 3.2, 1.4, 8, 1.6, 2.0, 0.9, 1.3]
/** Conga speed along the path (world units per second). */
const CONGA_V = 1.55

/** Where conga dancer `i` is at `tau` s into the run; the last one falls behind for a moment. */
function congaSpot(P: Plan, lead: number, i: number, tau: number): Spot {
  const { n, path } = P
  const gap = congaGap(path, n)
  const k = (i - lead + n) % n
  const lag = k === n - 1 && n > 3 ? 0.9 * smoothstep(2.6, 4.2, tau) * (1 - smoothstep(4.8, 6.4, tau)) : 0
  // The line starts centred on the middle crossing of the eight, stretched along the long run.
  return pathAt(path, (n * gap) / 2 + CONGA_V * tau - k * gap - lag)
}

function bigAct(P: Plan, t: number): Actor[] {
  const { L, n } = P
  const { index, u, loop } = timeline(t, BIG)
  // About a third of a turn, rounded to whole places (rest layout kept while the arm wave runs).
  const R = (TAU * Math.round(0.3 * n)) / n
  const lead = loop % n
  if (index <= 1) return armWave(L, n, index, u, R)
  if (index === 2 || index === 4) {
    const from = index === 2 ? ring(L, n, R) : Array.from({ length: n }, (_, i) => congaSpot(P, lead, i, BIG[3]))
    const to = index === 2 ? Array.from({ length: n }, (_, i) => congaSpot(P, lead, i, 0)) : ring(L, n, 0)
    return from.map((p, i) => ({ ...mixSpot(p, to[i], smooth(u)), yaw: 0, pose: { k: 'walk' }, walking: true }))
  }
  if (index === 3) return congaLine(P, lead, u * BIG[3])
  return dropAct(
    ring(L, n, 0).map((p) => ({ ...p, yaw: ringYaw(L, p) })),
    index - 5,
    u,
  )
}

/** The ring turns a third, then a wave of raised arms runs twice round it, hands still held. */
function armWave(L: Marks, n: number, index: number, u: number, R: number): Actor[] {
  const spots = ring(L, n, index === 0 ? R * smooth(u) : R)
  const yaws = spots.map((p) => ringYaw(L, p))
  const up = spots.map((_, i) => (index === 1 ? Math.pow(Math.max(0, Math.cos((TAU * i) / n - TAU * 2 * u)), 3) : 0))
  return spots.map((p, i) => ({
    ...p,
    yaw: yaws[i],
    pose: { k: 'ring', up: up[i], late: false },
    walking: index === 0,
    hands: ringHands(spots, yaws, i, (a, b) => 0.95 * (up[a] + up[b]) * 0.5),
  }))
}

/** The conga: hands on the shoulders in front, a kick every fourth beat, the last one lost for a moment. */
function congaLine(P: Plan, lead: number, tau: number): Actor[] {
  const { n } = P
  const spots = Array.from({ length: n }, (_, i) => congaSpot(P, lead, i, tau))
  const ahead = Array.from({ length: n }, (_, i) => congaSpot(P, lead, i, tau + 0.12))
  const yaws = spots.map((p, i) => toward(angleTo(p.x, p.z, ahead[i].x, ahead[i].z), 0.25))
  const beat = tau / 0.45
  const kick = Math.floor(beat) % 4 === 3 ? Math.sin(Math.PI * (beat % 1)) * (Math.floor(beat / 4) % 2 ? 1 : -1) : 0
  return spots.map((p, i) => {
    const k = (i - lead + n) % n
    const lost = k === n - 1 && n > 3 && tau > 3.0 && tau < 5.6
    const hands = k > 0 ? shoulders(spots[(lead + k - 1 + n) % n], yaws[(lead + k - 1 + n) % n]) : []
    return { ...p, yaw: yaws[i], pose: { k: 'conga', lead: k === 0, kick, lost }, walking: true, hands, mark: lost && tau > 3.4 ? '!' : undefined }
  })
}

/** Both hands on the shoulders of the dancer in front (`f`, facing `fy`). */
function shoulders(f: Spot, fy: number): Hand[] {
  return (['L', 'R'] as const).map((side) => {
    const sx = side === 'R' ? 1 : -1
    return { side, at: at(f.x + sx * 0.2 * Math.cos(fy), 0.72, f.z - sx * 0.2 * Math.sin(fy)), max: 1.35 }
  })
}

// ---------------------------------------------------------------- narrow, many: the group photo

const ROWS = [4, 2.6, 3, 2.0, 0.9, 1.3]

function rowsAct(L: Marks, n: number, t: number): Actor[] {
  const { index, u } = timeline(t, ROWS)
  return rowSpots(L, n).map((p): Actor => {
    const up = index === 1 ? Math.pow(Math.max(0, Math.cos(TAU * 1.5 * u - ((p.x - L.b.left) / L.b.width) * Math.PI * 1.5)), 3) : 0
    const base = { x: p.x, z: p.z, yaw: -0.3 }
    if (index >= 3) {
      const step = index - 3
      // The drop: the back row crouches and jumps; the seated row leans in, then throws its arms up.
      if (p.seated) return { ...base, pose: { k: 'seat', up: step === 0 ? 0 : 1, clap: false } }
      // Half a crouch only: a full one hid the back row behind the seated heads for 2 s.
      return { ...base, pose: step === 0 ? { k: 'crouch', u: 0.45 * u } : step === 1 ? { k: 'jump', u } : { k: 'cheer' }, burst: step === 1 && u > 0.4 && u < 0.8 ? at(p.x, 1.95, p.z) : undefined }
    }
    if (p.seated) return { ...base, pose: { k: 'seat', up: index === 1 ? up : 0.15, clap: index === 0 } }
    return { ...base, pose: index === 1 ? { k: 'waveup', up } : { k: 'stomp', pump: false } }
  })
}
