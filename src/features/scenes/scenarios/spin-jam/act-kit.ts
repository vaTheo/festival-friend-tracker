// Le spin jam, the pieces every act is made of (spike scenarios/spin-jam/acts.ts): a frame lists, per
// person, where it stands, where it faces and a pose closure, plus the props in the air (arcs between
// hands, resolved after the characters are posed) and comic marks. No state: same inputs, same frame.
import { angleTo, clamp, easeInOut, lerp, timeline, wrap, type Spot } from '@/domain/motion'
import { CHARACTER_SCALE } from '@/features/scenes/engine/characters'
import { STRIDE } from '@/features/scenes/engine/kit'
import type { Character, Side } from '@/features/scenes/engine/scenario'

type Item = 'club' | 'ball'
/** Where a prop is: in a hand, just over a head (the bonk), or at a world point. */
export type End = { i: number; side: Side } | { head: number } | { x: number; y: number; z: number }

export interface Flyer {
  kind: Item
  a: End
  /** Flying to `b` at progress `u` with peak `h` above the chord; no `b`: held or lying at `a`. */
  b?: End
  u: number
  h: number
  spin: number
  colour: number
}

/** What every character carries this frame (its held meshes are shown from it). */
export interface Gear {
  /** World angle of the right poi; null: no poi. */
  poi: number | null
  /** World angle of the left poi when it does not mirror the right one. */
  poiL?: number
  /** Spin sense of the right poi (+1 counter-clockwise, -1 clockwise): a trail arc behind each head; 0: none. */
  trail?: number
  hoop: { angle: number; drop: number } | null
  /** Spinning its poi or hoop as a show (not carrying them): a worn poi or totem joins in (007 R16). */
  solo?: boolean
}

/** Empties a gear in place (the stage reuses one per character, frame after frame). */
export function clearGear(g: Gear): void {
  g.poi = null
  g.hoop = null
  g.poiL = undefined
  g.trail = undefined
  g.solo = undefined
}

type PoseFn = (c: Character, gear: Gear) => void

export interface Actor {
  x: number
  z: number
  yaw: number
  y: number
  /** Holds a prop that a click can throw. */
  holds: boolean
  /** Part of a structure (acro, pyramid) a click brings down early. */
  struct: boolean
  pose: PoseFn | null
}

export type MarkKind = 'z' | '!' | '?' | 'heart'

export interface Frame {
  actors: Actor[]
  flyers: Flyer[]
  marks: { kind: MarkKind; i: number }[]
  /** The big hoop of the hand-holding chain. */
  hoop: { x: number; y: number; z: number } | null
  /** Act time to jump to when a structure member is clicked now (undefined: no early collapse). */
  warp?: number
}

/** One phase of a looping act: a walk of `lead` s from the previous phase's spots, then `play`. */
export interface Phase {
  lead: number
  dur: number
  spot(i: number, k: number): Spot
  /** Where the phase leaves person i when it differs from `spot` (the next phase walks from there). */
  end?(i: number, k: number): Spot
  /** `l`: seconds into the play part, `k`: loop count, `start`: act time where the play part began. */
  play(f: Frame, l: number, k: number, start: number): void
}

export const S = CHARACTER_SCALE
/** Shoulder height of a standing chibi (feet slightly sunk): the next pyramid level stands there. */
export const LEVEL = 0.56
/** One throw of the three-ball cascade (s). */
const BEAT = 0.42

/** Camera-side arm for a character facing `yaw` (facing right, its own left arm is in front). */
export const camSide = (yaw: number): Side => (yaw > 0 ? 'L' : 'R')
export const other = (s: Side): Side => (s === 'L' ? 'R' : 'L')

export function emptyFrame(): Frame {
  return { actors: [], flyers: [], marks: [], hoop: null }
}

export function actor(x: number, z: number, yaw: number, pose: Actor['pose'], extra: Partial<Actor> = {}): Actor {
  return { x, z, yaw, y: 0, holds: false, struct: false, pose, ...extra }
}

/** Walks from `from` to `to` (u 0..1); at rest it faces the camera and bobs. */
export function walker(from: Spot, to: Spot, u: number, time: number): Actor {
  const k = clamp(u)
  const d = Math.hypot(to.x - from.x, to.z - from.z)
  const x = lerp(from.x, to.x, easeInOut(k))
  const z = lerp(from.z, to.z, easeInOut(k))
  if (d < 0.05 || k <= 0 || k >= 1) return actor(x, z, 0, (c) => c.bounce(time, 1, 0.5))
  const yaw = angleTo(from.x, from.z, to.x, to.z) * 0.8
  return actor(x, z, yaw, (c) => c.walk(easeInOut(k) * d * STRIDE, 1))
}

/** Lying on the back, blended by e. */
export function lying(c: Character, e: number): void {
  c.root.rotation.x = (-Math.PI / 2) * e
  c.root.position.y += 0.13 * S * e
  c.shadow.visible = e < 0.5
}

/** Laughing: hard bounce, leaning back, hands on the belly (busy: a hand item is set aside). */
export function laugh(c: Character, time: number): void {
  c.bounce(time, 2.6, 1.6).lean(-0.3)
  c.head.rotation.x = -0.35
  c.armL.rotation.set(-0.9, 0, 0.5)
  c.armR.rotation.set(-0.9, 0, -0.5)
  c.busyHands()
}

/** Bowing (all together at the end of an act) from `from` s, then a little hop of joy. */
export function bowPose(c: Character, l: number, from: number): void {
  const e = Math.sin(Math.PI * clamp((l - from) / 1.0))
  if (l < from + 1.1) {
    c.lean(0.95 * e)
    c.armL.rotation.x = 0.6 * e
    c.armR.rotation.x = 0.6 * e
    c.head.rotation.x = 0.4 * e
  } else c.armsUp(0.95).hop(clamp((l - from - 1.2) / 0.5), 0.3)
}

/** The frame of `n` people at act time `time` of the looping `phases`. */
export function runPhases(n: number, phases: readonly Phase[], time: number): Frame {
  const durs = phases.map((p) => p.lead + p.dur)
  const total = durs.reduce((a, b) => a + b, 0)
  const { index, u, loop } = timeline(Math.max(0, time), durs)
  const p = phases[index]
  const l = u * durs[index]
  const start = loop * total + durs.slice(0, index).reduce((a, b) => a + b, 0)
  const f = emptyFrame()
  if (l < p.lead) {
    // Walk from the previous phase's spots (the very first lead starts where it goes).
    const prev = index > 0 ? phases[index - 1] : phases[phases.length - 1]
    const pk = index > 0 ? loop : loop - 1
    const from = (i: number) => (pk < 0 ? p.spot(i, loop) : (prev.end ?? prev.spot)(i, pk))
    for (let i = 0; i < n; i++) f.actors[i] = walker(from(i), p.spot(i, loop), l / p.lead, time + i * 0.3)
  } else p.play(f, l - p.lead, loop, start + p.lead)
  return f
}

/** Three-ball cascade by person i at local time l; ball colours offset by `c0`. */
export function cascade(f: Frame, i: number, l: number, c0 = 0): void {
  const beats = l / BEAT
  for (let b = 0; b < 3; b++) {
    const m0 = Math.floor((beats - b) / 3) * 3 + b
    const s = beats - m0
    const from: Side = wrap(m0, 2) < 1 ? 'R' : 'L'
    if (s < 2) f.flyers.push({ kind: 'ball', a: { i, side: from }, b: { i, side: other(from) }, u: s / 2, h: 1.35, spin: 0, colour: c0 + b })
    else f.flyers.push({ kind: 'ball', a: { i, side: other(from) }, u: 0, h: 0, spin: 0, colour: c0 + b })
  }
}

/** The juggler's arms on the cascade's beat, eyes up on the balls. */
export function juggleArms(c: Character, l: number): void {
  const beats = l / BEAT
  const w = beats - Math.floor(beats)
  const right = wrap(Math.floor(beats), 2) < 1
  const kick = Math.sin(Math.PI * w)
  c.reach('L', 0.6 + (right ? 0 : kick * 0.45))
  c.reach('R', 0.6 + (right ? kick * 0.45 : 0))
  c.armL.rotation.z = -0.5
  c.armR.rotation.z = 0.5
  c.head.rotation.x = -0.3
  c.bounce(l, 1, 0.4)
}

/** Juggling at the side (extras of the acro phase), clapping, then the bow. */
export function sideJuggler(f: Frame, i: number, at: Spot, l: number): void {
  f.actors[i] = actor(at.x, at.z, 0, (c) => {
    if (l < 6.0) juggleArms(c, l)
    else if (l > 7.6) c.lean(0.7 * Math.sin(Math.PI * clamp((l - 7.6) / 0.8)))
    else c.clap(l)
  }, { holds: l < 6.0 })
  if (l < 6.0) cascade(f, i, l, i)
}
