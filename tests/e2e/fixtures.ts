import type { BrowserContext, Page } from '@playwright/test'
import type { AppData, Festival } from '../../src/domain/types'
import type { SyncState } from '../../src/sync/types'

/** "Today" for every seeded test: Tuesday 1 June 2027, noon local time. */
export const SEED_NOW = new Date(2027, 5, 1, 12, 0, 0)

/** `createdAt` / `updatedAt` of every seeded festival, person and attendance row. */
export const stamp = '2027-05-01T10:00:00.000Z'

export const people = {
  theo: { id: 'p-theo', name: 'Théo', color: '#2563EB', updatedAt: stamp },
  lea: { id: 'p-lea', name: 'Léa', color: '#16A34A', updatedAt: stamp },
  sam: { id: 'p-sam', name: 'Sam', color: '#EA580C', updatedAt: stamp },
} as const

/** A festival with every optional field empty, then `fields`. */
export function festival(fields: Partial<Festival> & Pick<Festival, 'id' | 'name' | 'startDate' | 'endDate'>): Festival {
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

export { bigData } from '../support/big-data'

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
  /** Written to `fft:sync` over the defaults (feature 004); absent leaves the key absent. */
  sync?: Partial<SyncState>
  /**
   * Default false: WebGL refused, so the scenes stay `unsupported` and cost nothing (006 R19, scenes
   * blocked software-GL tabs for seconds). Scene specs pass true.
   */
  webgl?: boolean
}

/** Call before `page.goto`: WebGL contexts are refused, as on a browser without WebGL (a context: in every tab). */
export async function disableWebGL(target: Page | BrowserContext): Promise<void> {
  await target.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    const blocked = new Set(['webgl', 'webgl2', 'experimental-webgl'])
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof original>
    ) {
      return blocked.has(args[0]) ? null : original.apply(this, args)
    } as typeof original
  })
}

/** `fft:sync` of a device that never joined (004 data-model "Sync state"). */
export const defaultSync: SyncState = {
  version: 1,
  joined: false,
  token: null,
  notice: null,
  cursor: null,
  queue: [],
  lastOutcome: null,
  lastSyncAt: null,
}

/** First half of `seed({ clock: 'install' })`: installs the page clock, running; returns its start time. */
export async function installClock(page: Page, now: Date): Promise<Date> {
  // The installed clock runs in real time until paused, and pauseAt can only move forward: start it an
  // hour early (longer than any test) so a loaded machine between the two steps never puts it past `now`.
  const start = new Date(now.getTime() - 3_600_000)
  await page.clock.install({ time: start })
  return start
}

/** Second half of `seed({ clock: 'install' })`: pauses the page clock at exactly `now`. */
export async function pauseClock(page: Page, now: Date): Promise<void> {
  await page.clock.pauseAt(now)
}

/**
 * Call before `page.goto`. Freezes the date and writes `fft:data` / `fft:me` (and `fft:sync`)
 * into localStorage before the app script runs. The data is written once per
 * tab, so reloading the page keeps whatever the app saved since.
 */
export async function seed(page: Page, options: SeedOptions = {}): Promise<void> {
  const { data = seedData, rawData, me = people.theo.id, now = SEED_NOW, clock = 'fixed', sync, webgl = false } = options
  if (!webgl) await disableWebGL(page)
  if (clock === 'install') {
    await installClock(page, now)
    await pauseClock(page, now)
  } else {
    await page.clock.setFixedTime(now)
  }
  await page.addInitScript(
    ({ raw, me, rawSync }) => {
      if (sessionStorage.getItem('fft:e2e-seeded')) return
      sessionStorage.setItem('fft:e2e-seeded', '1')
      localStorage.clear()
      if (raw !== null) localStorage.setItem('fft:data', raw)
      if (me !== null) localStorage.setItem('fft:me', me)
      if (rawSync !== null) localStorage.setItem('fft:sync', rawSync)
    },
    {
      raw: rawData ?? (data ? JSON.stringify(data) : null),
      me,
      rawSync: sync ? JSON.stringify({ ...defaultSync, ...sync }) : null,
    },
  )
}
