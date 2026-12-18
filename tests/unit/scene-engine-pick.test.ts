import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { CastMember } from '@/domain/scene-people'
import type { StageBox } from '@/domain/stage-layout'
import { detailOf } from '@/features/scenes/governor'
import { createLivingStage, type LivingStage } from '@/features/scenes/engine/living-stage'
import type { StageRenderer, StageRendererOptions } from '@/features/scenes/engine/renderer'
import { createSceneEngine, type EngineMode, type SceneHit, type StageStatuses } from '@/features/scenes/engine/scene-engine'
import type { SceneStage } from '@/features/scenes/overlay/useStages'

// 006 T120 (FR-019, FR-037, research R10): the engine hit-tests a scroller point against the stage
// under it (head + torso box on the calendar, 34 px around the head on the card), never in the bar
// band nor above the weekday header, and a click on a hit plays that person's reaction unless motion
// is reduced. The test hook (webdriver only) exposes the same picking in client pixels.

const fake = vi.hoisted(() => ({ options: [] as StageRendererOptions[] }))

vi.mock('@/features/scenes/engine/renderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/scenes/engine/renderer')>()
  const createStageRenderer = (_canvas: HTMLCanvasElement, options: StageRendererOptions = {}): StageRenderer => {
    fake.options.push(options)
    return {
      draw: (items) => items.length,
      compile: () => null,
      visibleCount: (items) => items.length,
      visible: () => true,
      width: 1280,
      height: 800,
      multiDraw: false,
      detail: detailOf(0),
      dispose() {},
    }
  }
  return { ...actual, createStageRenderer }
})

vi.mock('@/features/scenes/engine/living-stage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/scenes/engine/living-stage')>()
  return { ...actual, createLivingStage: vi.fn(actual.createLivingStage) }
})

const ANNA: CastMember = { personId: 'p-anna', colour: '#DC2626', name: 'Anna', look: '#DC2626|none' }
const BEN: CastMember = { personId: 'p-ben', colour: '#2563EB', name: 'Ben', look: '#2563EB|none' }
const LEFT = 100
const TOP = 200
const FREE = 90

function stage(segment = 0, castHere = true): SceneStage {
  const box: StageBox = { festivalId: 'hadra', segment, days: 5, firstDate: '2027-07-12', left: LEFT, top: TOP, right: LEFT + 600, bottom: TOP + 140 }
  return { box, freeHeight: FREE, scene: 'dance-circle', cast: [ANNA, BEN], castHere, ambiance: 'during' }
}

let now = 1000

beforeEach(() => {
  now = 1000
  fake.options = []
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.mocked(createLivingStage).mockClear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function setup(mode: EngineMode = 'running', at: SceneStage = stage(), viewTop = 40) {
  const statuses: StageStatuses[] = []
  const engine = createSceneEngine(document.createElement('canvas'), { mode, prewarm: false, onState: () => {}, onStatus: (s) => statuses.push(s) })
  engine.setStages([at], viewTop)
  const view: LivingStage = vi.mocked(createLivingStage).mock.results.at(-1)!.value
  // The stand-in renderer never poses: pose once, as a drawn frame would.
  view.pose(2)
  /** The head of `person` (default Anna) in scroller coordinates. */
  const head = (person = ANNA) => {
    const t = view.targets().find((x) => x.personId === person.personId)!
    return { x: t.head.x + LEFT, y: t.head.y + TOP }
  }
  const reaction = () => statuses.at(-1)?.get(`hadra:${at.box.segment}`)?.reaction ?? null
  return { engine, view, head, reaction }
}

describe('engine pick', () => {
  // Given Anna and Ben on a calendar stage
  // When the scroller point of Anna's head is picked, then a point far from both
  // Then the hit names the stage, festival, person and head point; the miss is null
  test('a head point hits its person; elsewhere nothing', () => {
    const { engine, head } = setup()
    const at = head()
    const hit = engine.pick(at.x, at.y)
    expect(hit).toMatchObject({ key: 'hadra:0', festivalId: 'hadra', personId: ANNA.personId })
    expect(hit?.head.x).toBeCloseTo(at.x)
    expect(hit?.head.y).toBeCloseTo(at.y)
    expect(engine.pick(LEFT + 2, TOP + 138)).toBeNull()
    expect(engine.pick(LEFT - 50, at.y)).toBeNull()
    engine.dispose()
  })

  // Given Anna's head under the weekday header (viewTop below it), or a point in the bar band
  // When those points are picked
  // Then nothing is hit: the header and the bars keep their clicks
  test('nothing above the weekday header nor in the bar band', () => {
    const { engine, head } = setup()
    const at = head()
    engine.setStages([stage()], at.y + 1)
    expect(engine.pick(at.x, at.y)).toBeNull()
    engine.setStages([stage()], 40)
    expect(engine.pick(at.x, TOP + (140 - FREE) - 1)).toBeNull()
    engine.dispose()
  })

  // Given a decor-only segment of the festival
  // When any of its points is picked
  // Then nothing is hit (no character there)
  test('a decor-only stage hits nobody', () => {
    const { engine } = setup('running', stage(1, false))
    for (let x = LEFT; x < LEFT + 600; x += 20) for (let y = TOP + 50; y < TOP + 140; y += 10) expect(engine.pick(x, y)).toBeNull()
    engine.dispose()
  })

  // Given the card stage (segment -1)
  // When a point 32 px from Anna's head, on the side away from Ben and outside her box, is picked
  // Then it hits her (34 px radius); the same offset misses on a calendar stage
  test('card stage: 34 px around the head', () => {
    const card = setup('running', stage(-1))
    const at = card.head()
    const away = at.x < card.head(BEN).x ? -32 : 32
    expect(card.engine.pick(at.x + away, at.y)?.personId).toBe(ANNA.personId)
    card.engine.dispose()
    const calendar = setup()
    const near = calendar.head()
    expect(calendar.engine.pick(near.x + away, near.y)).toBeNull()
    calendar.engine.dispose()
  })
})

describe('engine click', () => {
  // Given a running stage
  // When Anna's hit is clicked, then Ben's
  // Then the marks report Anna's reaction, then Ben's (latest wins)
  test('a click plays the reaction, the latest wins', () => {
    const { engine, head, reaction } = setup()
    const anna = head()
    expect(engine.click(engine.pick(anna.x, anna.y) as SceneHit)).toBe(true)
    expect(reaction()).toBe(ANNA.personId)
    now += 500
    const ben: SceneHit = { key: 'hadra:0', festivalId: 'hadra', personId: BEN.personId, head: anna }
    expect(engine.click(ben)).toBe(true)
    expect(reaction()).toBe(BEN.personId)
    engine.dispose()
  })

  // Given reduced motion (still mode)
  // When Anna is clicked
  // Then no reaction plays (FR-037: only the bubble shows)
  test('reduced motion: no reaction', () => {
    const { engine, head, reaction } = setup('still')
    const at = head()
    const hit = engine.pick(at.x, at.y)
    expect(hit?.personId).toBe(ANNA.personId)
    expect(engine.click(hit as SceneHit)).toBe(false)
    expect(reaction()).toBeNull()
    engine.dispose()
  })
})

describe('test hook', () => {
  // Given the engine under automation
  // When the hook's heads() are read and each is picked back
  // Then every drawn character has one head, which picks that character
  test('heads() and pick() in client pixels', () => {
    const { engine } = setup()
    const info = fake.options.at(-1)?.info
    expect(info).toBeDefined()
    const heads = info!.heads()
    expect(heads.map((h) => h.personId).sort()).toEqual([ANNA.personId, BEN.personId])
    for (const h of heads) expect(info!.pick(h.x, h.y)).toEqual({ festivalId: 'hadra', personId: h.personId })
    engine.dispose()
  })
})

describe('engine head (T121, name bubble anchor)', () => {
  // Given Anna's head and a stage key
  // When head() is read, then read for an unknown person or stage
  // Then it gives the head's x and a y above the head centre; unknown ones give null
  test('the top of a drawn head, null for anyone not drawn', () => {
    const { engine, head } = setup()
    const at = head()
    const top = engine.head('hadra:0', ANNA.personId)
    expect(top?.x).toBeCloseTo(at.x)
    expect(top!.y).toBeLessThan(at.y)
    expect(engine.head('hadra:0', 'p-ghost')).toBeNull()
    expect(engine.head('other:0', ANNA.personId)).toBeNull()
    engine.dispose()
  })

  // Given Anna's head top above the weekday header (viewTop lower than it)
  // When head() is read
  // Then it is null: the bubble would sit over the header
  test('hidden under the weekday header', () => {
    const { engine, head } = setup()
    engine.setStages([stage()], head().y + 5)
    expect(engine.head('hadra:0', ANNA.personId)).toBeNull()
    engine.dispose()
  })
})

// 007 T146 (research R22): the picker preview leases the warm engine with the engine-only scene
// `portrait` (StageScene); the festival form never offers it.
describe('portrait stage', () => {
  test('a stage with scene "portrait" is built with the portrait scenario and its zoom', () => {
    const at: SceneStage = { ...stage(-1), scene: 'portrait', cast: [ANNA], box: { ...stage(-1).box, festivalId: 'outfit-preview' } }
    setup('running', at)
    const input = vi.mocked(createLivingStage).mock.calls.at(-1)![0]
    expect(input.scenario.key).toBe('portrait')
    expect(input.scenario.zoom).toBe(1.6)
  })
})
