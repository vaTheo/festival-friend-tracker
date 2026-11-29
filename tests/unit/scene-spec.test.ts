import { describe, expect, test } from 'vitest'
import { barColors } from '@/domain/bar-colors'
import { SCENE_OUTFITS, SKY_CIRCUS, SKY_DANCEFLOOR, SKY_RIVER } from '@/domain/golden-hour'
import type { Sky } from '@/domain/golden-hour'
import { PERSON_COLORS } from '@/domain/palette'
import { isPsyStyle, sameSceneButOutfits, sceneKind, sceneSpec } from '@/domain/scene-spec'
import type { SceneInput, SceneKind, SceneSpec } from '@/domain/scene-spec'
import { mulberry32 } from '@/domain/seed'
import { festivals } from '../e2e/fixtures'

// data-model.md "SceneSpec": every validation rule there is one test here (FR-013, FR-014,
// FR-019, FR-031, FR-032, SC-006). The spec is pure and seeded, so equal inputs pin equal scenes.

const KINDS: SceneKind[] = ['dancefloor', 'circus', 'river']

const SKIES: Record<SceneKind, Sky> = {
  dancefloor: SKY_DANCEFLOOR,
  circus: SKY_CIRCUS,
  river: SKY_RIVER,
}

const ACTIVITIES: Record<SceneKind, string[]> = {
  dancefloor: ['stomper', 'armsUp', 'spinner', 'waver', 'clapper', 'shuffler', 'totem', 'dj'],
  circus: ['juggler', 'poi', 'hoop', 'stilts', 'slackline', 'drums', 'lyra'],
  river: ['swimmer', 'paddle', 'cannonball', 'hammock', 'tent', 'guitar'],
}

const PROPS: Record<SceneKind, string[]> = {
  dancefloor: ['canopy', 'sails', 'speakers', 'flags', 'mandala'],
  circus: ['bigTop', 'festoon', 'ring'],
  river: ['water', 'jetty', 'tipis', 'bushes', 'campfire'],
}

const GAGS: Record<SceneKind, string[]> = {
  dancefloor: ['confetti'],
  circus: ['slacklineFall', 'jugglerDrop'],
  river: ['cannonballSplash'],
}

const ACCESSORIES = ['none', 'crown', 'bandana', 'hat', 'fringe']

const IDS = Array.from({ length: 40 }, (_, i) => `festival-${i}`)

function input(overrides: Partial<SceneInput> = {}): SceneInput {
  return {
    festivalId: 'hadra',
    camping: false,
    musicStyle: 'Psytrance',
    attendeeColors: [],
    segment: 0,
    days: 7,
    ...overrides,
  }
}

/** An input that gives `kind` by rule (river, dancefloor) or may roll it (circus). */
function rolled(festivalId: string, kind: SceneKind): SceneInput {
  return input({
    festivalId,
    camping: kind === 'river',
    musicStyle: kind === 'dancefloor' ? 'Psytrance' : 'Rock',
  })
}

function findId(predicate: (id: string) => boolean): string {
  const id = IDS.find(predicate)
  if (id === undefined) throw new Error('no seeded id matches')
  return id
}

/** One spec per kind, forced by the rules or found by scanning seeded ids. */
function specOfKind(kind: SceneKind, overrides: Partial<SceneInput> = {}): SceneSpec {
  if (kind === 'river') return sceneSpec(input({ camping: true, ...overrides }))
  if (kind === 'dancefloor') return sceneSpec(input({ musicStyle: 'Psytrance', ...overrides }))
  for (const festivalId of IDS) {
    const spec = sceneSpec(input({ festivalId, musicStyle: 'Rock', ...overrides }))
    if (spec.kind === kind) return spec
  }
  throw new Error(`no seeded id rolls ${kind}`)
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

function distance(a: string, b: string): number {
  const [x, y] = [rgb(a), rgb(b)]
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}

/** `mixed` lies between `base` and `toward` channel by channel, and nearer `base` (≤ 50 % mix). */
function expectMixedToward(mixed: string, base: string, toward: string) {
  expect(mixed).toMatch(/^#[0-9A-F]{6}$/)
  const [m, a, b] = [rgb(mixed), rgb(base), rgb(toward)]
  m.forEach((channel, i) => {
    expect(channel).toBeGreaterThanOrEqual(Math.min(a[i], b[i]) - 1)
    expect(channel).toBeLessThanOrEqual(Math.max(a[i], b[i]) + 1)
  })
  expect(distance(mixed, base)).toBeLessThanOrEqual(distance(mixed, toward))
}

describe('isPsyStyle', () => {
  // Given the psy examples of data-model.md, in any case and with separators
  // When the style is tested
  // Then each one is psy
  test.each(['Psytrance', 'PSYTRANCE', 'psy-trance', 'Goa / Trance', 'Progressive trance'])(
    '%s is psy',
    (style) => {
      expect(isPsyStyle(style)).toBe(true)
    },
  )

  // Given the non-psy examples of data-model.md, accents and the empty style included
  // When the style is tested
  // Then none of them is psy
  test.each(['Électro', 'Rock', ''])('"%s" is not psy', (style) => {
    expect(isPsyStyle(style)).toBe(false)
  })

  // Given accented and padded variants of a psy word
  // When the style is tested
  // Then accents and spaces are ignored
  test('ignores accents and surrounding spaces', () => {
    expect(isPsyStyle('  Psÿtrance ')).toBe(true)
    expect(isPsyStyle('TRANCE')).toBe(true)
  })
})

describe('sceneKind', () => {
  // Given a camping festival, whatever its style
  // When the kind is chosen
  // Then it is river, decided by the rule
  test('camping gives river by rule', () => {
    for (const style of ['Psytrance', 'Rock', '']) {
      expect(sceneKind(true, style, mulberry32(1))).toEqual({ kind: 'river', fromRule: true })
    }
  })

  // Given a festival without camping and a psy style
  // When the kind is chosen
  // Then it is dancefloor, decided by the rule
  test('psy style without camping gives dancefloor by rule', () => {
    expect(sceneKind(false, 'Goa / Trance', mulberry32(7))).toEqual({
      kind: 'dancefloor',
      fromRule: true,
    })
  })

  // Given no camping and a non-psy style, over many seeds
  // When the kind is chosen
  // Then it is seeded (same seed → same kind), not from the rule, and all three kinds occur
  test('other festivals get a seeded kind among the three', () => {
    const seen = new Set<SceneKind>()
    for (let seed = 1; seed <= 60; seed++) {
      const first = sceneKind(false, 'Rock', mulberry32(seed))
      expect(first.fromRule).toBe(false)
      expect(KINDS).toContain(first.kind)
      expect(sceneKind(false, 'Rock', mulberry32(seed))).toEqual(first)
      seen.add(first.kind)
    }
    expect([...seen].sort()).toEqual([...KINDS].sort())
  })
})

describe('sceneSpec kind', () => {
  // Given camping, psy and plain festivals
  // When their specs are built
  // Then kind and kindFromRule follow FR-013
  test('follows the kind rules', () => {
    expect(sceneSpec(input({ camping: true, musicStyle: 'Psytrance' }))).toMatchObject({
      kind: 'river',
      kindFromRule: true,
    })
    expect(sceneSpec(input({ musicStyle: 'psy-trance' }))).toMatchObject({
      kind: 'dancefloor',
      kindFromRule: true,
    })
    const rolled = IDS.map((festivalId) => sceneSpec(input({ festivalId, musicStyle: 'Rock' })))
    for (const spec of rolled) expect(spec.kindFromRule).toBe(false)
    expect(new Set(rolled.map((spec) => spec.kind)).size).toBe(3)
  })
})

describe('sceneSpec determinism', () => {
  // Given two separately built but equal inputs
  // When both specs are built
  // Then they are deep-equal (FR-014, SC-006)
  test('equal inputs give deep-equal specs', () => {
    const a = sceneSpec(input({ attendeeColors: [PERSON_COLORS[0], PERSON_COLORS[3]] }))
    const b = sceneSpec(input({ attendeeColors: [PERSON_COLORS[0], PERSON_COLORS[3]] }))
    expect(a).toEqual(b)
  })

  // Given 10 festivals of the same kind (psy → dancefloor) with the same days and no attendee
  // When their specs are built
  // Then the 10 specs are pairwise distinct
  test('10 festivals of one kind give 10 distinct specs', () => {
    const specs = IDS.slice(0, 10).map((festivalId) => sceneSpec(input({ festivalId })))
    for (const spec of specs) expect(spec.kind).toBe('dancefloor')
    expect(new Set(specs.map((spec) => JSON.stringify(spec))).size).toBe(10)
  })

  // Given the same festival in two rows (segments 0 and 1)
  // When both specs are built
  // Then they differ, since the scene seed includes the segment
  test('segments of one festival differ', () => {
    expect(sceneSpec(input({ segment: 0 }))).not.toEqual(sceneSpec(input({ segment: 1 })))
  })
})

describe('sceneSpec character counts', () => {
  // T081 (owner: "add more dancers"): the dancefloor is a packed party, circus and river grow less.
  // Given one-day stages of many festivals of every kind
  // When their specs are built
  // Then a dancefloor has 4 or 5 characters, a circus or a river 2 or 3, both counts seeded
  test.each([
    ['dancefloor', [4, 5]],
    ['circus', [2, 3]],
    ['river', [2, 3]],
  ] as const)('1 day on %s gives %j characters', (kind, expected) => {
    const counts = IDS.map((festivalId) => sceneSpec({ ...rolled(festivalId, kind), days: 1 }))
      .filter((spec) => spec.kind === kind)
      .map((spec) => spec.characters.length)
    expect(counts.length).toBeGreaterThan(1)
    for (const count of counts) expect(expected).toContain(count)
    expect(new Set(counts).size).toBe(2)
  })

  // Given rows of 2 to 7 days of every kind
  // When their specs are built
  // Then the count is clamp(round(days × perDay), min, row cap) of that kind
  test.each([
    ['dancefloor', 2, 8],
    ['dancefloor', 3, 12],
    ['dancefloor', 4, 16],
    ['dancefloor', 5, 20],
    ['dancefloor', 7, 28],
    ['circus', 2, 4],
    ['circus', 3, 5],
    ['circus', 4, 7],
    ['circus', 7, 11],
    ['river', 2, 4],
    ['river', 4, 8],
    ['river', 7, 13],
  ] as const)('%s %i-day row gives %i characters', (kind, days, count) => {
    expect(specOfKind(kind, { days }).characters).toHaveLength(count)
  })

  // Given 7-day dancefloor rows of several festivals
  // When their specs are built
  // Then each is a crowd of 28, far more than the 6 of the first cut (owner: "add more dancers")
  test('a week of dancefloor is a crowd of 28', () => {
    for (const festivalId of IDS.slice(0, 10)) {
      expect(sceneSpec(input({ festivalId, days: 7 })).characters).toHaveLength(28)
    }
  })

  // Given the card stage (segment -1, 7 days) of every kind
  // When its spec is built
  // Then the card caps apply: dancefloor 16, circus 8, river 9
  test.each([
    ['dancefloor', 16],
    ['circus', 8],
    ['river', 9],
  ] as const)('%s card stage gives %i characters', (kind, count) => {
    expect(specOfKind(kind, { segment: -1, days: 7 }).characters).toHaveLength(count)
  })

  // Given governor level 1 (maxCharacters 3) on a 7-day row and on the card stage of every kind
  // When the specs are built
  // Then maxCharacters always wins
  test('maxCharacters always wins', () => {
    for (const kind of KINDS) {
      expect(specOfKind(kind, { days: 7, maxCharacters: 3 }).characters).toHaveLength(3)
      expect(specOfKind(kind, { segment: -1, days: 7, maxCharacters: 3 }).characters).toHaveLength(3)
    }
    for (const festivalId of IDS) {
      expect(
        sceneSpec(input({ festivalId, days: 1, maxCharacters: 2 })).characters.length,
      ).toBeLessThanOrEqual(2)
    }
  })

  // Given the same festival row with and without the governor cap
  // When both specs are built
  // Then the capped characters are the first ones of the full crowd (same moves, colours, accessories)
  test('the governor cap keeps the first characters of the crowd', () => {
    const full = sceneSpec(input({ days: 7 }))
    const capped = sceneSpec(input({ days: 7, maxCharacters: 3 }))
    expect(capped.characters.map((c) => [c.activity, c.outfit, c.accessory])).toEqual(
      full.characters.slice(0, 3).map((c) => [c.activity, c.outfit, c.accessory]),
    )
  })

  // Given dancefloor stages of every count rule (1 day, 7 days, card, governed)
  // When their specs are built
  // Then exactly one character is the dj, and no other kind has one
  test('dancefloor has exactly one dj', () => {
    const variants: Partial<SceneInput>[] = [
      { days: 1 },
      { days: 7 },
      { segment: -1 },
      { maxCharacters: 3 },
      { days: 1, maxCharacters: 2 },
    ]
    for (const festivalId of IDS.slice(0, 10)) {
      for (const variant of variants) {
        const spec = sceneSpec(input({ festivalId, ...variant }))
        expect(spec.characters.filter((c) => c.activity === 'dj')).toHaveLength(1)
      }
    }
    for (const kind of ['circus', 'river'] as const) {
      expect(specOfKind(kind).characters.some((c) => c.activity === 'dj')).toBe(false)
    }
  })
})

describe('sceneSpec person colours', () => {
  const attendees = [PERSON_COLORS[0], PERSON_COLORS[7], PERSON_COLORS[9]]

  // Given 3 attendees on a 7-day row of every kind
  // When the specs are built
  // Then each attendee has exactly one character in its exact colour, the others wear outfits
  test('one character per attendee, the others from SCENE_OUTFITS', () => {
    for (const kind of KINDS) {
      const spec = specOfKind(kind, { attendeeColors: attendees })
      const marked = spec.characters.filter((c) => c.attendee !== null)
      expect(marked.map((c) => c.attendee).sort()).toEqual([0, 1, 2])
      for (const c of marked) expect(c.outfit).toBe(attendees[c.attendee ?? -1])
      for (const c of spec.characters.filter((c) => c.attendee === null)) {
        expect(SCENE_OUTFITS).toContain(c.outfit)
      }
    }
  })

  // Given more attendees than characters (8 on a 2-day, 4-character river, 5 under maxCharacters 3)
  // When the specs are built
  // Then every character stands for a distinct attendee and the rest get none
  test('attendees beyond the character count get no character', () => {
    const many = PERSON_COLORS.slice(0, 8)
    const row = sceneSpec(input({ camping: true, days: 2, attendeeColors: [...many] }))
    expect(row.characters).toHaveLength(4)
    const rowIndexes = row.characters.map((c) => c.attendee)
    expect(rowIndexes.every((i) => i !== null)).toBe(true)
    expect(new Set(rowIndexes).size).toBe(4)
    for (const c of row.characters) expect(c.outfit).toBe(many[c.attendee ?? -1])

    const governed = sceneSpec(input({ attendeeColors: [...many.slice(0, 5)], maxCharacters: 3 }))
    expect(governed.characters).toHaveLength(3)
    expect(new Set(governed.characters.map((c) => c.attendee)).size).toBe(3)
  })

  // Given festivals with no attendee
  // When their specs are built
  // Then no character carries a person colour or an attendee index
  test('no attendee means no person colour', () => {
    const personColours = new Set<string>(PERSON_COLORS)
    for (const festivalId of IDS) {
      for (const c of sceneSpec(input({ festivalId })).characters) {
        expect(c.attendee).toBeNull()
        expect(personColours.has(c.outfit)).toBe(false)
      }
    }
  })

  // Given every person colour as an attendee
  // When specs of every kind are built
  // Then the sky never uses an attendee colour
  test('sky never uses an attendee colour', () => {
    const all = [...PERSON_COLORS]
    for (const kind of KINDS) {
      const spec = specOfKind(kind, { attendeeColors: all })
      for (const value of Object.values(spec.sky)) expect(all).not.toContain(value)
    }
  })
})

describe('sceneSpec sky', () => {
  // Given a spec of every kind
  // When its sky is read
  // Then top, sun, hill and ground are the kind's SKY_* values, and mid / low are that sky mixed
  // toward the bar's to / from colours (research R19: 25 % / 20 %)
  test('derives from the kind sky and the bar colours', () => {
    for (const kind of KINDS) {
      for (const festivalId of IDS.slice(0, 10)) {
        const spec = sceneSpec(rolled(festivalId, kind))
        if (spec.kind !== kind) continue
        const base = SKIES[kind]
        const bar = barColors(festivalId)
        expect(spec.sky).toMatchObject({
          top: base.top,
          sun: base.sun,
          hill: base.hill,
          ground: base.ground,
        })
        expectMixedToward(spec.sky.mid, base.mid, bar.to)
        expectMixedToward(spec.sky.low, base.low, bar.from)
      }
    }
    const circus = specOfKind('circus')
    expect(circus.sky.top).toBe(SKY_CIRCUS.top)
  })
})

/** The kinds have their own counts (T081): the characters both scenes have keep their colour. */
function expectSameOutfits(before: SceneSpec, after: SceneSpec) {
  const shared = Math.min(before.characters.length, after.characters.length)
  expect(shared).toBeGreaterThan(0)
  expect(after.characters.slice(0, shared).map((c) => c.outfit)).toEqual(
    before.characters.slice(0, shared).map((c) => c.outfit),
  )
}

describe('sceneSpec stability on kind change', () => {
  // Given a festival whose seeded kind is not river
  // When only camping is switched on (kind becomes river)
  // Then sunX, stillTime and the outfit colour of every character both scenes have stay the same
  test('camping change keeps sunX, stillTime and outfits', () => {
    const festivalId = findId(
      (id) => sceneSpec(input({ festivalId: id, musicStyle: 'Rock' })).kind !== 'river',
    )
    const before = sceneSpec(input({ festivalId, musicStyle: 'Rock' }))
    const after = sceneSpec(input({ festivalId, musicStyle: 'Rock', camping: true }))
    expect(after.kind).toBe('river')
    expect(after.sunX).toBe(before.sunX)
    expect(after.stillTime).toBe(before.stillTime)
    expectSameOutfits(before, after)
  })

  // Given a festival whose seeded kind is not dancefloor
  // When only the music style becomes psy (kind becomes dancefloor)
  // Then sunX, stillTime and the outfit colour of every character both scenes have stay the same
  test('style change keeps sunX, stillTime and outfits', () => {
    const festivalId = findId(
      (id) => sceneSpec(input({ festivalId: id, musicStyle: 'Rock' })).kind !== 'dancefloor',
    )
    const before = sceneSpec(input({ festivalId, musicStyle: 'Rock' }))
    const after = sceneSpec(input({ festivalId, musicStyle: 'Psytrance' }))
    expect(after.kind).toBe('dancefloor')
    expect(after.sunX).toBe(before.sunX)
    expect(after.stillTime).toBe(before.stillTime)
    expectSameOutfits(before, after)
  })
})

describe('sceneSpec vocabulary and ranges', () => {
  // Given specs of every kind and every count rule
  // When activities, props and character fields are read
  // Then they belong to the kind's vocabulary (FR-020) and stay in their documented ranges
  test('activities and props belong to the kind, fields stay in range', () => {
    for (const kind of KINDS) {
      for (const overrides of [{ days: 1 }, { days: 7 }, { segment: -1 }]) {
        const spec = specOfKind(kind, overrides)
        expect(spec.kind).toBe(kind)
        expect(spec.sunX).toBeGreaterThanOrEqual(0.25)
        expect(spec.sunX).toBeLessThanOrEqual(0.75)
        expect(spec.stillTime).toBeGreaterThanOrEqual(1.5)
        expect(spec.stillTime).toBeLessThanOrEqual(3.5)
        expect(spec.props.length).toBeGreaterThan(0)
        expect(new Set(spec.props).size).toBe(spec.props.length)
        for (const prop of spec.props) expect(PROPS[kind]).toContain(prop)
        for (const c of spec.characters) {
          expect(ACTIVITIES[kind]).toContain(c.activity)
          expect(ACCESSORIES).toContain(c.accessory)
          expect(c.x).toBeGreaterThanOrEqual(0)
          expect(c.x).toBeLessThanOrEqual(1)
          expect(c.depth).toBeGreaterThanOrEqual(0)
          expect(c.depth).toBeLessThanOrEqual(1)
          expect(c.phase).toBeGreaterThanOrEqual(0)
          expect(c.phase).toBeLessThanOrEqual(2 * Math.PI)
          expect(c.speed).toBeGreaterThanOrEqual(0.8)
          expect(c.speed).toBeLessThanOrEqual(1.2)
        }
      }
    }
  })
})

describe('sceneSpec crowd', () => {
  // Given 7-day dancefloor rows of several festivals
  // When their crowds are read
  // Then at least five different moves dance in each, with one totem at most ("never a forest")
  test('a full dancefloor mixes the moves', () => {
    for (const festivalId of IDS.slice(0, 10)) {
      const crowd = sceneSpec(input({ festivalId, days: 7 })).characters.filter((c) => c.activity !== 'dj')
      expect(new Set(crowd.map((c) => c.activity)).size, festivalId).toBeGreaterThanOrEqual(5)
      expect(crowd.filter((c) => c.activity === 'totem').length, festivalId).toBeLessThanOrEqual(1)
    }
  })

  // Given a 7-day dancefloor row
  // When the depths of its dancers are read
  // Then they stand on three rows (front, middle, back), each row taken by several dancers
  test('dancers stand on three depth rows', () => {
    const crowd = sceneSpec(input({ days: 7 })).characters.filter((c) => c.activity !== 'dj')
    const rows = [0, 0, 0]
    for (const c of crowd) {
      const row = [0.05, 0.32, 0.62].findIndex((depth) => Math.abs(c.depth - depth) <= 0.05 + 1e-9)
      expect(row, `depth ${c.depth}`).toBeGreaterThanOrEqual(0)
      rows[row]++
    }
    for (const taken of rows) expect(taken).toBeGreaterThanOrEqual(4)
  })

  // Given circus and river weeks
  // When their characters are read
  // Then the one-per-scene acts stay single even in the bigger troupes
  test('one-per-scene acts stay single in bigger troupes', () => {
    const once = ['totem', 'stilts', 'slackline', 'drums', 'lyra', 'cannonball', 'hammock']
    for (const kind of KINDS) {
      for (const festivalId of IDS.slice(0, 20)) {
        const spec = sceneSpec(rolled(festivalId, kind))
        for (const activity of once) {
          expect(spec.characters.filter((c) => c.activity === activity).length, `${kind} ${activity}`).toBeLessThanOrEqual(1)
        }
      }
    }
  })
})

describe('sceneSpec gags', () => {
  // Given specs of every kind over several festivals
  // When the gag schedule is read
  // Then it is non-empty, sorted, starts at 20 s or later, stays within 600 s, and only holds
  // the kind's gags (FR-031)
  test('gags are sorted, start late enough and belong to the kind', () => {
    for (const kind of KINDS) {
      for (const festivalId of IDS.slice(0, 10)) {
        const spec = sceneSpec(rolled(festivalId, kind))
        if (spec.kind !== kind) continue
        expect(spec.gags.length).toBeGreaterThan(0)
        expect(spec.gags[0].at).toBeGreaterThanOrEqual(20)
        const times = spec.gags.map((g) => g.at)
        expect(times).toEqual([...times].sort((a, b) => a - b))
        for (const gag of spec.gags) {
          expect(GAGS[kind]).toContain(gag.kind)
          expect(gag.at).toBeLessThan(600)
        }
      }
    }
    for (const gag of specOfKind('circus').gags) expect(GAGS.circus).toContain(gag.kind)
  })

  // Given one festival and segment whose scene stream is consumed differently (other day count,
  // other attendees, governed)
  // When the specs are built
  // Then the gags are identical: they come from their own stream, not the scene stream
  test('gags come from the separate gag stream', () => {
    const reference = sceneSpec(input({ days: 7 })).gags
    expect(sceneSpec(input({ days: 1 })).gags).toEqual(reference)
    expect(sceneSpec(input({ days: 3, attendeeColors: [PERSON_COLORS[2]] })).gags).toEqual(reference)
    expect(sceneSpec(input({ maxCharacters: 3 })).gags).toEqual(reference)
    expect(sceneSpec(input({ segment: 1 })).gags).not.toEqual(reference)
  })
})

// Pinned kinds of the e2e fixtures (tasks.md T038): the circus/river/dancefloor screenshot states
// of T050-T052 rely on them, so a new fixture or a seed change must update this map on purpose.
const FIXTURE_KINDS: Record<string, SceneKind> = {
  'f-nuits-sonores': 'river',
  'f-hellfest': 'river',
  'f-download': 'river',
  'f-eurockeennes': 'river',
  'f-jazz-a-vienne': 'river',
  'f-hadra': 'dancefloor',
  'f-rock-en-seine': 'circus',
}

describe('sceneSpec fixture kinds', () => {
  test('every fixture festival is pinned', () => {
    expect(Object.values(festivals).map((f) => f.id).sort()).toEqual(Object.keys(FIXTURE_KINDS).sort())
  })

  test.each(Object.values(festivals))('$id keeps its pinned kind on every row and the card stage', (f) => {
    for (const segment of [0, 1, -1]) {
      const spec = sceneSpec({
        festivalId: f.id,
        camping: f.camping,
        musicStyle: f.musicStyle,
        attendeeColors: [],
        segment,
        days: 3,
      })
      expect(spec.kind).toBe(FIXTURE_KINDS[f.id])
    }
  })

  test('the kind does not depend on the segment', () => {
    const kinds = new Set(
      [0, 1, 2, 5, -1].map(
        (segment) =>
          sceneSpec({ festivalId: 'f-any', camping: false, musicStyle: 'Rock', attendeeColors: [], segment, days: 3 })
            .kind,
      ),
    )
    expect(kinds.size).toBe(1)
  })
})

// 003 perf pass R4: an attendance change recolours a built stage in place when only the outfits move.
describe('sameSceneButOutfits', () => {
  const base = (festivalId: string, overrides: Partial<SceneInput> = {}): SceneInput => ({
    festivalId,
    camping: false,
    musicStyle: 'Rock',
    attendeeColors: PERSON_COLORS.slice(0, 1),
    segment: 0,
    days: 5,
    ...overrides,
  })
  const ids = Array.from({ length: 30 }, (_, i) => `festival-${i}`)

  // Given trente festivals de chaque taille, avec un puis trois participants
  // When on compare les deux SceneSpec
  // Then seuls les tenues et les participants diffèrent : la fonction le reconnaît, et l'inverse aussi
  test('an attendee added or removed changes only outfits and attendees', () => {
    for (const festivalId of ids) {
      for (const days of [1, 3, 7]) {
        const one = sceneSpec(base(festivalId, { days }))
        const three = sceneSpec(base(festivalId, { days, attendeeColors: PERSON_COLORS.slice(0, 3) }))
        const none = sceneSpec(base(festivalId, { days, attendeeColors: [] }))
        expect(sameSceneButOutfits(one, three), festivalId).toBe(true)
        expect(sameSceneButOutfits(three, none), festivalId).toBe(true)
        expect(sameSceneButOutfits(one, one)).toBe(true)
      }
    }
  })

  // Given un festival
  // When la foule (plafond du gouverneur), la taille, le segment, le genre ou le festival changent
  // Then les SceneSpec ne sont plus « les mêmes à la tenue près » (il faut reconstruire)
  test('any other change is not a recolour', () => {
    const one = sceneSpec(base('festival-3'))
    expect(sameSceneButOutfits(one, sceneSpec(base('festival-3', { maxCharacters: 3 })))).toBe(false)
    expect(sameSceneButOutfits(one, sceneSpec(base('festival-3', { days: 7 })))).toBe(false)
    expect(sameSceneButOutfits(one, sceneSpec(base('festival-3', { segment: 1 })))).toBe(false)
    expect(sameSceneButOutfits(one, sceneSpec(base('festival-3', { camping: true })))).toBe(false)
    expect(sameSceneButOutfits(one, sceneSpec(base('festival-4')))).toBe(false)
  })

  // Given un SceneSpec et une copie qui ne diffère que d'un champ hors tenue (activité, x, accessoire, prop, gag, ciel)
  // When on les compare
  // Then la fonction refuse chaque fois (aucun champ du dessin n'est ignoré)
  test('every drawn field other than the outfit is compared', () => {
    const spec = sceneSpec(base('festival-5', { days: 7 }))
    const character = (patch: Partial<SceneSpec['characters'][number]>): SceneSpec => ({
      ...spec,
      characters: spec.characters.map((c, i) => (i === 1 ? { ...c, ...patch } : c)),
    })
    const other = spec.characters[1].activity === 'poi' ? 'hoop' : 'poi'
    const variants: SceneSpec[] = [
      character({ activity: other }),
      character({ x: spec.characters[1].x + 0.01 }),
      character({ depth: spec.characters[1].depth + 0.01 }),
      character({ accessory: spec.characters[1].accessory === 'hat' ? 'none' : 'hat' }),
      character({ phase: spec.characters[1].phase + 0.1 }),
      character({ speed: spec.characters[1].speed + 0.1 }),
      { ...spec, props: spec.props.slice(1) },
      { ...spec, gags: spec.gags.map((g, i) => (i === 0 ? { ...g, at: g.at + 1 } : g)) },
      { ...spec, sky: { ...spec.sky, mid: '#000000' } },
      { ...spec, sunX: spec.sunX + 0.01 },
      { ...spec, stillTime: spec.stillTime + 0.01 },
    ]
    for (const variant of variants) expect(sameSceneButOutfits(spec, variant)).toBe(false)
    expect(sameSceneButOutfits(spec, character({ outfit: '#000000', attendee: 2 }))).toBe(true)
  })
})
