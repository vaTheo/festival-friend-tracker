import type { Page } from '@playwright/test'
import type { AppData, Festival, Person } from '../../src/domain/types'

/** "Today" for every seeded test: Tuesday 1 June 2027, noon local time. */
export const SEED_NOW = new Date(2027, 5, 1, 12, 0, 0)

/** `createdAt` / `updatedAt` of every seeded festival, person and attendance row. */
export const stamp = '2027-05-01T10:00:00.000Z'

export const people = {
  theo: { id: 'p-theo', name: 'Théo', color: '#2563EB', updatedAt: stamp },
  lea: { id: 'p-lea', name: 'Léa', color: '#16A34A', updatedAt: stamp },
  sam: { id: 'p-sam', name: 'Sam', color: '#EA580C', updatedAt: stamp },
} as const

function festival(fields: Partial<Festival> & Pick<Festival, 'id' | 'name' | 'startDate' | 'endDate'>): Festival {
  return {
    startTime: null,
    endTime: null,
    camping: false,
    musicStyle: '',
    volunteering: false,
    eventUrl: null,
    ticketUrl: null,
    notes: '',
    createdAt: stamp,
    updatedAt: stamp,
    ...fields,
  }
}

export const festivals = {
  nuitsSonores: festival({
    id: 'f-nuits-sonores',
    name: 'Nuits sonores',
    startDate: '2027-06-09',
    endDate: '2027-06-13',
    musicStyle: 'Électro',
  }),
  hellfest: festival({
    id: 'f-hellfest',
    name: 'Hellfest',
    startDate: '2027-06-18',
    endDate: '2027-06-21',
    startTime: '14:00',
    camping: true,
    musicStyle: 'Metal',
    eventUrl: 'https://hellfest.fr',
    ticketUrl: 'https://tickets.hellfest.fr',
    notes: 'Covoiturage depuis Nantes.',
  }),
  // Overlaps Hellfest on 20–21 June.
  download: festival({
    id: 'f-download',
    name: 'Download Festival',
    startDate: '2027-06-20',
    endDate: '2027-06-22',
    musicStyle: 'Rock',
  }),
  // Crosses from June into July.
  eurockeennes: festival({
    id: 'f-eurockeennes',
    name: 'Les Eurockéennes',
    startDate: '2027-06-30',
    endDate: '2027-07-03',
    camping: true,
    musicStyle: 'Pop rock',
    volunteering: true,
    eventUrl: 'https://www.eurockeennes.fr',
  }),
  // One day, with times.
  jazzAVienne: festival({
    id: 'f-jazz-a-vienne',
    name: 'Jazz à Vienne',
    startDate: '2027-07-10',
    endDate: '2027-07-10',
    startTime: '20:00',
    endTime: '23:30',
    musicStyle: 'Jazz',
  }),
  // Alone in the week of 12–18 July so earlier specs are unaffected (003 research R16).
  hadra: festival({
    id: 'f-hadra',
    name: 'Hadra Trance Festival',
    startDate: '2027-07-14',
    endDate: '2027-07-18',
    musicStyle: 'Psytrance',
  }),
  rockEnSeine: festival({
    id: 'f-rock-en-seine',
    name: 'Rock en Seine',
    startDate: '2027-08-27',
    endDate: '2027-08-29',
    musicStyle: 'Rock',
  }),
} as const

/** A stored "coming" pair (version 2 stamps every row). */
const coming = (festivalId: string, personId: string) => ({ festivalId, personId, updatedAt: stamp })

export const seedData: AppData = {
  version: 2,
  people: [people.theo, people.lea, people.sam],
  festivals: Object.values(festivals),
  attendance: [
    coming(festivals.nuitsSonores.id, people.lea.id),
    coming(festivals.hellfest.id, people.theo.id),
    coming(festivals.hellfest.id, people.sam.id),
    coming(festivals.download.id, people.sam.id),
    coming(festivals.eurockeennes.id, people.theo.id),
    coming(festivals.eurockeennes.id, people.lea.id),
    coming(festivals.eurockeennes.id, people.sam.id),
    coming(festivals.hadra.id, people.lea.id),
    coming(festivals.rockEnSeine.id, people.lea.id),
  ],
}

/**
 * Hellfest alone (Théo and Sam coming), shown at load on 1 June 2027 without scrolling: its two stages
 * are the only scenes, so a desktop test driving frames on the paused clock pays for no other (T093).
 */
export const hellfestOnlyData: AppData = {
  ...seedData,
  festivals: [festivals.hellfest],
  attendance: seedData.attendance.filter((a) => a.festivalId === festivals.hellfest.id),
}

const bigColors =['#DC2626', '#EA580C', '#CA8A04', '#65A30D', '#16A34A', '#0D9488', '#0891B2', '#2563EB', '#7C3AED', '#DB2777']

/** SC-004 volume: 50 festivals from mid-May 2027 and 10 people (perf and screenshot 32). */
export function bigData(): AppData {
  const people: Person[] = bigColors.map((color, i) => ({ id: `p${i}`, name: `Personne ${i + 1}`, color, updatedAt: stamp }))
  const festivals: Festival[] = []
  const attendance: AppData['attendance'] = []
  for (let i = 0; i < 50; i++) {
    // One festival starting every 5 days from mid-May 2027, 1 to 4 days long.
    const start = new Date(Date.UTC(2027, 4, 15 + i * 5))
    const end = new Date(start.getTime() + (i % 4) * 86_400_000)
    const iso = (d: Date) => d.toISOString().slice(0, 10)
    festivals.push({
      id: `f${i}`,
      name: `Festival numéro ${i + 1}`,
      startDate: iso(start),
      endDate: iso(end),
      startTime: null,
      endTime: null,
      camping: i % 2 === 0,
      musicStyle: 'Rock',
      volunteering: false,
      eventUrl: null,
      ticketUrl: null,
      notes: '',
      createdAt: '2027-05-01T10:00:00.000Z',
      updatedAt: '2027-05-01T10:00:00.000Z',
    })
    for (let p = 0; p < (i % 10) + 1; p++) attendance.push(coming(`f${i}`, `p${p}`))
  }
  return { version: 2, people, festivals, attendance }
}

export const emptyData: AppData = { version: 2, festivals: [], people: [], attendance: [] }

export interface SeedOptions {
  /** Document written to `fft:data`; null leaves the key absent. Default: `seedData`. */
  data?: AppData | null
  /** Raw string for `fft:data`, e.g. broken JSON; overrides `data`. */
  rawData?: string
  /** Person id written to `fft:me`; null leaves it absent. Default: Théo. */
  me?: string | null
  /** Frozen "now". Default: `SEED_NOW`. */
  now?: Date
  /**
   * `'fixed'` (default): only `Date` is frozen, timers and rAF run normally.
   * `'install'`: fake timers paused at `now`, so a test drives rAF and
   * `performance.now` with `page.clock.runFor` / `fastForward` (003 R12).
   */
  clock?: 'fixed' | 'install'
}

/**
 * Call before `page.goto`. Freezes the date and writes `fft:data` / `fft:me`
 * into localStorage before the app script runs. The data is written once per
 * tab, so reloading the page keeps whatever the app saved since.
 */
export async function seed(page: Page, options: SeedOptions = {}): Promise<void> {
  const { data = seedData, rawData, me = people.theo.id, now = SEED_NOW, clock = 'fixed' } = options
  if (clock === 'install') {
    await page.clock.install({ time: now })
    await page.clock.pauseAt(now)
  } else {
    await page.clock.setFixedTime(now)
  }
  await page.addInitScript(
    ({ raw, me }) => {
      if (sessionStorage.getItem('fft:e2e-seeded')) return
      sessionStorage.setItem('fft:e2e-seeded', '1')
      localStorage.clear()
      if (raw !== null) localStorage.setItem('fft:data', raw)
      if (me !== null) localStorage.setItem('fft:me', me)
    },
    { raw: rawData ?? (data ? JSON.stringify(data) : null), me },
  )
}
