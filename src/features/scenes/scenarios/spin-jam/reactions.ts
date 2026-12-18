// Le spin jam, clicks (spike scenarios/spin-jam.ts): holding a prop with a friend near, it throws it
// high to the nearest friend; alone, it fumbles everything where it stood; empty hands, a cartwheel
// out and back then dizzy; in a structure that can still come down, it flails and the structure comes
// down early (the act clock jumps); up high, lying or sitting, it wriggles in place. Pure replay of
// the clicks each frame: the latest wins, and a click made before a people change reacts from the
// old group (a structure click then becomes the wriggle: the new group has no structure).
import { angleTo, clamp, easeInOut, lerp, smoothstep, TAU, type TimedClick } from '@/domain/motion'
import { STRIDE } from '@/features/scenes/engine/kit'
import { camSide, type Bounds, type Character } from '@/features/scenes/engine/scenario'
import { clearGear, type Actor, type End, type Flyer, type Frame, type Gear, type MarkKind } from './act-kit'
import { frameAt, offFeet, unstretch, type Motion } from './change'

const THROW_S = 1.75
const FUMBLE_S = 2.2
const WARP_S = 1.0
const WRIGGLE_S = 1.3
const FLIP_S = 2.9
/** Cartwheel: seconds from the click to the landing back at the act's place. */
const FLIP_BACK_AT = 2.15
/** Room a cartwheel needs on its side (world units), else it goes inwards. */
const FLIP_ROOM = 1.3
/** Radius of the cartwheel's turn (world units). */
const WHEEL_R = 0.62
/** How far the first cartwheel goes out (world units). */
const FLIP_OUT = 1.15
/** Seconds the others take to glide to where an early collapse's jumped act clock has them. */
const WARP_EASE_S = 0.8

export type Reaction =
  | { kind: 'throw'; i: number; j: number; t: number }
  | { kind: 'fumble'; i: number; t: number; off: number }
  | { kind: 'warp'; i: number; t: number; jump: number }
  | { kind: 'wriggle'; i: number; t: number }
  | { kind: 'flip'; i: number; t: number; dir: number; off: number }

const DURATION: Record<Reaction['kind'], number> = { throw: THROW_S, fumble: FUMBLE_S, warp: WARP_S, wriggle: WRIGGLE_S, flip: FLIP_S }

export interface Cast {
  M: Motion
  ids: readonly string[]
  characters: readonly Character[]
  bounds: Bounds
}

/** Cartwheel side: outwards when there is room for it, else inwards. */
function flipDir(b: Bounds, x: number): number {
  const out = x < 0 ? -1 : 1
  const room = out > 0 ? b.right - x : x - b.left
  return room > FLIP_ROOM ? out : -out
}

/** Index of the nearest friend `a` can throw to (not in a structure, `ok`), -1: nobody. */
function nearest(actors: readonly Actor[], from: number, ok: (k: number, b: Actor) => boolean): number {
  const a = actors[from]
  let j = -1
  let best = Infinity
  actors.forEach((b, k) => {
    const d = Math.hypot(b.x - a.x, b.z - a.z)
    if (k !== from && !b.struct && ok(k, b) && d < best) {
      best = d
      j = k
    }
  })
  return j
}

/** A click made BEFORE the people change: its reaction comes from the OLD group then. */
function oldReaction(C: Cast, i: number, time: number): Reaction | null {
  const { M } = C
  const oi = M.diff.previousIndex[i]
  const old = M.old && oi >= 0 ? frameAt(M.old, time, 0).actors : null
  const a = old?.[oi]
  if (!a || !old || !M.change) return null
  if (a.struct || offFeet(C.characters[i], a)) return { kind: 'wriggle', i, t: time }
  if (!a.holds) return { kind: 'flip', i, t: time, dir: flipDir(C.bounds, a.x), off: 0 }
  const previous = M.change.previous
  const k = nearest(old, oi, (k) => C.ids.includes(previous[k]))
  return k >= 0 ? { kind: 'throw', i, j: C.ids.indexOf(previous[k]), t: time } : { kind: 'fumble', i, t: time, off: 0 }
}

/** People a reaction poses. */
const involved = (r: Reaction): number[] => (r.kind === 'throw' ? [r.i, r.j] : [r.i])

/**
 * Pure replay of the clicks so far: early collapses shift the act clock. The latest click on someone
 * wins over every older reaction that poses that person; reactions on other people play on (a click
 * on a second friend never snaps the first one out of its cartwheel). Returned oldest first.
 */
export function resolve(C: Cast, time: number, clicks: readonly TimedClick[]): { offset: number; reactions: Reaction[]; warp: Warp | null } {
  const { M } = C
  const half = C.bounds.width / 2
  let offset = 0
  let warp: Warp | null = null
  const all: Reaction[] = []
  for (const click of clicks) {
    const i = C.ids.indexOf(click.id)
    if (click.time > time || i < 0) continue
    if (M.change && click.time < M.change.at) {
      const r = oldReaction(C, i, click.time)
      if (r) all.push(r)
      continue
    }
    const f = frameAt(M, click.time, offset)
    const a = f.actors[i]
    const actT = click.time - M.tStart + offset
    if (a.struct && f.warp !== undefined && f.warp > actT) {
      warp = { kind: 'warp', i, t: click.time, jump: f.warp - actT }
      offset += warp.jump
      all.push(warp)
    } else if (a.struct || offFeet(C.characters[i], a)) all.push({ kind: 'wriggle', i, t: click.time })
    else if (!a.holds) all.push({ kind: 'flip', i, t: click.time, dir: flipDir(C.bounds, a.x), off: offset })
    else {
      // Not to someone still off stage walking in.
      const j = nearest(f.actors, i, (_, b) => Math.abs(b.x) < half)
      all.push(j >= 0 ? { kind: 'throw', i, j, t: click.time } : { kind: 'fumble', i, t: click.time, off: offset })
    }
  }
  const claimed = new Set<number>()
  const reactions: Reaction[] = []
  for (let k = all.length - 1; k >= 0; k--) {
    const r = all[k]
    const who = involved(r)
    if (who.some((i) => claimed.has(i))) continue
    for (const i of who) claimed.add(i)
    if (time - r.t < DURATION[r.kind]) reactions.unshift(r)
  }
  return { offset, reactions, warp }
}

type Warp = Extract<Reaction, { kind: 'warp' }>

/**
 * An early collapse jumps the act clock: everyone's place eases from the old clock to the new one
 * (the spotters had walked a metre on, and popped there). Heights are not eased: climbers still pop.
 */
export function easeWarp(M: Motion, f: Frame, warp: Warp, time: number, offset: number): void {
  const k = easeInOut(clamp((time - warp.t) / WARP_EASE_S))
  if (k >= 1) return
  const was = frameAt(M, time, offset - warp.jump).actors
  f.actors.forEach((a, i) => {
    a.x = lerp(was[i].x, a.x, k)
    a.z = lerp(was[i].z, a.z, k)
  })
}

/** What the reaction changes in the posed frame: flyers, marks and gear (characters are posed in place). */
export interface Posed {
  f: Frame
  flyers: Flyer[]
  marks: { kind: MarkKind; i: number }[]
  gears: Gear[]
}

/** Drops every prop held by `who` (it is thrown, fumbled or forgotten in a cartwheel). */
function dropHeld(P: Posed, who: readonly number[]): void {
  const held = (e: End) => 'side' in e && who.includes(e.i)
  P.flyers = P.flyers.filter((fl) => !held(fl.a) && !(fl.b && held(fl.b)))
  for (const i of who) clearGear(P.gears[i])
}

/** Poses the reaction `r` at `time` over the act's pose. */
export function poseReaction(C: Cast, P: Posed, r: Reaction, time: number): void {
  if (r.kind === 'throw') poseThrow(C, P, r, (time - r.t) / THROW_S)
  else if (r.kind === 'fumble') poseFumble(C, P, r, time)
  else if (r.kind === 'flip') {
    dropHeld(P, [r.i])
    const at = (t: number) => frameAt(C.M, t, r.off).actors[r.i]
    flip(C, P, at(r.t), at(r.t + FLIP_BACK_AT), P.f.actors[r.i], r, time - r.t)
  } else tickle(C, P, r, time - r.t)
}

/** Throws high to the nearest friend ("!" over the catcher), who catches it and hops; a heart. */
function poseThrow(C: Cast, P: Posed, r: Extract<Reaction, { kind: 'throw' }>, u: number): void {
  const A = P.f.actors[r.i]
  const B = P.f.actors[r.j]
  const ci = C.characters[r.i]
  const cj = C.characters[r.j]
  const yawI = angleTo(A.x, A.z, B.x, B.z) * 0.65
  const yawJ = angleTo(B.x, B.z, A.x, A.z) * 0.65
  const si = camSide(yawI)
  const sj = camSide(yawJ)
  unstretch(ci.rest()).place(A.x, A.z).face(yawI)
  ci.root.position.y += A.y
  if (u < 0.14) ci.reach(si, 0.2).squash(0.12).lean(-0.15)
  else if (u < 0.7) ci.reach(si, 1.7).lean(0.1)
  else ci.armsUp(1).hop((u - 0.7) / 0.3, 0.3)
  unstretch(cj.rest()).place(B.x, B.z).face(yawJ)
  cj.root.position.y += B.y
  cj.head.rotation.x = -0.5 * clamp(u * 3)
  if (u < 0.35) cj.lean(-0.1)
  else if (u < 0.72) cj.armsUp(0.95, sj).lean(-0.2)
  else cj.armsUp(1, sj).squash(u < 0.8 ? 0.15 : 0).hop(clamp((u - 0.8) / 0.2), 0.25)
  // The pair's own props become the thrown club (else they cling to raised hands, over faces).
  dropHeld(P, [r.i, r.j])
  const fu = clamp((u - 0.14) / 0.58)
  P.flyers.push(u < 0.72 ? { kind: 'club', a: { i: r.i, side: si }, b: { i: r.j, side: sj }, u: fu, h: 9, spin: fu * Math.PI * 4, colour: 1 } : { kind: 'club', a: { i: r.j, side: sj }, u: 0, h: 0, spin: 0, colour: 1 })
  if (u > 0.2 && u < 0.75) P.marks.push({ kind: '!', i: r.j })
  if (u >= 0.75) P.marks.push({ kind: 'heart', i: r.i })
}

/** Fumbles where it stood at the click (its act may walk on), hides its face, walks back in the shrug. */
function poseFumble(C: Cast, P: Posed, r: Extract<Reaction, { kind: 'fumble' }>, time: number): void {
  const tt = time - r.t
  const u = tt / FUMBLE_S
  const A = P.f.actors[r.i]
  const at = frameAt(C.M, r.t, r.off).actors[r.i]
  const back = smoothstep(0.82, 1, u)
  const gap = Math.hypot(A.x - at.x, A.z - at.z)
  const c = C.characters[r.i]
  unstretch(c.rest()).place(lerp(at.x, A.x, back), lerp(at.z, A.z, back)).face(0)
  c.root.position.y += A.y
  if (u < 0.28) {
    c.hop(u / 0.28, 0.35)
    c.armL.rotation.z = -1.4 - Math.sin(tt * 30) * 0.9
    c.armR.rotation.z = 1.4 + Math.sin(tt * 30 + 1) * 0.9
  } else if (u < 0.82) {
    // Embarrassed: crouched, hands over the face, head down.
    c.squash(0.14).lean(0.25)
    c.head.rotation.x = 0.35
    c.armL.rotation.set(-2.3, 0, 0.55)
    c.armR.rotation.set(-2.3, 0, -0.55)
    c.busyHands()
  } else {
    if (gap > 0.15 && back < 1) c.face(angleTo(at.x, at.z, A.x, A.z) * 0.8).walk(back * gap * STRIDE, 1)
    c.armsUp(0.85, 'R').tilt(0.3)
  }
  dropHeld(P, [r.i])
  // Three props scatter on the ground (two balls and a club in a group), gone when the reaction ends.
  for (let k = 0; k < 3; k++) {
    const g = { x: at.x + (k - 1) * 0.45, y: 0.1, z: at.z + 0.2 + (k % 2) * 0.12 }
    const fu = clamp(tt / (0.45 + k * 0.08))
    const kind = k === 1 && C.ids.length > 1 ? 'club' : 'ball'
    P.flyers.push(fu < 1 ? { kind, a: { x: at.x, y: 0.75 + A.y, z: at.z }, b: g, u: fu, h: 0.45, spin: fu * 5, colour: k } : { kind, a: g, u: 0, h: 0, spin: 0, colour: k })
  }
  P.marks.push({ kind: u < 0.3 ? '!' : '?', i: r.i })
}

/**
 * Flails as if tickled over its act's pose (warp: the structure then comes down early; wriggle: up
 * high, lying or sitting, it kicks its legs too, then a puzzled "?").
 */
function tickle(C: Cast, P: Posed, r: Extract<Reaction, { kind: 'warp' | 'wriggle' }>, s: number): void {
  const c = C.characters[r.i]
  const end = r.kind === 'warp' ? 0.5 : 1.0
  const k = 1 - smoothstep(end, end + 0.3, s)
  c.armL.rotation.z += Math.sin(s * 26) * 0.9 * k
  c.armR.rotation.z += Math.sin(s * 26 + 1.5) * 0.9 * k
  c.head.rotation.z += Math.sin(s * 13) * 0.35 * k
  if (r.kind === 'wriggle') {
    c.legL.rotation.x += Math.sin(s * 22) * 0.7 * k
    c.legR.rotation.x -= Math.sin(s * 22) * 0.7 * k
  }
  P.marks.push({ kind: r.kind === 'wriggle' && s > 0.8 ? '?' : '!', i: r.i })
}

/** One cartwheel turn at progress e from x0 to x1 (`sense` +1: to screen right). */
function wheel(c: Character, b: Bounds, e: number, x0: number, x1: number, z: number, sense: number): void {
  const k = easeInOut(e)
  const th = -sense * TAU * k
  // The swing is clamped too: on a 90 px stage it carried the feet past the edge.
  c.place(clamp(lerp(x0, x1, k) + WHEEL_R * Math.sin(th), b.left, b.right), z)
  c.root.position.y += WHEEL_R - WHEEL_R * Math.cos(th)
  c.root.rotation.z = th
  // Hands on the ground: a hand item is set aside for the turn.
  c.armsUp(1).busyHands()
  c.legL.rotation.z = -0.5
  c.legR.rotation.z = 0.5
}

/**
 * Empty hands: a cartwheel out from where it stood at the click (from), ta-da, a cartwheel back to
 * where its act has it FLIP_BACK_AT s after the click (back), then dizzy while walking back to its
 * act's place now (now). Anchored so the act's own walking never makes it glide.
 */
function flip(C: Cast, P: Posed, from: Actor, back: Actor, now: Actor, r: Extract<Reaction, { kind: 'flip' }>, s: number): void {
  const b = C.bounds
  const c = C.characters[r.i]
  const far = clamp(from.x + r.dir * FLIP_OUT, b.left + 0.2, b.right - 0.2)
  // It cartwheels back no further than it went out; the dizzy walk covers the rest (no dash).
  const land = { x: far + clamp(back.x - far, -FLIP_OUT, FLIP_OUT), z: back.z }
  const bump = 0.3 * Math.sin(Math.PI * clamp(s / FLIP_BACK_AT))
  const ret = (s - 1.45) / 0.7
  const z = (s < 1.45 ? from.z : s < FLIP_BACK_AT ? lerp(from.z, land.z, easeInOut(ret)) : land.z) + bump
  unstretch(c.rest()).face(0)
  c.root.position.y += now.y
  if (s < 0.3) c.place(from.x, z).squash(0.15).armsUp(1)
  else if (s < 1.0) wheel(c, b, (s - 0.3) / 0.7, from.x, far, z, r.dir)
  else if (s < 1.45) {
    c.place(far, z).armsUp(1).hop((s - 1.0) / 0.45, 0.2)
    P.marks.push({ kind: 'heart', i: r.i })
  } else if (s < FLIP_BACK_AT) wheel(c, b, ret, far, land.x, z, -r.dir)
  else {
    // Dizzy: sways, head rolling, arms out for balance; stumbles back to its act's place.
    const d = 1 - smoothstep(2.6, 2.9, s)
    const k = smoothstep(2.3, 2.9, s)
    const gap = Math.hypot(now.x - land.x, now.z - land.z)
    c.place(lerp(land.x, now.x, k), lerp(land.z, now.z, k))
    if (gap > 0.15 && k > 0 && k < 1) c.face(angleTo(land.x, land.z, now.x, now.z) * 0.8).walk(k * gap * STRIDE, 1)
    c.armsOut(0.7 * d).tilt(Math.sin(s * 7) * 0.3 * d)
    c.head.rotation.z = Math.sin(s * 9) * 0.4 * d
    P.marks.push({ kind: '?', i: r.i })
  }
}
