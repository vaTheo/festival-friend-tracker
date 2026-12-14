// Stage layout rules of data-model.md "Stage layout" (FR-011, FR-015, FR-016, research R6/R7),
// tested on plain rects: a fake grid of 7-cell week rows and bar segments stacked in lanes.
import { describe, expect, test } from 'vitest'
import { addDays } from '@/domain/dates'
import { castSegmentOf, coveredDays, ENTER_SLACK, MIN_CAST_WIDTH, MIN_DECOR_WIDTH, pickBoostedStage, stageSpans, weekIndex, widthClass } from '@/domain/stage-layout'
import type { Box, CellBox, SegmentBox, StageBox, ViewBand } from '@/domain/stage-layout'
import type { Festival, IsoDate } from '@/domain/types'

const created = '2027-05-01T10:00:00.000Z'
const MONDAY: IsoDate = '2027-06-14'

const festival = (id: string, startDate: IsoDate, endDate: IsoDate): Festival => ({
  id,
  name: id,
  startDate,
  endDate,
  startTime: null,
  endTime: null,
  camping: false,
  musicStyle: '',
  volunteering: false,
  eventUrl: null,
  ticketUrl: null,
  notes: '',
  createdAt: created,
  updatedAt: created,
})

interface Grid {
  rows: number
  cellW?: number
  cellH?: number
  firstMonday?: IsoDate
}

// Row r starts at y = r × cellH; cell d of the row at x = d × cellW.
function grid({ rows, cellW = 120, cellH = 120, firstMonday = MONDAY }: Grid): CellBox[] {
  const cells: CellBox[] = []
  for (let r = 0; r < rows; r++) {
    const rowMonday = addDays(firstMonday, 7 * r)
    for (let d = 0; d < 7; d++) {
      const left = d * cellW
      const top = r * cellH
      cells.push({ date: addDays(rowMonday, d), rowMonday, left, top, right: left + cellW, bottom: top + cellH })
    }
  }
  return cells
}

interface Bar {
  row: number
  from: number // first weekday column, 0 = Monday
  to: number // last weekday column, included
  lane: number
  cellW?: number
  cellH?: number
}

// Bars sit below the day number (28 px) in 20 px lanes, inset 2 px from the cell edges.
function bar(festivalId: string, { row, from, to, lane, cellW = 120, cellH = 120 }: Bar): SegmentBox {
  const top = row * cellH + 28 + lane * 22
  return { festivalId, left: from * cellW + 2, right: (to + 1) * cellW - 2, top, bottom: top + 20 }
}

const starts = (entries: [string, IsoDate][]) => new Map<string, IsoDate>(entries)

const box = (s: StageBox) => ({ left: s.left, top: s.top, right: s.right, bottom: s.bottom })

const of = (stages: StageBox[], festivalId: string) => stages.filter((s) => s.festivalId === festivalId)

describe('coveredDays', () => {
  // Given deux festivals qui se chevauchent et un festival d'un jour
  // When on calcule les jours couverts
  // Then chaque jour de début à fin compris apparaît une seule fois
  test('is the union of every festival day, both ends included', () => {
    const days = coveredDays([
      festival('a', '2027-06-18', '2027-06-21'),
      festival('b', '2027-06-20', '2027-06-22'),
      festival('c', '2027-07-01', '2027-07-01'),
    ])
    expect([...days].sort()).toEqual([
      '2027-06-18',
      '2027-06-19',
      '2027-06-20',
      '2027-06-21',
      '2027-06-22',
      '2027-07-01',
    ])
  })

  // Given aucun festival, puis un festival à cheval sur deux mois et deux années
  // When on calcule les jours couverts
  // Then l'ensemble est vide, puis il traverse les fins de mois sans trou
  test('is empty without festivals and crosses month and year ends', () => {
    expect(coveredDays([]).size).toBe(0)
    const days = coveredDays([festival('nye', '2027-12-30', '2028-01-02')])
    expect([...days].sort()).toEqual(['2027-12-30', '2027-12-31', '2028-01-01', '2028-01-02'])
  })
})

describe('weekIndex', () => {
  // Given un festival qui commence un vendredi
  // When on demande l'index de sa semaine de départ et des suivantes
  // Then c'est 0 pour la semaine du début, puis 1, 2…
  test('counts week rows since the start week', () => {
    expect(weekIndex('2027-06-18', '2027-06-14')).toBe(0)
    expect(weekIndex('2027-06-18', '2027-06-21')).toBe(1)
    expect(weekIndex('2027-06-18', '2027-06-28')).toBe(2)
  })

  // Given un festival qui commence un dimanche ou un lundi
  // When on demande l'index du lundi suivant
  // Then le dimanche est encore la semaine 0, le lundi suivant la semaine 1
  test('uses the Monday-based week of the start date', () => {
    expect(weekIndex('2027-06-20', '2027-06-14')).toBe(0)
    expect(weekIndex('2027-06-20', '2027-06-21')).toBe(1)
    expect(weekIndex('2027-06-14', '2027-06-14')).toBe(0)
    expect(weekIndex('2027-06-14', '2027-06-21')).toBe(1)
  })

  // Given des semaines qui traversent le passage à l'heure d'été et le nouvel an
  // When on compte les semaines
  // Then aucun décalage d'un jour ne fausse le compte
  test('is not shifted by daylight saving or the year end', () => {
    expect(weekIndex('2027-03-24', '2027-04-05')).toBe(2)
    expect(weekIndex('2027-12-29', '2028-01-03')).toBe(1)
    expect(weekIndex('2027-10-27', '2027-11-01')).toBe(1)
  })
})

describe('stageSpans', () => {
  // Given un festival vendredi-dimanche seul dans une semaine
  // When on calcule les scènes
  // Then une seule scène fusionne les trois cellules, pleine hauteur
  test('merges consecutive owned cells into one stage covering the full cell height', () => {
    const stages = stageSpans(
      grid({ rows: 1 }),
      [bar('f', { row: 0, from: 4, to: 6, lane: 0 })],
      starts([['f', '2027-06-18']]),
    )
    expect(stages).toEqual([
      { festivalId: 'f', segment: 0, days: 3, firstDate: '2027-06-18', left: 480, top: 0, right: 840, bottom: 120 },
    ])
  })

  // Given deux festivals sur les mêmes jours, l'un sur la voie du haut
  // When on calcule les scènes
  // Then seul le festival le plus haut (plus petit top) possède ces jours
  test('the segment with the smallest top owns the cell', () => {
    const stages = stageSpans(
      grid({ rows: 1 }),
      [bar('low', { row: 0, from: 1, to: 3, lane: 1 }), bar('top', { row: 0, from: 1, to: 3, lane: 0 })],
      starts([
        ['low', '2027-06-15'],
        ['top', '2027-06-15'],
      ]),
    )
    expect(stages.map((s) => s.festivalId)).toEqual(['top'])
    expect(box(stages[0])).toEqual({ left: 120, top: 0, right: 480, bottom: 120 })
  })

  // Given un festival sur la voie 1 et un autre sur la voie 0 qui ne couvre qu'une partie de ses jours
  // When on calcule les scènes
  // Then chacun possède les jours où il est le plus haut
  test('ownership is decided cell by cell', () => {
    const stages = stageSpans(
      grid({ rows: 1 }),
      [bar('long', { row: 0, from: 0, to: 3, lane: 1 }), bar('short', { row: 0, from: 0, to: 1, lane: 0 })],
      starts([
        ['long', '2027-06-13'],
        ['short', '2027-06-14'],
      ]),
    )
    expect(of(stages, 'short').map(box)).toEqual([{ left: 0, top: 0, right: 240, bottom: 120 }])
    expect(of(stages, 'long')).toEqual([
      { festivalId: 'long', segment: 1, days: 2, firstDate: '2027-06-16', left: 240, top: 0, right: 480, bottom: 120 },
    ])
  })

  // Given deux segments au même top qui couvrent tous deux le centre d'une cellule
  // When on calcule les scènes
  // Then la cellule va au segment le plus à gauche
  test('a tie on top goes to the smaller left', () => {
    const right: SegmentBox = { festivalId: 'right', left: 260, right: 600, top: 28, bottom: 48 }
    const left: SegmentBox = { festivalId: 'left', left: 250, right: 400, top: 28, bottom: 48 }
    const stages = stageSpans(
      grid({ rows: 1 }),
      [right, left],
      starts([
        ['right', '2027-06-16'],
        ['left', '2027-06-16'],
      ]),
    )
    // Wednesday's centre (300) is inside both; Thursday (420) and Friday (540) only inside `right`.
    expect(of(stages, 'left').map(box)).toEqual([{ left: 240, top: 0, right: 360, bottom: 120 }])
    expect(of(stages, 'right')).toEqual([
      { festivalId: 'right', segment: 0, days: 2, firstDate: '2027-06-17', left: 360, top: 0, right: 600, bottom: 120 },
    ])
  })

  // Given un segment qui couvre le bord d'une cellule mais pas son centre
  // When on calcule les scènes
  // Then cette cellule n'est pas possédée
  test('only the horizontal centre of a cell decides ownership', () => {
    const segment: SegmentBox = { festivalId: 'f', left: 130, right: 410, top: 28, bottom: 48 }
    const stages = stageSpans(grid({ rows: 1 }), [segment], starts([['f', '2027-06-15']]))
    // Centres: Tue 180, Wed 300 inside; Mon 60 and Thu 420 outside.
    expect(stages).toEqual([
      { festivalId: 'f', segment: 0, days: 2, firstDate: '2027-06-15', left: 120, top: 0, right: 360, bottom: 120 },
    ])
  })

  // Given un festival vendredi-lundi qui traverse deux lignes de semaine
  // When on calcule les scènes
  // Then il a une scène par ligne, segments 0 et 1, chacune limitée à sa ligne
  test('a festival crossing two week rows gets segments 0 and 1', () => {
    const stages = stageSpans(
      grid({ rows: 2 }),
      [bar('euro', { row: 0, from: 4, to: 6, lane: 0 }), bar('euro', { row: 1, from: 0, to: 0, lane: 0 })],
      starts([['euro', '2027-06-18']]),
    )
    const euro = of(stages, 'euro').sort((a, b) => a.segment - b.segment)
    expect(euro).toEqual([
      { festivalId: 'euro', segment: 0, days: 3, firstDate: '2027-06-18', left: 480, top: 0, right: 840, bottom: 120 },
      { festivalId: 'euro', segment: 1, days: 1, firstDate: '2027-06-21', left: 0, top: 120, right: 120, bottom: 240 },
    ])
  })

  // Given un segment de la ligne 0
  // When on regarde les cellules de la ligne 1 situées sous lui
  // Then il ne les possède pas : un segment ne vaut que pour sa propre ligne
  test('a segment never owns cells of another row', () => {
    const stages = stageSpans(
      grid({ rows: 2 }),
      [bar('f', { row: 0, from: 0, to: 6, lane: 0 })],
      starts([['f', '2027-06-14']]),
    )
    expect(stages).toHaveLength(1)
    expect(stages[0]).toMatchObject({ segment: 0, days: 7, top: 0, bottom: 120 })
  })

  // Given un festival possédant deux séries de jours séparées dans la même ligne
  // When on calcule les scènes
  // Then il n'a qu'une scène dans cette ligne : la série la plus large
  test('a festival has at most one stage per row (the widest run)', () => {
    const stages = stageSpans(
      grid({ rows: 1 }),
      [bar('wide', { row: 0, from: 0, to: 5, lane: 1 }), bar('over', { row: 0, from: 1, to: 1, lane: 0 })],
      starts([
        ['wide', '2027-06-14'],
        ['over', '2027-06-15'],
      ]),
    )
    // `wide` owns Monday and Wednesday-Saturday; only the four-day run is kept.
    expect(of(stages, 'wide')).toEqual([
      { festivalId: 'wide', segment: 0, days: 4, firstDate: '2027-06-16', left: 240, top: 0, right: 720, bottom: 120 },
    ])
    expect(of(stages, 'over')).toHaveLength(1)
  })

  // Given les mêmes deux lignes d'un festival à cheval
  // When les lignes antérieures sont absentes ou que la plage s'agrandit vers le passé
  // Then le numéro de segment de chaque scène reste le même
  test('segment is unchanged when earlier rows are added or missing', () => {
    const startDates = starts([['euro', '2027-06-18']])
    const secondRowOnly = stageSpans(
      grid({ rows: 1, firstMonday: '2027-06-21' }),
      [bar('euro', { row: 0, from: 0, to: 0, lane: 0 })],
      startDates,
    )
    expect(secondRowOnly.map((s) => s.segment)).toEqual([1])

    // Four earlier weeks rendered above: the same festival rows move down by 4.
    const grown = stageSpans(
      grid({ rows: 6, firstMonday: '2027-05-17' }),
      [bar('euro', { row: 4, from: 4, to: 6, lane: 0 }), bar('euro', { row: 5, from: 0, to: 0, lane: 0 })],
      startDates,
    )
    expect(grown.map((s) => [s.firstDate, s.segment]).sort()).toEqual([
      ['2027-06-18', 0],
      ['2027-06-21', 1],
    ])
  })

  // Given des cellules sans aucun segment, ou dont le festival est caché derrière « +N »
  // When on calcule les scènes
  // Then aucune scène n'est produite pour ces cellules
  test('unowned cells give nothing', () => {
    expect(stageSpans(grid({ rows: 2 }), [], new Map())).toEqual([])
    // The hidden festival's segment is simply not passed in: only the visible one has a stage.
    const stages = stageSpans(
      grid({ rows: 1 }),
      [bar('visible', { row: 0, from: 2, to: 2, lane: 0 })],
      starts([
        ['visible', '2027-06-16'],
        ['hidden', '2027-06-16'],
      ]),
    )
    expect(stages.map((s) => s.festivalId)).toEqual(['visible'])
    expect(stages[0].days).toBe(1)
  })

  // Given des cellules de 36 px de large
  // When un festival y possède un seul jour puis deux jours
  // Then la scène d'un jour (36 px < 40) est supprimée, celle de deux jours (72 px) est gardée
  test('stages narrower than 40 px are dropped', () => {
    const cellW = 36
    const stages = stageSpans(
      grid({ rows: 1, cellW }),
      [bar('one', { row: 0, from: 0, to: 0, lane: 0, cellW }), bar('two', { row: 0, from: 3, to: 4, lane: 0, cellW })],
      starts([
        ['one', '2027-06-14'],
        ['two', '2027-06-17'],
      ]),
    )
    expect(stages.map((s) => [s.festivalId, s.right - s.left])).toEqual([['two', 72]])
  })

  // Given une cellule de téléphone d'environ 49 px (R12)
  // When un festival d'un jour y tient
  // Then sa scène de décor est gardée (l'ancien minimum de 72 px la perdait)
  test('a one-day phone cell of 49 px keeps its decor stage', () => {
    const cellW = 49
    const stages = stageSpans(
      grid({ rows: 1, cellW }),
      [bar('one', { row: 0, from: 2, to: 2, lane: 0, cellW })],
      starts([['one', '2027-06-16']]),
    )
    expect(stages.map((s) => s.right - s.left)).toEqual([49])
  })

  // Given des lignes de 50 px de haut puis de 56 px
  // When un festival y a une semaine entière
  // Then la scène est supprimée à 50 px et gardée à 56 px
  test('stages shorter than 56 px are dropped', () => {
    const flat = stageSpans(
      grid({ rows: 1, cellH: 50 }),
      [{ festivalId: 'f', left: 2, right: 838, top: 22, bottom: 40 }],
      starts([['f', '2027-06-14']]),
    )
    expect(flat).toEqual([])
    const enough = stageSpans(
      grid({ rows: 1, cellH: 56 }),
      [{ festivalId: 'f', left: 2, right: 838, top: 24, bottom: 44 }],
      starts([['f', '2027-06-14']]),
    )
    expect(enough).toHaveLength(1)
    expect(enough[0].bottom - enough[0].top).toBe(56)
  })

  // Given une scène d'exactement 40 × 56 px
  // When on calcule les scènes
  // Then elle est gardée : les seuils sont inclusifs
  test('a stage of exactly 40 × 56 px is kept', () => {
    const stages = stageSpans(
      grid({ rows: 1, cellW: 40, cellH: 56 }),
      [{ festivalId: 'f', left: 82, right: 118, top: 24, bottom: 44 }],
      starts([['f', '2027-06-16']]),
    )
    expect(stages).toEqual([
      { festivalId: 'f', segment: 0, days: 1, firstDate: '2027-06-16', left: 80, top: 0, right: 120, bottom: 56 },
    ])
  })

  // Given une semaine chargée : cinq festivals sur trois voies, sur deux lignes
  // When on calcule les scènes
  // Then chaque jour possédé appartient à une seule scène, et aucune cellule n'est comptée deux fois
  test('every owned cell belongs to exactly one stage under load', () => {
    const segments = [
      bar('a', { row: 0, from: 0, to: 6, lane: 2 }),
      bar('b', { row: 0, from: 0, to: 2, lane: 0 }),
      bar('c', { row: 0, from: 3, to: 6, lane: 0 }),
      bar('d', { row: 0, from: 1, to: 4, lane: 1 }),
      bar('a', { row: 1, from: 0, to: 6, lane: 0 }),
      bar('e', { row: 1, from: 2, to: 3, lane: 1 }),
    ]
    const stages = stageSpans(
      grid({ rows: 2 }),
      segments,
      starts([
        ['a', '2027-06-10'],
        ['b', '2027-06-14'],
        ['c', '2027-06-17'],
        ['d', '2027-06-15'],
        ['e', '2027-06-23'],
      ]),
    )
    expect(stages.map((s) => [s.festivalId, s.segment, s.firstDate, s.days]).sort()).toEqual([
      ['a', 2, '2027-06-21', 7],
      ['b', 0, '2027-06-14', 3],
      ['c', 0, '2027-06-17', 4],
    ])
    expect(stages.reduce((sum, s) => sum + s.days, 0)).toBe(14)
  })
})


describe('widthClass', () => {
  // Given des largeurs autour des seuils 260 et 700 px
  // When on les classe
  // Then narrow < 260, medium < 700, wide au-delà
  test('splits at 260 and 700 px, lower bound inclusive', () => {
    expect([0, 259, 260, 699, 700, 2000].map(widthClass)).toEqual(['narrow', 'narrow', 'medium', 'medium', 'wide', 'wide'])
  })
})

describe('castSegmentOf', () => {
  const today = '2027-06-16'
  // 1280 px desktop cells are about 180 px wide, phone cells about 53 px.
  const DESKTOP = 180
  const PHONE = 53

  // Given a festival over three week rows (Sat 12 → Wed 23 June 2027: 2, 7 and 3 days)
  // When today is inside it
  // Then the row holding today carries the cast, even when another row is wider
  test('the segment holding today wins over a wider one', () => {
    const festival = { startDate: '2027-06-12', endDate: '2027-06-23' }
    expect(castSegmentOf(festival, DESKTOP, '2027-06-21')).toBe(2)
    expect(castSegmentOf(festival, DESKTOP, '2027-06-13')).toBe(0)
  })

  // Given today in a one-day row too narrow for a cast on a phone (53 px < 90 px)
  // When the segment is chosen
  // Then that row is skipped for the widest one
  test('a too narrow segment holding today is skipped for the widest', () => {
    const festival = { startDate: '2027-06-13', endDate: '2027-06-16' }
    expect(castSegmentOf(festival, PHONE, '2027-06-13')).toBe(1)
    expect(castSegmentOf(festival, DESKTOP, '2027-06-13')).toBe(0)
  })

  // Given today outside the festival
  // When the segment is chosen
  // Then the row with the most days wins, the first on a tie
  test('without today, the widest wins and the first on a tie', () => {
    expect(castSegmentOf({ startDate: '2027-06-12', endDate: '2027-06-15' }, DESKTOP, '2027-08-01')).toBe(0)
    expect(castSegmentOf({ startDate: '2027-06-11', endDate: '2027-06-15' }, DESKTOP, '2027-08-01')).toBe(0)
    expect(castSegmentOf({ startDate: '2027-06-13', endDate: '2027-06-15' }, DESKTOP, '2027-08-01')).toBe(1)
  })

  // Given a one-day festival on a phone, or cells not measured yet
  // When the segment is chosen
  // Then no segment: the cast stays in the card
  test('null when no segment reaches 90 px', () => {
    expect(castSegmentOf({ startDate: today, endDate: today }, PHONE, today)).toBeNull()
    expect(castSegmentOf({ startDate: today, endDate: today }, 0, today)).toBeNull()
  })

  // Given a one-day segment exactly 90 px wide
  // When the segment is chosen
  // Then the threshold is inclusive, and the last day of a segment holds today
  test('thresholds are inclusive and the last day of a segment holds today', () => {
    expect(MIN_DECOR_WIDTH).toBe(40)
    expect(castSegmentOf({ startDate: '2027-06-13', endDate: '2027-06-16' }, MIN_CAST_WIDTH, '2027-06-13')).toBe(0)
    expect(castSegmentOf({ startDate: '2027-06-13', endDate: '2027-06-16' }, MIN_CAST_WIDTH - 1, '2027-06-13')).toBe(1)
    expect(castSegmentOf({ startDate: '2027-06-08', endDate: '2027-06-16' }, DESKTOP, '2027-06-13')).toBe(0)
  })
})

// Feature 010 (FR-001, FR-002, FR-009, research R3/R4): the stage a touch screen runs at the smooth rate.
describe('pickBoostedStage', () => {
  const stage = (festivalId: string, left: number, top: number, right: number, bottom: number, segment = 0): StageBox => ({
    festivalId,
    segment,
    days: 3,
    firstDate: MONDAY,
    left,
    top,
    right,
    bottom,
  })
  // A phone scroller: header bottom at 40 px, scroller 700 px tall.
  const view: ViewBand = { top: 40, bottom: 700 }

  test('three whole stages: the topmost wins, whatever the list order', () => {
    const a = stage('a', 0, 400, 200, 520)
    const b = stage('b', 0, 60, 200, 180)
    const c = stage('c', 0, 230, 200, 350)
    expect(pickBoostedStage([a, b, c], view, null)).toBe(b)
  })

  test('same top: the leftmost wins', () => {
    const right = stage('right', 200, 100, 375, 220)
    const left = stage('left', 0, 100, 180, 220)
    expect(pickBoostedStage([right, left], view, null)).toBe(left)
  })

  test('a top stage 2 px under the header is not whole: the next one wins', () => {
    const cut = stage('cut', 0, view.top - 2, 375, 160)
    const next = stage('next', 0, 160, 375, 280)
    expect(pickBoostedStage([cut, next], view, null)).toBe(next)
  })

  test('0.5 px over an edge still counts, 2 px does not', () => {
    expect(ENTER_SLACK).toBe(1)
    const topHalf = stage('top-half', 0, view.top - 0.5, 375, 160)
    expect(pickBoostedStage([topHalf], view, null)).toBe(topHalf)
    const bottomHalf = stage('bottom-half', 0, 580, 375, view.bottom + 0.5)
    expect(pickBoostedStage([bottomHalf], view, null)).toBe(bottomHalf)
    expect(pickBoostedStage([stage('top-2', 0, view.top - 2, 375, 160)], view, null)).toBeNull()
    expect(pickBoostedStage([stage('bottom-2', 0, 580, 375, view.bottom + 2)], view, null)).toBeNull()
  })

  test('a stage cut by the bottom of the scroller is not a candidate', () => {
    expect(pickBoostedStage([stage('cut', 0, 620, 375, 760)], view, null)).toBeNull()
  })

  test('a stage taller than the band never wins', () => {
    const tall = stage('tall', 0, 20, 375, 760)
    expect(pickBoostedStage([tall], view, null)).toBeNull()
  })

  test('covered by a bottom sheet: the stage under it loses, the one above wins', () => {
    const sheet: Box = { left: 0, top: 300, right: 375, bottom: 700 }
    const above = stage('above', 0, 120, 375, 240)
    const under = stage('under', 0, 60, 375, 360)
    expect(pickBoostedStage([under, above], view, sheet)).toBe(above)
    expect(pickBoostedStage([under], view, sheet)).toBeNull()
  })

  test('covered by a right sheet: the left stage wins over a higher one under the sheet', () => {
    const sheet: Box = { left: 640, top: 0, right: 1024, bottom: 700 }
    const covered = stage('covered', 600, 60, 900, 180)
    const free = stage('free', 0, 200, 400, 320)
    expect(pickBoostedStage([covered, free], view, sheet)).toBe(free)
  })

  test('a stage that only touches the covered box still counts', () => {
    const bottomSheet: Box = { left: 0, top: 300, right: 375, bottom: 700 }
    const touchingBottom = stage('touch-bottom', 0, 180, 375, 300)
    expect(pickBoostedStage([touchingBottom], view, bottomSheet)).toBe(touchingBottom)
    const rightSheet: Box = { left: 640, top: 0, right: 1024, bottom: 700 }
    const touchingRight = stage('touch-right', 400, 60, 640, 180)
    expect(pickBoostedStage([touchingRight], view, rightSheet)).toBe(touchingRight)
  })

  test('two segments of one festival: only the whole one wins', () => {
    const cutRow = stage('fest', 0, 0, 375, 120, 0)
    const wholeRow = stage('fest', 0, 120, 375, 240, 1)
    expect(pickBoostedStage([cutRow, wholeRow], view, null)).toBe(wholeRow)
  })

  test('an empty list and a list with no candidate give null', () => {
    expect(pickBoostedStage([], view, null)).toBeNull()
    const sheet: Box = { left: 0, top: 0, right: 375, bottom: 700 }
    expect(pickBoostedStage([stage('a', 0, 60, 375, 180), stage('b', 0, 200, 375, 320)], view, sheet)).toBeNull()
  })
})
