// Le camp, what wraps the act (spike scenarios/camp.ts): a people change is walked, never teleported
// (newcomers walk in from the nearest side, the others walk to their new places, then turn and wave;
// a leaver waves and walks off, out of the hammock or up from its cushion first), and a click is a
// reaction (asleep: falls out of the hammock; awake: calls, the nearest friends run in for a hug;
// alone: nobody comes, a self-hug). A chained change is walked too: the old cast at a change is
// posed with its own running change. Every state is a pure function of (plan, clicks, time).
import { clamp, easeInOut, mixSpot, yawTo, type Spot, type TimedClick } from '@/domain/motion'
import { peopleDiff, type PeopleChange } from '@/domain/scene-people'
import { goodbyeExit, goodbyeTotal, type GoodbyeEdges } from '@/features/scenes/engine/kit'
import { act } from './acts'
import { clampSpot, clearOfFire, type Marks } from './layout'
import { at, lying, outOfHammock, plus, say, walking, type St } from './state'

/** Seconds a leaver waves on the spot before walking off. */
export const BYE_WAVE_S = 0.9
/** The others wave at a newcomer (or a leaver) until this long after the change. */
const WAVE_S = 2.6
const GROUP_S = 3.8
const ALONE_S = 5.2
const WAKE_S = 3.4
/** Friends farther than this from a call do not come. */
const CALL_RANGE = 4.5
/** Clicks older than the last few are over: a reaction lasts at most WAKE_S... ALONE_S. */
const CLICK_DEPTH = 8

interface Move {
  from: Spot
  /** Index in the old cast, -1 for a newcomer. */
  was: number
  moving: boolean
  duration: number
}

/** A person who left: posed with the kit's `goodbye` from `from`, after a first beat out of the hammock or up. */
export interface Leaver {
  id: string
  change: PeopleChange
  /** Its state in the old cast at the change. */
  old: St
  lying: boolean
  sitting: boolean
  from: Spot
  totalS: number
}

/** A cast and its running change, the old cast (with its own change) below it. */
export interface Plan {
  L: Marks
  n: number
  ids: readonly string[]
  change: PeopleChange | null
  old: Plan | null
  moves: (Move | null)[]
  leavers: Leaver[]
  byeEnd: number
  firstNew: number
}

export function castPlan(L: Marks, ids: readonly string[], change: PeopleChange | null): Plan {
  const n = ids.length
  const old = change ? castPlan(L, change.previous, change.chained) : null
  const tc = change?.at ?? -Infinity
  const diff = peopleDiff(ids, change)
  const leavers = old && change ? diff.left.map((id, k) => leaverOf(L, old, change, id, diff.leftIndex[k])) : []
  const moves = ids.map((_, i): Move | null => {
    if (!old) return null
    const target = act(L, n, i, tc)
    const was = diff.previousIndex[i]
    const from: Spot = was < 0 ? { x: target.x < L.cx ? -L.half - 0.7 : L.half + 0.7, z: target.z } : base(old, was, tc)
    const d = Math.hypot(target.x - from.x, target.z - from.z)
    return { from: { x: from.x, z: from.z }, was, moving: d > 0.02, duration: clamp(d / 2.6, 1.2, 5) }
  })
  return { L, n, ids, change, old, moves, leavers, byeEnd: leavers.reduce((e, l) => Math.max(e, tc + l.totalS), -Infinity), firstNew: diff.newcomers[0] ?? -1 }
}

function leaverOf(L: Marks, old: Plan, change: PeopleChange, id: string, index: number): Leaver {
  const st = base(old, index, change.at)
  const isLying = lying(st)
  const from = clampSpot(L, isLying ? outOfHammock(st) : st)
  // The kit's own timing: the drawn leaver (kit goodbye) and the others' wave target stay in step.
  return { id, change, old: st, lying: isLying, sitting: st.mode === 'sit', from, totalS: goodbyeTotal(from, edges(L), BYE_WAVE_S) }
}

const edges = (L: Marks): GoodbyeEdges => ({ left: L.left, right: L.right, width: L.half * 2 })

/** The leaver of person `id` in this change or a chained one still running. */
export function leaverIn(P: Plan | null, id: string): Leaver | null {
  for (let p = P; p; p = p.old) {
    const found = p.leavers.find((l) => l.id === id)
    if (found) return found
  }
  return null
}

/** Where a leaver is at t: the same path as the kit `goodbye` (wave on the spot, then straight off). */
function leaverAt(L: Marks, l: Leaver, t: number): Spot {
  const u = clamp((t - l.change.at - BYE_WAVE_S) / Math.max(0.1, l.totalS - BYE_WAVE_S))
  return mixSpot(l.from, goodbyeExit(l.from, edges(L)), u)
}

/** The leaver still on stage nearest in x to `me` (several may leave in one change), or null. */
function nearestLeaver(P: Plan, me: Spot, t: number): Spot | null {
  let best: Spot | null = null
  for (const l of P.leavers) {
    if (t >= l.change.at + l.totalS) continue
    const s = leaverAt(P.L, l, t)
    if (!best || Math.abs(s.x - me.x) < Math.abs(best.x - me.x)) best = s
  }
  return best
}

/** Person `i` at `t` without clicks: the act, wrapped by the change walk and the welcome wave. */
export function base(P: Plan, i: number, t: number): St {
  const mv = P.moves[i]
  const tc = P.change?.at ?? -Infinity
  // Before the change (a kept click from then): the old cast, or off stage for a newcomer.
  if (mv && P.old && t < tc) return mv.was >= 0 ? base(P.old, mv.was, t) : at(mv.from, 0, 'stand')
  const st = act(P.L, P.n, i, t)
  const waveUntil = Math.max(tc + WAVE_S, P.byeEnd)
  if (!mv || t >= waveUntil + mv.duration) return st
  const u = (t - tc) / mv.duration
  if (mv.moving && u < 1) return walking(mv.from, st, easeInOut(clamp(u)), mv.duration > 2.5)
  // In place: turn to the newcomer (or to the one leaving, as it goes) and wave.
  if (t > waveUntil) return st
  const look = P.firstNew >= 0 && P.firstNew !== i ? base(P, P.firstNew, t) : nearestLeaver(P, st, t)
  if (!look) return st
  return plus({ ...st, yaw: st.mode === 'sit' ? st.yaw : yawTo(st, look, 0.4) }, { k: 'greet', at: { x: look.x, z: look.z }, i })
}

// ---------------------------------------------------------------- clicks

interface IndexedClick {
  /** Cast index, -1 for someone not in this cast (ignored). */
  index: number
  time: number
}

interface Reaction {
  t0: number
  c: number
  kind: 'group' | 'alone' | 'sleep'
  /** Where the clicked one calls from (it hops there from M, its place at the click). */
  P: Spot
  M: Spot
  sleepSt: St | null
  from: Spot[]
  hug: Map<number, Spot>
  nearest: number
  duration: number
}

/** One frame's click context: reactions are worked out once per frame (pure recursion, cached). */
export interface Clicks {
  plan: Plan
  clicks: IndexedClick[]
  first: number
  cache: Map<number, Reaction>
}

export function clicksFor(plan: Plan, clicks: readonly TimedClick[]): Clicks {
  return { plan, clicks: clicks.map((c) => ({ index: plan.ids.indexOf(c.id), time: c.time })), first: Math.max(0, clicks.length - CLICK_DEPTH), cache: new Map() }
}

/** Person `i` at `t` with the clicks up to index `k`: latest wins, a reaction starts from where everyone was. */
export function stateAt(F: Clicks, i: number, t: number, k = F.clicks.length - 1): St {
  while (k >= F.first && (F.clicks[k].time > t || F.clicks[k].index < 0)) k--
  if (k < F.first) return base(F.plan, i, t)
  const r = reaction(F, k)
  const u = t - r.t0
  if (u >= r.duration) return stateAt(F, i, t, k - 1)
  return react(F, r, i, t, u, k)
}

function reaction(F: Clicks, k: number): Reaction {
  const hit = F.cache.get(k)
  if (hit) return hit
  const { L } = F.plan
  const c = F.clicks[k].index
  const t0 = F.clicks[k].time
  const before = F.plan.ids.map((_, j) => stateAt(F, j, t0, k - 1))
  const me = before[c]
  // Anyone in the hammock (asleep or lounging) is startled out of it.
  const r = lying(me) ? { t0, c, kind: 'sleep' as const, P: me, M: me, sleepSt: me, from: before, hug: new Map<number, Spot>(), nearest: -1, duration: WAKE_S } : callFor(L, before, c, t0)
  F.cache.set(k, r)
  return r
}

/** An awake friend calls: up to three of the nearest awake friends on stage come for a hug. */
function callFor(L: Marks, before: readonly St[], c: number, t0: number): Reaction {
  const me = before[c]
  // Feet stay on stage first: on the smallest stages the fire's clear ring is wider than the stage.
  const P = clampSpot(L, clearOfFire(L, me))
  const from = before.map((s) => (lying(s) ? outOfHammock(s) : { x: s.x, z: s.z }))
  const near = from
    .map((s, j) => ({ j, d: Math.hypot(s.x - P.x, s.z - P.z) }))
    // A friend lying in the hammock stays there (it would pop upright out of it).
    .filter((e) => e.j !== c && !lying(before[e.j]) && e.d < CALL_RANGE && from[e.j].x > L.left - 0.05 && from[e.j].x < L.right + 0.05)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((e) => e.j)
  const slots = hugSlots(L, P, near.length, near.length === 1 ? from[near[0]].x < P.x : false).map((s) => clampSpot(L, clearOfFire(L, s)))
  slots.sort((a, b) => a.x - b.x)
  const hug = new Map<number, Spot>()
  ;[...near].sort((a, b) => from[a].x - from[b].x).forEach((j, q) => hug.set(j, slots[q]))
  const M = { x: me.x, z: me.z }
  if (near.length === 0) return { t0, c, kind: 'alone', P, M, sleepSt: null, from, hug, nearest: -1, duration: ALONE_S }
  return { t0, c, kind: 'group', P, M, sleepSt: null, from, hug, nearest: near[0], duration: GROUP_S }
}

/** Hug places round P: one friend on its own side, two at both sides, three with one behind (in front when P is already at the back). */
function hugSlots(L: Marks, P: Spot, count: number, fromLeft: boolean): Spot[] {
  if (count <= 1) return [{ x: P.x + (fromLeft ? -0.45 : 0.45), z: P.z + 0.05 }]
  const sides = [
    { x: P.x - 0.5, z: P.z + 0.05 },
    { x: P.x + 0.5, z: P.z + 0.05 },
  ]
  // Never deeper than the lost friend's hiding place, the deepest spot of the camp (behind the tent on one day).
  const behind = P.z - 0.4
  return count === 2 ? sides : [...sides, { x: P.x, z: behind < L.lost.z ? P.z + 0.4 : behind }]
}

function react(F: Clicks, r: Reaction, i: number, t: number, u: number, k: number): St {
  if (r.kind === 'sleep') return i === r.c && r.sleepSt ? wake(F, r.sleepSt, i, t, u, k) : stateAt(F, i, t, k - 1)
  if (i === r.c) return u > r.duration - 0.8 ? backTo(F, r, r.P, i, t, u, k) : caller(r, u)
  const H = r.hug.get(i)
  if (r.kind === 'group' && H) {
    const from = r.from[i]
    if (u > r.duration - 0.8) return backTo(F, r, H, i, t, u, k)
    if (u < 0.6) return at(from, yawTo(from, r.P, 0.3), 'stand', { k: 'hop', u: u / 0.6, h: 0.15 }, { k: 'look', at: r.P })
    if (u < 1.6) return walking(from, H, u - 0.6, true)
    return at(H, yawTo(H, r.P, 0.45), 'stand', { k: 'hug', sway: 1 })
  }
  // Everyone else keeps going but turns the head towards the call.
  return plus(stateAt(F, i, t, k - 1), { k: 'look', at: r.P })
}

/** Back to whatever the act is doing now, over the reaction's last 0.8 s. */
function backTo(F: Clicks, r: Reaction, from: Spot, i: number, t: number, u: number, k: number): St {
  return walking(from, stateAt(F, i, t, k - 1), (u - (r.duration - 0.8)) / 0.8)
}

/** The clicked one: hops forward, waves both arms with "!", then the hug (or, alone, looks round, shrugs, hugs itself). */
function caller(r: Reaction, u: number): St {
  if (u < 0.3) return at(mixSpot(r.M, r.P, u / 0.3), 0, 'stand', { k: 'hop', u: u / 0.3, h: 0.25 })
  if (r.kind === 'alone') {
    if (u < 1.5) return say(at(r.P, 0, 'stand', { k: 'call' }), '!')
    if (u < 2.3) return say(at(r.P, 0, 'stand', { k: 'lookRound', head: Math.sin((u - 1.5) * 8) * 0.9 }), '?')
    if (u < 3.0) return at(r.P, 0, 'stand', { k: 'shrug', v: Math.sin(Math.PI * clamp((u - 2.3) / 0.7)) })
    return say(at(r.P, 0, 'stand', { k: 'selfHug' }), 'heart', 0.05, 0)
  }
  if (u < 1.6) return say(at(r.P, 0, 'stand', { k: 'call' }, { k: 'look', at: r.from[r.nearest] }), '!')
  return say(at(r.P, 0, 'stand', { k: 'hugged', up: 0.6, squash: 0.08 }), 'heart', 0.05, 0)
}

/** Clicked in the hammock: wakes with a start, flips out, sits dazed on the ground, then climbs back in (or walks off). */
function wake(F: Clicks, s: St, i: number, t: number, u: number, k: number): St {
  const ground: Spot = { x: s.x, z: s.z + 0.6 }
  if (u < 0.35) return say(at(s, s.yaw, 'lie', { k: 'startle', u }), '!', 0.1)
  if (u < 0.8) {
    const v = (u - 0.35) / 0.45
    return say(at(mixSpot(s, ground, v), s.yaw, 'lie', { k: 'fallOut', v }), '!', 0.1)
  }
  if (u < 2.3) return say(at(ground, 0, 'sit', { k: 'dazedGround', early: u < 0.95 }), '?')
  const target = stateAt(F, i, t, k - 1)
  const v = (u - 2.3) / (WAKE_S - 2.3)
  if (!lying(target)) return walking(ground, target, v)
  return at(mixSpot(ground, target, easeInOut(v)), target.yaw, 'lie', { k: 'lie', amount: easeInOut(v), lift: Math.sin(Math.PI * v) * 0.3 })
}
