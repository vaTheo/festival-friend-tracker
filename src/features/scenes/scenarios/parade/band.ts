// La parade, the acts with 1 and 2 people (spike scenarios/parade/band.ts). Solo: a one-person band
// (belly drum + cymbals) marching up and down the alley; every cymbal crash makes it jump with
// surprise. Duo: the drummer marches, the other twirls a baton, throws it high, misses, it lands on
// the drummer's head; the drummer turns, the thrower looks away whistling; the drummer tosses it back
// and they start again. Every state is a pure function of (bounds, time, clicks); click reactions fold
// over the clicks, each starting from the state the earlier ones give at its click time.
import * as THREE from 'three'
import { arc, bump, clamp, easeInOut, lerp, lerpAngle, smoothstep, TAU, timeline } from '@/domain/motion'
import type { Bounds } from '@/features/scenes/engine/scenario'
import { centreX, halfUsable, handPoint, isNarrow, marchFace, turnTo, type IndexedClick, type Place } from './common'

// ---------------------------------------------------------------- solo ----------

export const SOLO_CRASH = [2.7, 0.35, 0.75] as const
const SOLO_D = 3.7
const DRUM_R = 0.22
export const MARCH_CADENCE = TAU * 1.6

function soloPath(b: Bounds) {
  const A = clamp(halfUsable(b) - 0.75, 0.6, 3.2)
  return { A, w: 1.1 / A, x0: centreX(b), z: 0.05 }
}

export function soloBase(b: Bounds, t: number): Place & { v: number } {
  const p = soloPath(b)
  const th = p.w * t + 0.5
  return { x: p.x0 + p.A * Math.sin(th), z: p.z, face: marchFace(Math.cos(th)), v: Math.cos(th) }
}

/** World point of the belly drum's centre for a character at `p`. */
function bellyPoint(out: THREE.Vector3, p: Place): THREE.Vector3 {
  return out.set(p.x + Math.sin(p.face) * 0.28, 0.5, p.z + Math.cos(p.face) * 0.28)
}

type SoloPhase = 'march' | 'startle' | 'run' | 'pick' | 'back'
interface SoloState {
  place: Place
  phase: SoloPhase
  tau: number
  /** Rolling drum in world units (null: on the belly). */
  drum: { x: number; y: number; z: number; rot: number } | null
  /** Run cycle phase (radians) while chasing. */
  stride: number
  /** 1 while chasing, blended to 0 on the way back. */
  away: number
  /** Weight of the cymbal-crash hop (1 marching; fades at a click, back in on the way back). */
  crash: number
}

const v3 = new THREE.Vector3()

export function soloState(b: Bounds, t: number, clicks: readonly IndexedClick[]): SoloState {
  let k = clicks.length - 1
  while (k >= 0 && (clicks[k].index !== 0 || clicks[k].time > t)) k--
  const base = soloBase(b, t)
  if (k < 0 || t - clicks[k].time >= SOLO_D) return { place: base, phase: 'march', tau: 0, drum: null, stride: 0, away: 0, crash: 1 }
  const tc = clicks[k].time
  const start = soloState(b, tc, clicks.slice(0, k))
  return soloReact(b, t, t - tc, start)
}

function soloReact(b: Bounds, t: number, tau: number, start: SoloState): SoloState {
  const p0 = start.place
  const d0 = start.drum ?? { ...bellyPoint(v3, p0), rot: 0 }
  // It rolls towards the side with more room.
  const right = b.right - d0.x
  const left = d0.x - b.left
  const dir = right >= left ? 1 : -1
  const L = clamp(Math.max(right, left) - 0.35, 0.3, isNarrow(b) ? 1.2 : 1.8)
  const xa = d0.x + dir * 0.15
  const xe = xa + dir * L
  const dz = d0.z
  // Drum: falls (with a hop), rolls away with its patch turning, lies, is picked up back to the belly.
  let drum: SoloState['drum']
  if (tau < 0.35) {
    const u = tau / 0.35
    drum = { x: lerp(d0.x, xa, u), y: lerp(d0.y, DRUM_R, u) + 0.28 * bump(0, 1, u), z: dz, rot: d0.rot - dir * 0.8 * u }
  } else if (tau < 2.35) {
    const u = clamp((tau - 0.35) / 1.5)
    const x = xa + dir * L * (1 - (1 - u) * (1 - u))
    drum = { x, y: DRUM_R, z: dz, rot: d0.rot - dir * 0.8 - (x - xa) / DRUM_R }
  } else drum = null
  const endRot = d0.rot - dir * 0.8 - (xe - xa) / DRUM_R
  // Character: startled, then runs after it, bends to pick it up, then walks back into its march.
  const catchX = xe - dir * 0.42
  const runFace = (dir * Math.PI) / 2 * 0.7
  if (tau < 0.5) {
    const u = tau / 0.5
    return { place: { x: p0.x, z: p0.z, face: lerpAngle(p0.face, runFace, smoothstep(0, 1, u)) }, phase: 'startle', tau, drum, stride: 0, away: 1, crash: start.crash * (1 - smoothstep(0, 0.45, tau)) }
  }
  if (tau < 2.35) {
    const u = clamp((tau - 0.5) / 1.75)
    const e = easeInOut(u)
    const x = lerp(p0.x, catchX, e)
    const z = lerp(p0.z, dz - 0.25, e)
    return { place: { x, z, face: runFace }, phase: 'run', tau, drum, stride: Math.abs(x - p0.x) * 9 + u * 6, away: 1, crash: 0 }
  }
  const pickPlace = { x: catchX, z: dz - 0.25, face: runFace }
  if (tau < 2.8) {
    const u = (tau - 2.35) / 0.45
    const belly = bellyPoint(v3, pickPlace)
    return { place: pickPlace, phase: 'pick', tau, drum: { x: lerp(xe, belly.x, u), y: lerp(DRUM_R, belly.y, u) + 0.15 * bump(0, 1, u), z: lerp(dz, belly.z, u), rot: endRot * (1 - u) }, stride: 0, away: 1, crash: 0 }
  }
  const u = easeInOut((tau - 2.8) / (SOLO_D - 2.8))
  const base = soloBase(b, t)
  const x = lerp(pickPlace.x, base.x, u)
  return { place: { x, z: lerp(pickPlace.z, base.z, u), face: lerpAngle(pickPlace.face, base.face, u) }, phase: 'back', tau, drum: null, stride: Math.abs(x - pickPlace.x) * 9, away: 1 - u, crash: u }
}

// ---------------------------------------------------------------- duo ----------

/** Loop of the duo gag: march, windup, flight, bonk, glare/whistle, toss back, settle. */
export const DUO = [3.2, 0.4, 1.2, 0.5, 1.5, 0.9, 0.35] as const
export const DUO_REACT = 3.4
const DUO_LOOP = DUO.reduce((a, c) => a + c, 0)
const SPREAD = 0.55
/** Half the spinning baton plus a margin: its tip, not its middle, stays under the ceiling. */
const BATON_HALF = 0.5

function duoPath(b: Bounds) {
  // On a 90 px phone cell the pair marches nearly in place (same tempo), so a wide hat, a ring or a
  // slung totem stays inside the stage (007 SC-005).
  const A = clamp(halfUsable(b) - SPREAD - 0.6, 0.1, 3.0)
  return { A, w: 0.7 / Math.max(A, 0.3), x0: centreX(b) }
}

/** March clock: seconds marched after `L` seconds of loop (marching only in step 0). */
function marchClock(L: number): number {
  const loops = Math.floor(L / DUO_LOOP)
  return loops * DUO[0] + Math.min(L - loops * DUO_LOOP, DUO[0])
}

function pair(b: Bounds, m: number) {
  const p = duoPath(b)
  const th = p.w * m + 0.3
  const X = p.x0 + p.A * Math.sin(th)
  return { drummer: { x: X - SPREAD, z: 0.15 }, thrower: { x: X + SPREAD, z: -0.15 }, v: Math.cos(th) }
}

interface DuoState {
  places: [Place, Place]
  /** Loop step (0..6) or -1 during a click reaction. */
  step: number
  /** False while standing (gag steps, or a gag skipped right after a change of act). */
  marching: boolean
  u: number
  /** Seconds since the step / reaction began. */
  since: number
  m: number
  march: number
  react: null | { kind: 'catch' | 'bang'; tau: number; from: THREE.Vector3 | null; catchAt: number }
  /** Baton in world units when not in the thrower's hand (analytic: no posing needed). */
  baton: THREE.Vector3 | null
  spin: number
  /** Thrower's right (baton) arm: raise and forward swing, blended at every change; null = free pose. */
  arm: Arm | null
}

interface Arm {
  raise: number
  x: number
}
const TWIRL: Arm = { raise: 0.55, x: -0.4 }
const UP: Arm = { raise: 1, x: 0 }
const mixArm = (a: Arm, b: Arm, u: number): Arm => ({ raise: lerp(a.raise, b.raise, u), x: lerp(a.x, b.x, u) })

interface Seg {
  start: number
  m0: number
  react: null | { kind: 'catch' | 'bang'; from: THREE.Vector3 | null; faces: [number, number]; arm: Arm }
}

const throwerHand = (out: THREE.Vector3, p: Place, raise: number, scale: number) => handPoint(out, p.x, 0, p.z, p.face, 'R', raise, scale)
const headTop = (p: Place) => new THREE.Vector3(p.x, 1.5, p.z)
const groundSpot = (p: Place) => new THREE.Vector3(p.x - 0.5, 0.06, p.z + 0.15)

/** Facing targets per loop step: [drummer, thrower]. */
function duoTargets(step: number, pr: ReturnType<typeof pair>): [number, number] {
  const toThrower = turnTo(pr.thrower.x - pr.drummer.x, pr.thrower.z - pr.drummer.z, 0.35)
  const toDrummer = turnTo(pr.drummer.x - pr.thrower.x, pr.drummer.z - pr.thrower.z, 0.45)
  const march = marchFace(pr.v)
  switch (step) {
    case 1:
    case 2:
    case 3:
      return [0.15, toDrummer]
    case 4:
      return [toThrower, 1.05]
    case 5:
      return [toThrower, toDrummer]
    default:
      return [march, march]
  }
}

function loopState(b: Bounds, seg: Seg, t: number, scale: number, quietUntil: number): DuoState {
  const begin = seg.react ? seg.start + DUO_REACT : seg.start
  const L = t - begin
  const m = seg.m0 + marchClock(Math.max(0, L))
  const pr = pair(b, m)
  const tl = timeline(Math.max(0, L), DUO)
  // Right after a change of act the newcomers are still walking in: that lap's gag is skipped (the
  // baton stays in hand, the pair stands where the gag would have frozen it; places are unchanged).
  if (tl.index > 0 && begin + tl.loop * DUO_LOOP + DUO[0] < quietUntil) {
    const face = marchFace(pr.v)
    return { places: [{ ...pr.drummer, face }, { ...pr.thrower, face }], step: 0, marching: false, u: 0, since: 0, m, march: pr.v, react: null, baton: null, spin: L * 11, arm: TWIRL }
  }
  const now = duoTargets(tl.index, pr)
  const before = duoTargets((tl.index + DUO.length - 1) % DUO.length, pr)
  // The first step after a reaction blends from the reaction's last facing.
  const prev = seg.react && tl.loop === 0 && tl.index === 0 ? now : before
  const k = smoothstep(0, Math.min(1, 0.3 / DUO[tl.index]), tl.u)
  const faces: [number, number] = [lerpAngle(prev[0], now[0], k), lerpAngle(prev[1], now[1], k)]
  const places: [Place, Place] = [
    { ...pr.drummer, face: faces[0] },
    { ...pr.thrower, face: faces[1] },
  ]
  // Analytic baton while it is out of the hand.
  let baton: THREE.Vector3 | null = null
  const handUp = throwerHand(new THREE.Vector3(), { ...pr.thrower, face: duoTargets(2, pr)[1] }, 1, scale)
  if (tl.index === 2) {
    const top = b.ceiling(pr.thrower.z) - BATON_HALF
    baton = arc(new THREE.Vector3(), handUp, headTop(places[0]), Math.max(0.3, top - (handUp.y + 1.5) / 2), tl.u)
  } else if (tl.index === 3) baton = arc(new THREE.Vector3(), headTop(places[0]), groundSpot(places[0]), 0.35, tl.u)
  else if (tl.index === 4) baton = groundSpot(places[0])
  else if (tl.index === 5) {
    const u = clamp((tl.u - 0.35) / 0.65)
    baton = u <= 0 ? groundSpot(places[0]) : u >= 1 ? null : arc(new THREE.Vector3(), groundSpot(places[0]), handUp, 0.55, u)
  }
  // Whatever the arc, the spinning baton's tip never rises into the festival bars.
  if (baton) baton.y = Math.min(baton.y, b.ceiling(pr.thrower.z) - BATON_HALF)
  const arm = [TWIRL, mixArm(TWIRL, UP, tl.u), UP, null, null, tl.u > 0.3 ? UP : null, mixArm(UP, TWIRL, tl.u)][tl.index]
  return { places, step: tl.index, marching: tl.index === 0, u: tl.u, since: tl.u * DUO[tl.index], m, march: pr.v, react: null, baton, spin: L * 11, arm }
}

function evalSeg(b: Bounds, seg: Seg, t: number, scale: number, quietUntil: number): DuoState {
  if (!seg.react || t >= seg.start + DUO_REACT) return loopState(b, seg, t, scale, quietUntil)
  const tau = t - seg.start
  const pr = pair(b, seg.m0)
  const toThrower = turnTo(pr.thrower.x - pr.drummer.x, pr.thrower.z - pr.drummer.z, 0.35)
  const toDrummer = turnTo(pr.drummer.x - pr.thrower.x, pr.drummer.z - pr.thrower.z, 0.45)
  const { kind, from, faces } = seg.react
  const catchAt = kind === 'catch' ? 1.0 : 0.75
  const k = smoothstep(0, 0.3, tau)
  // Thrower: faces its partner to catch, then turns to the audience to bow; at the end back to marching.
  const bowFace = toDrummer * 0.35
  const endFace = marchFace(pr.v)
  const tf = tau < 1.2 ? lerpAngle(faces[1], toDrummer, k) : tau < 2.9 ? lerpAngle(toDrummer, bowFace, smoothstep(1.2, 1.5, tau)) : lerpAngle(bowFace, endFace, smoothstep(2.9, DUO_REACT, tau))
  const df = tau < 2.9 ? lerpAngle(faces[0], toThrower, k) : lerpAngle(toThrower, endFace, smoothstep(2.9, DUO_REACT, tau))
  const places: [Place, Place] = [
    { ...pr.drummer, face: df },
    { ...pr.thrower, face: tf },
  ]
  let baton: THREE.Vector3 | null = null
  const hand = throwerHand(new THREE.Vector3(), places[1], 1, scale)
  if (kind === 'bang') hand.y += 4 * 0.35 * clamp((tau - 0.25) / 0.6) * (1 - clamp((tau - 0.25) / 0.6))
  const t0 = 0.3
  if (from && tau < catchAt) {
    const u = clamp((tau - 0) / catchAt)
    const top = b.ceiling(pr.thrower.z) - BATON_HALF
    baton = arc(new THREE.Vector3(), from, hand, clamp(top - (from.y + hand.y) / 2, 0.15, 1.0), u)
  } else if (!from && tau > t0 && tau < catchAt) {
    const u = (tau - t0) / (catchAt - t0)
    const top = b.ceiling(pr.thrower.z) - BATON_HALF
    baton = arc(new THREE.Vector3(), hand, hand, clamp(top - hand.y, 0.2, 0.85), u)
  }
  // A catch from a baton already high in the air: its arc must not climb into the festival bars.
  if (baton) baton.y = Math.min(baton.y, b.ceiling(pr.thrower.z) - BATON_HALF)
  const BOW: Arm = { raise: 0.25, x: 0 }
  const arm = tau < 1.2 ? mixArm(seg.react.arm, UP, smoothstep(0, 0.25, tau)) : tau < 2.8 ? mixArm(UP, BOW, smoothstep(1.2, 1.5, tau)) : mixArm(BOW, TWIRL, smoothstep(2.8, DUO_REACT, tau))
  return { places, step: -1, marching: false, u: tau / DUO_REACT, since: tau, m: seg.m0, march: pr.v, react: { kind, tau, from, catchAt }, baton, spin: tau * 14, arm }
}

export function duoState(b: Bounds, t: number, clicks: readonly IndexedClick[], scale: number, quietUntil = -Infinity): DuoState {
  let seg: Seg = { start: 0, m0: 0, react: null }
  for (const c of clicks) {
    if (c.time > t || c.index > 1) continue
    const st = evalSeg(b, seg, c.time, scale, quietUntil)
    seg = { start: c.time, m0: st.m, react: { kind: c.index === 1 ? 'catch' : 'bang', from: st.baton, faces: [st.places[0].face, st.places[1].face], arm: st.arm ?? TWIRL } }
  }
  return evalSeg(b, seg, t, scale, quietUntil)
}

