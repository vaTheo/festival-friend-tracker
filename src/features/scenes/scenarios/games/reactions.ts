// La récré, what wraps the game (spike scenarios/games.ts): a people change is walked (newcomers jog
// in from beyond the nearest side waving, the others walk to their new places and wave, a click
// reaction running at the change ends first), and a group is its own cast plus the group before its
// change, recursively, so a chained change goes on walking. Clicks carry person ids; they become
// cast indices here (clicks older than a change are read in the cast before it). Pure in time.
import { clamp, easeInOut, lerp, yawTo, type Spot, type TimedClick } from '@/domain/motion'
import { FAREWELL_S, peopleDiff, type PeopleChange } from '@/domain/scene-people'
import type { Rng } from '@/domain/seed'
import { GOODBYE_WAVE_S } from '@/features/scenes/engine/kit'
import { camSide, type Character } from '@/features/scenes/engine/scenario'
import { EMPTY, travel, type Act, type End, type Frame, type Plan } from './acts'
import { clickFrame, CLICK, ALONE_BACK, type IndexedClick } from './clicks'
import { groupPlan } from './group'
import type { Layout } from './layout'
import { bubblesPlan, frisbeePlan } from './small'
import { tagPlan } from './tag'

/**
 * Seconds of the change walk and of a walk-in: the farewell's, so a second change during a walk
 * always finds the first one still chained to it (the cast change drops it after FAREWELL_S).
 */
export const CHANGE_S = FAREWELL_S
/** Depth of the walk off stage: in front of the side decor, behind the bank flowers. */
export const EXIT_Z = 0.78
/** Leaver walking speed off stage (world units per second), as the kit's goodbye. */
const LEAVE_SPEED = 3.2
/** Past the visible edge where newcomers start and leavers end (kit `goodbye` margin). */
const EXIT_MARGIN = 0.6
/** Most clicks one reaction may start from (each starts where the previous one had everyone). */
const MAX_DEPTH = 8

/** What every group of one stage shares: the layout and the plans, one per group size. */
export interface World {
  L: Layout
  rng(label: string): Rng
  plans: Map<number, Plan>
}

function planFor(W: World, count: number): Plan {
  const cached = W.plans.get(count)
  if (cached) return cached
  const p = count === 1 ? bubblesPlan(W.L) : count === 2 ? frisbeePlan(W.L, W.rng('frisbee')) : count <= 5 ? tagPlan(W.L, count, W.rng(`tag${count}`)) : groupPlan(W.L, count, W.rng(`group${count}`))
  W.plans.set(count, p)
  return p
}

interface Entry {
  i: number
  from: Spot
  to: Spot
}

/** A cast (`ids`) and the change that made it, with the group before that change. */
export interface Group {
  W: World
  ids: readonly string[]
  n: number
  change: PeopleChange | null
  /** The cast before `change` (with its own chained change), null without a change. */
  old: Group | null
  /** Per current index: its index in `old` (-1: a newcomer). */
  prevIndex: number[]
  /** Per old index: its index now (-1: a leaver). */
  newOf: number[]
  entries: Entry[]
  /** Who left, by id, with its index in `old`. */
  left: { id: string; was: number }[]
  /** The old scene at the change depends only on the clicks made before it: computed once per set of them. */
  cache: { key: string; hold: number; from: Map<string, Spot> } | null
}

export function makeGroup(W: World, ids: readonly string[], change: PeopleChange | null): Group {
  const n = ids.length
  const group: Group = { W, ids, n, change, old: null, prevIndex: ids.map((_, i) => i), newOf: [], entries: [], left: [], cache: null }
  if (!change) return group
  const diff = peopleDiff(ids, change)
  group.old = makeGroup(W, change.previous, change.chained)
  group.prevIndex = diff.previousIndex
  group.newOf = change.previous.map((id) => ids.indexOf(id))
  group.left = diff.left.map((id, k) => ({ id, was: diff.leftIndex[k] }))
  const at0 = n ? planFor(W, n).frame(change.at) : EMPTY
  const mid = W.L.mid
  group.entries = diff.newcomers.map((i) => {
    const to = at0.acts[i]
    return { i, from: { x: offX(W.L, to.x < mid ? -1 : 1), z: to.z }, to: { x: to.x, z: to.z } }
  })
  return group
}

/** Just past the visible edge on `side`. */
const offX = (L: Layout, side: number) => side * (L.bounds.width / 2 + EXIT_MARGIN)

/** The scene of group G at `time` with every click so far (by person id): the game, the change walk, the latest click. */
export function groupFrame(G: Group, time: number, clicks: readonly TimedClick[]): Frame {
  if (G.n === 0) return EMPTY
  const since = G.change ? clicks.filter((c) => c.time >= (G.change?.at ?? 0)) : clicks
  const nc = since.map((c) => ({ index: G.ids.indexOf(c.id), time: c.time }))
  return frameIn(G, clicks, time, nc, nc.length, 0)
}

/** Frame with clicks: the latest click wins; its reaction starts where the full frame had everyone. */
function frameIn(G: Group, clicks: readonly TimedClick[], time: number, nc: readonly IndexedClick[], upto: number, depth: number): Frame {
  let ci = -1
  for (let k = Math.min(upto, nc.length) - 1; k >= 0; k--) {
    if (nc[k].time <= time && nc[k].index >= 0 && nc[k].index < G.n) {
      ci = k
      break
    }
  }
  const b = baseFrame(G, time, clicks)
  if (ci < 0 || time - nc[ci].time >= CLICK.total || depth > MAX_DEPTH) return b
  const click = nc[ci]
  const start = frameIn(G, clicks, click.time, nc, ci, depth + 1)
  return clickFrame(G.W.L, click.index, start, time - click.time, b, time)
}

/** The old group's frame (its clicks are the ones made before the change). */
function oldFrame(G: Group, time: number, clicks: readonly TimedClick[]): Frame {
  const { old, change } = G
  if (!old || !change) return EMPTY
  return groupFrame(
    old,
    time,
    clicks.filter((c) => c.time < change.at),
  )
}

/** When the stayers start walking (a click reaction running at the change ends first), and where each leaver stood. */
function atChange(G: Group, clicks: readonly TimedClick[]): { hold: number; from: Map<string, Spot> } {
  const change = G.change
  if (!change || !G.old) return { hold: -Infinity, from: new Map() }
  const before = clicks.filter((c) => c.time < change.at && change.previous.includes(c.id))
  const key = before.map((c) => `${c.id}@${c.time}`).join(',')
  if (G.cache?.key === key) return G.cache
  const last = before[before.length - 1]
  const hold = last ? Math.max(change.at, last.time + (G.old.n === 1 ? ALONE_BACK : CLICK.laugh)) : change.at
  const old0 = G.left.length ? oldFrame(G, change.at, clicks) : EMPTY
  const from = new Map(G.left.map((l) => [l.id, { x: old0.acts[l.was]?.x ?? G.W.L.mid, z: old0.acts[l.was]?.z ?? 0 }]))
  G.cache = { key, hold, from }
  return G.cache
}

/** Where leaver `id` stood at the change (null: not a leaver of this group). */
export function leaverFrom(G: Group, id: string, clicks: readonly TimedClick[]): Spot | null {
  return atChange(G, clicks).from.get(id) ?? null
}

/** Side and length of a goodbye from `from`: the kit's timing, inside the farewell. */
export function leaveSpec(G: Group, from: Spot): { side: -1 | 1; totalS: number } {
  const side = from.x < G.W.L.mid ? -1 : 1
  const dist = Math.abs(offX(G.W.L, side) - from.x)
  return { side, totalS: Math.min(FAREWELL_S - 0.1, GOODBYE_WAVE_S + Math.max(1, dist / LEAVE_SPEED)) }
}

/** Where a leaver from `from` is at `time` (the path its goodbye takes), null once gone. */
function leaverSpot(G: Group, from: Spot, time: number): Spot | null {
  if (!G.change) return null
  const { side, totalS } = leaveSpec(G, from)
  const s = time - G.change.at
  if (s >= totalS) return null
  const u = clamp((s - GOODBYE_WAVE_S) / (totalS - GOODBYE_WAVE_S))
  return { x: lerp(from.x, offX(G.W.L, side), u), z: lerp(from.z, EXIT_Z, easeInOut(clamp(u * 3))) }
}

/** The game's frame, walked from the old group after a people change. */
function baseFrame(G: Group, time: number, clicks: readonly TimedClick[]): Frame {
  const f = G.n ? planFor(G.W, G.n).frame(time) : EMPTY
  const change = G.change
  // Before the change (a sampled past) the old group plays on, newcomers still off stage.
  if (!change) return f
  const { hold, from } = atChange(G, clicks)
  const settled = Math.max(hold, change.at) + CHANGE_S
  if (time >= settled) return f
  const held = time < hold ? oldFrame(G, time, clicks) : null
  const from0 = held ? EMPTY : oldFrame(G, hold, clicks)
  const u = clamp((time - hold) / CHANGE_S)
  const walkIn = clamp((time - change.at) / CHANGE_S)
  // The others wave at the first leaver while it is on stage, else at the first newcomer.
  const firstLeaver = G.left.length ? from.get(G.left[0].id) : undefined
  const entry = G.entries[0]
  const there = (firstLeaver ? leaverSpot(G, firstLeaver, time) : null) ?? (entry && walkIn < 1 ? { x: lerp(entry.from.x, entry.to.x, walkIn), z: entry.to.z } : null)
  const acts = f.acts.map((to, i): Act => {
    const e = G.entries.find((x) => x.i === i)
    if (e) return walkingIn(e, to, walkIn, time)
    const p = G.prevIndex[i]
    if (held) return held.acts[p]
    if (u >= 1) return to
    return stayer(from0.acts[p], to, u, there, time, i)
  })
  const props = held ? remapProps(G, held) : f
  // No game mark over a newcomer still walking in.
  const marks = props.marks.filter((mk) => !arriving(G, mk.i, walkIn))
  // Nor bubbles or a ribbon before the lone newcomer has arrived (it carries its wand in).
  const solo = G.n === 1 && arriving(G, 0, walkIn)
  return { ...props, marks, acts, bubbles: solo ? undefined : props.bubbles, ribbon: solo ? undefined : props.ribbon }
}

/** Is cast index i a newcomer still walking in (walk-in progress u)? */
function arriving(G: Group, i: number, u: number): boolean {
  return u < 1 && G.entries.some((e) => e.i === i)
}

/** A newcomer jogging in from beyond the side, waving, to its place in the game. */
function walkingIn(e: Entry, to: Act, u: number, time: number): Act {
  if (u >= 1) return to
  const a = travel(e.from, to, u, time, true)
  if (!a.moving) return { ...to, x: a.x, z: a.z }
  const side = camSide(a.yaw)
  return { ...a, pose: (c: Character) => c.walk(time * 15, 1).lean(0.15).wave(time, side) }
}

/** Someone who stays: walks from where it was to its new place (down from a mushroom first), waving at `there`. */
function stayer(from: Act, to: Act, u: number, there: Spot | null, time: number, i: number): Act {
  const a = travel(from, to, easeInOut(u), time, false)
  const y = from.y ? from.y * (1 - clamp(u * 5)) : 0
  if (!there) return a.moving ? { ...a, y } : { ...to, x: a.x, z: a.z, y }
  if (a.moving) {
    const side = camSide(a.yaw)
    const walk = a.pose
    return {
      ...a,
      y,
      pose: (c: Character) => {
        walk?.(c)
        c.wave(time, side)
      },
    }
  }
  const yaw = yawTo(a, there, 0.35)
  return { x: a.x, z: a.z, y, yaw, pose: (c: Character) => c.wave(time + i * 0.3, camSide(yaw)).bounce(time, 1, 0.6) }
}

/** Old-group props and marks with the new indices (a leaver's hand becomes the ground under it). */
function remapProps(G: Group, f: Frame): Frame {
  return {
    acts: [],
    marks: f.marks.flatMap((mk) => (G.newOf[mk.i] >= 0 ? [{ ...mk, i: G.newOf[mk.i] }] : [])),
    frisbee: f.frisbee && { ...f.frisbee, a: remapEnd(G, f, f.frisbee.a), b: remapEnd(G, f, f.frisbee.b) },
    pole: f.pole && { a: remapEnd(G, f, f.pole.a), b: remapEnd(G, f, f.pole.b) },
    bubbles: f.bubbles,
    ribbon: f.ribbon && G.newOf[f.ribbon.i] >= 0 ? { ...f.ribbon, i: G.newOf[f.ribbon.i] } : undefined,
    rps: f.rps?.flatMap((r) => (G.newOf[r.i] >= 0 ? [{ ...r, i: G.newOf[r.i] }] : [])),
  }
}

function remapEnd(G: Group, f: Frame, e: End): End {
  if ('i' in e) {
    const now = G.newOf[e.i]
    return now >= 0 ? { i: now, side: e.side } : { p: [f.acts[e.i].x + 0.2, 0.03, f.acts[e.i].z + 0.3] }
  }
  if ('p' in e) return e
  return { from: remapEnd(G, f, e.from), to: remapEnd(G, f, e.to), u: e.u }
}
