/**
 * Scene description of one stage (data-model.md "SceneSpec", research R9): pure and seeded from
 * the festival, so a stage looks the same on every reload, size and screenshot (FR-014, SC-006).
 */
import { barColors } from '@/domain/bar-colors'
import { SCENE_OUTFITS, SKY_CIRCUS, SKY_DANCEFLOOR, SKY_RIVER } from '@/domain/golden-hour'
import type { Sky } from '@/domain/golden-hour'
import { fnv1a, mulberry32, pick, range, shuffle } from '@/domain/seed'
import type { Rng } from '@/domain/seed'

export type SceneKind = 'dancefloor' | 'circus' | 'river'
export type Activity =
  | 'stomper' | 'armsUp' | 'spinner' | 'waver' | 'clapper' | 'shuffler' | 'totem' | 'dj'
  | 'juggler' | 'poi' | 'hoop' | 'stilts' | 'slackline' | 'drums' | 'lyra'
  | 'swimmer' | 'paddle' | 'cannonball' | 'hammock' | 'tent' | 'guitar'
export type Prop =
  | 'canopy' | 'sails' | 'speakers' | 'flags' | 'mandala'
  | 'bigTop' | 'festoon' | 'ring'
  | 'water' | 'jetty' | 'tipis' | 'bushes' | 'campfire'
export type Gag = 'confetti' | 'cannonballSplash' | 'slacklineFall' | 'jugglerDrop'
export type Accessory = 'none' | 'crown' | 'bandana' | 'hat' | 'fringe'

export interface SceneInput {
  festivalId: string
  camping: boolean
  musicStyle: string
  /** Exact `Person.color` of the people coming, in display order. */
  attendeeColors: string[]
  /** Week-row part of the festival; -1 is the card stage. */
  segment: number
  days: number
  /** Governor cap; always wins over the count rule. */
  maxCharacters?: number
}

export interface CharacterSpec {
  activity: Activity
  x: number
  depth: number
  outfit: string
  attendee: number | null
  accessory: Accessory
  phase: number
  speed: number
}

export interface SceneSpec {
  kind: SceneKind
  kindFromRule: boolean
  sky: Sky
  sunX: number
  characters: CharacterSpec[]
  props: Prop[]
  stillTime: number
  gags: { kind: Gag; at: number }[]
}

const KINDS: readonly SceneKind[] = ['dancefloor', 'circus', 'river']

const SKIES: Record<SceneKind, Sky> = {
  dancefloor: SKY_DANCEFLOOR,
  circus: SKY_CIRCUS,
  river: SKY_RIVER,
}

// The dj is placed by hand on dancefloor, so it is not in the crowd pool.
const ACTIVITIES: Record<SceneKind, readonly Activity[]> = {
  dancefloor: ['stomper', 'armsUp', 'spinner', 'waver', 'clapper', 'shuffler', 'stomper', 'armsUp', 'totem'],
  circus: ['juggler', 'poi', 'hoop', 'stilts', 'slackline', 'drums', 'lyra', 'poi'],
  river: ['swimmer', 'paddle', 'cannonball', 'hammock', 'tent', 'guitar', 'swimmer'],
}

// Mock-up `ONCE` rule (one totem: "never a forest"); a repeat falls back to the least used
// repeatable activity, so a 15-strong crowd mixes every move instead of piling up stompers.
const ONCE = new Set<Activity>(['totem', 'stilts', 'slackline', 'drums', 'lyra', 'cannonball', 'hammock'])

const IN_WATER = new Set<Activity>(['swimmer', 'paddle', 'cannonball'])

// T081 (owner: "add more dancers", beauty before speed): a dancefloor reads as a packed party (8 on
// two days, 20 on five, 28 on a full week: our rows are far lower than the mock-up's, so its 15
// looked sparse); circus acts and campers need more room each, so they grow less. Per kind:
// `oneDay` or `oneDay + 1` on one day, else clamp(round(days × perDay), min, row), and `card` on
// the card stage (a sheet about a week wide but shorter). Governor level 1 still caps all of it.
const COUNTS: Record<SceneKind, { perDay: number; min: number; row: number; card: number; oneDay: number }> = {
  dancefloor: { perDay: 4, min: 6, row: 28, card: 16, oneDay: 4 },
  circus: { perDay: 1.7, min: 4, row: 11, card: 8, oneDay: 2 },
  river: { perDay: 2, min: 4, row: 13, card: 9, oneDay: 2 },
}

// Activities, outfits and accessories are drawn for this many slots whatever the count, so a kind
// change (other count) never shifts the outfit colours or anything drawn after them.
const SLOTS = Math.max(...Object.values(COUNTS).map((count) => count.row))

// Dancefloor crowd on three depth rows (mock-up `rows`): front, middle, back, ± a little jitter.
// Rows cycle along the x order, so neighbours stand staggered and the back row peeks between.
const DANCE_ROWS = [0.05, 0.32, 0.62] as const
const ROW_JITTER = 0.05

const ACCESSORIES: Record<SceneKind, readonly Accessory[]> = {
  dancefloor: ['none', 'none', 'bandana', 'crown'],
  circus: ['crown', 'fringe', 'hat', 'none'],
  river: ['hat', 'none', 'bandana', 'none'],
}

// At most PROP_DRAWS optional props per kind; the mock-up's circus has only the festoon.
const PROPS: Record<SceneKind, { always: readonly Prop[]; maybe: readonly [Prop, number][] }> = {
  dancefloor: { always: ['canopy', 'speakers'], maybe: [['sails', 0.85], ['flags', 0.7], ['mandala', 0.5]] },
  circus: { always: ['bigTop', 'ring'], maybe: [['festoon', 0.8]] },
  river: { always: ['water', 'tipis'], maybe: [['bushes', 0.8], ['jetty', 0.6], ['campfire', 0.6]] },
}

const PROP_DRAWS = 3

const GAGS: Record<SceneKind, readonly Gag[]> = {
  dancefloor: ['confetti'],
  circus: ['slacklineFall', 'jugglerDrop'],
  river: ['cannonballSplash'],
}

const PSY = /\b(psy|psytrance|psy trance|trance|goa|progressive trance)\b/

export function isPsyStyle(musicStyle: string): boolean {
  const words = musicStyle
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
  return PSY.test(words)
}

/** Always consumes one draw, so a rule change never shifts what the generator yields next. */
export function sceneKind(
  camping: boolean,
  musicStyle: string,
  rng: Rng,
): { kind: SceneKind; fromRule: boolean } {
  const rolled = pick(rng, KINDS)
  if (camping) return { kind: 'river', fromRule: true }
  if (isPsyStyle(musicStyle)) return { kind: 'dancefloor', fromRule: true }
  return { kind: rolled, fromRule: false }
}

function hex(channels: number[]): string {
  return '#' + channels.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** `base` moved `amount` of the way toward `toward`, in sRGB channels (the mock-up mixes in linear
 *  space through THREE.Color; the drift is a few units per channel, checked on the screenshots). */
function mix(base: string, toward: string, amount: number): string {
  const channel = (color: string, i: number) => parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16)
  return hex([0, 1, 2].map((i) => channel(base, i) + (channel(toward, i) - channel(base, i)) * amount))
}

function characterCount(input: SceneInput, kind: SceneKind, rng: Rng): number {
  const rule = COUNTS[kind]
  const cap = input.segment === -1 ? rule.card : rule.row
  // Drawn even when unused so the draws after it keep their stream positions.
  const oneDay = rule.oneDay + (rng() < 0.5 ? 0 : 1)
  const count = input.days <= 1 ? oneDay : Math.min(cap, Math.max(rule.min, Math.round(input.days * rule.perDay)))
  return Math.max(0, Math.min(count, input.maxCharacters ?? cap))
}

function drawActivity(kind: SceneKind, used: Map<Activity, number>, rng: Rng): Activity {
  const pool = ACTIVITIES[kind]
  const drawn = pick(rng, pool)
  if (!ONCE.has(drawn) || !used.has(drawn)) return drawn
  const uses = (activity: Activity) => used.get(activity) ?? 0
  return pool.filter((activity) => !ONCE.has(activity)).reduce((least, a) => (uses(a) < uses(least) ? a : least))
}

/** Depth from one draw: a dancefloor dancer keeps to its row (its x order `slot` modulo 3). */
function drawDepth(kind: SceneKind, activity: Activity, slot: number, rng: Rng): number {
  if (activity === 'dj') return range(rng, 0.8, 0.9)
  if (kind === 'river') return IN_WATER.has(activity) ? range(rng, 0, 0.2) : range(rng, 0.45, 0.75)
  if (kind === 'circus') return range(rng, 0.2, 0.6)
  return DANCE_ROWS[slot % DANCE_ROWS.length] + range(rng, -ROW_JITTER, ROW_JITTER)
}

function gagSchedule(input: SceneInput, kind: SceneKind): { kind: Gag; at: number }[] {
  // Own stream (R9): a new gag type or a different scene draw never moves the schedule.
  const rng = mulberry32(fnv1a(input.festivalId + ':' + input.segment + ':gags'))
  const gags: { kind: Gag; at: number }[] = []
  for (let at = range(rng, 20, 60); at < 600; at += range(rng, 40, 80)) {
    gags.push({ kind: pick(rng, GAGS[kind]), at: Math.round(at * 10) / 10 })
  }
  return gags
}

/**
 * Draw order is fixed (R9): sun, still pose, count, activities, outfits, attendees, accessories,
 * props, positions, phase and speed. The kind comes from the festival alone, so every row and the
 * card stage of one festival share it (FR-013, Story 5) and editing it shifts no other draw.
 */
export function sceneSpec(input: SceneInput): SceneSpec {
  const { kind, fromRule } = sceneKind(input.camping, input.musicStyle, mulberry32(fnv1a(input.festivalId)))
  const rng = mulberry32(fnv1a(input.festivalId + ':' + input.segment))
  const bar = barColors(input.festivalId)
  const base = SKIES[kind]
  const sky: Sky = { ...base, mid: mix(base.mid, bar.to, 0.25), low: mix(base.low, bar.from, 0.2) }

  const sunX = range(rng, 0.25, 0.75)
  const stillTime = range(rng, 1.5, 3.5)
  const count = characterCount(input, kind, rng)

  const used = new Map<Activity, number>()
  const activities = Array.from({ length: SLOTS }, (_, i) => {
    const drawn = drawActivity(kind, used, rng)
    // Dancefloor always has exactly one dj, counted in the total.
    const activity = kind === 'dancefloor' && i === 0 ? 'dj' : drawn
    used.set(activity, (used.get(activity) ?? 0) + 1)
    return activity
  }).slice(0, count)
  const outfits: string[] = Array.from({ length: SLOTS }, () => pick(rng, SCENE_OUTFITS)).slice(0, count)
  // Only attendee characters wear a person colour (FR-019); extra attendees get no character.
  // Shuffled over every slot (constant draws), so the accessories after it never depend on the count.
  const slots = shuffle(rng, Array.from({ length: SLOTS }, (_, i) => i)).filter((slot) => slot < count)
  const attendees: (number | null)[] = activities.map(() => null)
  slots.slice(0, input.attendeeColors.length).forEach((slot, person) => {
    attendees[slot] = person
    outfits[slot] = input.attendeeColors[person]
  })
  const accessories = Array.from({ length: SLOTS }, () => pick(rng, ACCESSORIES[kind])).slice(0, count)

  const props: Prop[] = [...PROPS[kind].always]
  // Every kind takes PROP_DRAWS draws, so the positions after them never depend on the kind.
  for (let i = 0; i < PROP_DRAWS; i++) {
    const roll = rng()
    const optional = PROPS[kind].maybe[i]
    if (optional && roll < optional[1]) props.push(optional[0])
  }

  const characters = activities.map((activity, i): CharacterSpec => {
    const jitter = range(rng, -0.3, 0.3) / count
    const x = activity === 'dj' ? sunX : Math.min(1, Math.max(0, (slots.indexOf(i) + 0.5) / count + jitter))
    return {
      activity,
      x,
      depth: drawDepth(kind, activity, slots.indexOf(i), rng),
      outfit: outfits[i],
      attendee: attendees[i],
      accessory: accessories[i],
      phase: range(rng, 0, 2 * Math.PI),
      speed: range(rng, 0.8, 1.2),
    }
  })

  return { kind, kindFromRule: fromRule, sky, sunX, characters, props, stillTime, gags: gagSchedule(input, kind) }
}

export function sameRecord<T extends object>(a: T, b: T): boolean {
  const keys = Object.keys(a) as (keyof T)[]
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key])
}

/**
 * True when `a` and `b` draw the same stage except for who wears which shirt: an attendance change
 * moves only `outfit` and `attendee` (every draw is constant, see `slots`), so the engine recolours
 * the built stage in place instead of rebuilding it (003 perf pass R4).
 */
export function sameSceneButOutfits(a: SceneSpec, b: SceneSpec): boolean {
  if (a === b) return true
  if (a.kind !== b.kind || a.kindFromRule !== b.kindFromRule || a.sunX !== b.sunX || a.stillTime !== b.stillTime) return false
  if (!sameRecord(a.sky, b.sky) || a.characters.length !== b.characters.length) return false
  if (a.props.length !== b.props.length || a.props.some((prop, i) => prop !== b.props[i])) return false
  if (a.gags.length !== b.gags.length || a.gags.some((gag, i) => !sameRecord(gag, b.gags[i]))) return false
  return a.characters.every((character, i) => sameRecord({ ...character, outfit: '', attendee: null }, { ...b.characters[i], outfit: '', attendee: null }))
}
