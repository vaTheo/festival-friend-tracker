// La parade, where everyone stands (spike scenarios/parade.ts placeOf and settle): the place of each
// person in the act of the group size, and the walk of a people change from where the OLD group had
// them (clicks before the change included) to their new place. The group before a change is itself a
// group with its own running change (`change.chained`), so a change during a walk goes on from where
// people really were. Pure numbers of (bounds, cast ids, change, time, clicks).
import { clamp, easeInOut, lerp, lerpAngle, smoothstep, TAU, type Spot, type TimedClick } from '@/domain/motion'
import { changeProgress, peopleDiff, type PeopleChange, type PeopleDiff } from '@/domain/scene-people'
import { STRIDE } from '@/features/scenes/engine/kit'
import type { Bounds } from '@/features/scenes/engine/scenario'
import { duoState, soloState } from './band'
import { actOf, centreX, family, indexClicks, turnSoft, type Act, type IndexedClick, type Place } from './common'
import { carrierPlace, dragonLoop } from './dragon'

/** Seconds the others take to walk to their new places at a change (newcomers from far take longer). */
export const WALK_S = 1.8
/** A newcomer walks in at most this fast (world units per second) before the 1.5 slack. */
const WALK_IN_SPEED = 2.8
/** Newcomers start this far past the visible edge. */
const OFFSTAGE = 0.7

/** Place of person i among n at time t with these clicks (no change walk). */
export function actPlace(b: Bounds, n: number, i: number, t: number, clicks: readonly IndexedClick[]): Place {
  const act = actOf(n)
  if (act === 'solo') return soloState(b, t, clicks).place
  if (act === 'duo') return duoState(b, t, clicks, b.characterScale).places[i]
  return carrierPlace(dragonLoop(b, n), b, n, i, t, clicks)
}
export const basePlace = (b: Bounds, n: number, i: number, t: number) => actPlace(b, n, i, t, [])

export interface Group {
  b: Bounds
  ids: readonly string[]
  n: number
  act: Act
  change: PeopleChange | null
  diff: PeopleDiff
  /** The group before the change (null without one). */
  prev: Group | null
  /** A kept click reacts on only while the act family stays (the dragon's trip works by person index). */
  keepOld: boolean
  /** Props change only between families: 5 <-> 6 keeps the same dragon (it reshapes, never regrows). */
  actChanged: boolean
  /** Per person: seconds of its change walk. */
  walkFor: number[]
}

export function makeGroup(b: Bounds, ids: readonly string[], change: PeopleChange | null): Group {
  const n = ids.length
  const act = actOf(n)
  const prev = change ? makeGroup(b, change.previous, change.chained) : null
  const keepOld = !prev || family(prev.act) === family(act)
  const g: Group = { b, ids, n, act, change, diff: peopleDiff(ids, change), prev, keepOld, actChanged: change !== null && !keepOld, walkFor: [] }
  g.walkFor = ids.map((_, i) => walkS(g, i))
  return g
}

/** A newcomer walks in at most ~2.8 units/s from its side: far places take longer than WALK_S. */
function walkS(g: Group, i: number): number {
  const { change } = g
  if (!change || g.diff.previousIndex[i] >= 0) return WALK_S
  const at = basePlace(g.b, g.n, i, change.at + WALK_S)
  return Math.max(WALK_S, (Math.abs(offstage(g, i, change.at).x - at.x) / WALK_IN_SPEED) * 1.5)
}

/** Clicks the act reacts to, by cast index: before the change only while the act family stays. */
export function actClicks(g: Group, clicks: readonly TimedClick[]): IndexedClick[] {
  const { change } = g
  return indexClicks(
    clicks.filter((c) => g.keepOld || !change || c.time >= change.at),
    g.ids,
  )
}

/** The clicks the group before the change saw (made before it). */
export function clicksBefore(g: Group, clicks: readonly TimedClick[]): TimedClick[] {
  const { change } = g
  return change ? clicks.filter((c) => c.time < change.at) : []
}

/** A newcomer enters from the side nearest its place at the change (fixed: its place moves). */
function offstage(g: Group, i: number, t: number): Spot {
  const { b, change } = g
  const at = basePlace(b, g.n, i, change ? change.at + WALK_S : t)
  return { x: at.x < centreX(b) ? -b.width / 2 - OFFSTAGE : b.width / 2 + OFFSTAGE, z: basePlace(b, g.n, i, t).z }
}

/** What was on screen: person i's place, its change walk included. */
export function placeAt(g: Group, i: number, t: number, clicks: readonly TimedClick[]): Place {
  return settle(g, i, actPlace(g.b, g.n, i, t, actClicks(g, clicks)), t, clicks)
}

/** Where person i walks from: its place in the OLD group at t (clicks before the change included). */
function fromOf(g: Group, i: number, t: number, clicks: readonly TimedClick[]): Place {
  const was = g.diff.previousIndex[i]
  if (was < 0 || !g.prev) return { ...offstage(g, i, t), face: 0 }
  return placeAt(g.prev, was, t, clicksBefore(g, clicks))
}

/** Overall way of person i's walk (fixed: a moving start and goal would swing it) and the turn side. */
function wayOf(g: Group, i: number, clicks: readonly TimedClick[]) {
  const { change } = g
  if (!change) return { way: 0, length: 0, turn: 0 }
  const a = fromOf(g, i, change.at, clicks)
  const z = basePlace(g.b, g.n, i, change.at + g.walkFor[i])
  const length = Math.hypot(z.x - a.x, z.z - a.z)
  const way = length > 1e-4 ? turnSoft(z.x - a.x, z.z - a.z, 0.4) : z.face
  return { way, length, turn: Math.atan2(Math.sin(z.face - way), Math.cos(z.face - way)) }
}

export interface Walk extends Place {
  moving: boolean
  /** Walk-cycle phase and swing while walking to the new place. */
  stride: number
  amount: number
}

/** Walks person i from where the old group had them to the act's place p (nothing teleports). */
export function settle(g: Group, i: number, p: Place, t: number, clicks: readonly TimedClick[]): Walk {
  const u = changeProgress(g.change, t, g.walkFor[i])
  if (u >= 1) return { ...p, moving: false, stride: 0, amount: 0 }
  const from = fromOf(g, i, t, clicks)
  const e = easeInOut(u)
  const dist = Math.hypot(p.x - from.x, p.z - from.z)
  // Facing the walk's overall way, only when there is a real way to walk; blended out at the end.
  const { way, length, turn } = wayOf(g, i, clicks)
  const wWay = smoothstep(0.05, 0.5, length) * (1 - smoothstep(0.75, 1, u))
  const x = lerp(from.x, p.x, e)
  const z = lerp(from.z, p.z, e)
  if (wWay <= 0) return { x, z, face: lerpAngle(from.face, p.face, e), moving: false, stride: 0, amount: 0 }
  // Turn from the way to the act's facing the side chosen at the change (never flips mid-turn).
  const d = p.face - way
  const rel = d - TAU * Math.round((d - turn) / TAU)
  return { x, z, face: way + rel * (1 - wWay), moving: true, stride: e * dist * STRIDE, amount: wWay }
}

/** Seconds new props take to grow in (and old ones to fold away) at a change of act. */
const GROW_S = 1.2

/** 0..1 growth of the new act's props after a change of act (1 when the act family stayed). */
export function grow(g: Group, t: number): number {
  return g.actChanged && g.change ? easeInOut(clamp((t - g.change.at) / GROW_S)) : 1
}
