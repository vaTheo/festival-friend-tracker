import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { expect, test, type CDPSession, type Page } from '@playwright/test'
import type { AppData } from '../../src/domain/types'
import { bigData, festivals, people, seed, seedData } from './fixtures'
import { hoverStage, sceneStages, scenesReady, scroller, scrollToWeek } from './helpers'

// Scene rendering bench (Three.js perf pass after 003): it REPORTS, it never fails on a number.
// Measured from outside the app: wrapped WebGL2 calls (draws, triangles, live GL objects), timed rAF
// callbacks, process CPU (CDP SystemInfo, GPU process included: SwiftShader rasterises there), JS heap.
// three's own `renderer.info` is read through `canvas.__fftSceneInfo()` when the renderer exposes it,
// null otherwise. Under SwiftShader the frame-time governor (R11) turns the scenes still within ~1 s, so
// the frame windows run with the governor PINNED at full detail (see `instrumentPage`): they measure the
// cost of drawing what the owner sees at level 0. The load test keeps the governor live and reports when
// it steps down (later or never = cheaper frames). Run: `npm run build && E2E_PREVIEW=1 npx playwright test tests/e2e/perf-scenes.spec.ts
// --project desktop --workers 1` (or `npm run bench`, tag @bench: kept out of `npm run e2e` and `npm run perf`);
// results in test-results/perf-scenes.json.

// 016: no offline worker, so its first-visit downloads never weigh on the budgets measured since 003.
test.use({ reducedMotion: 'no-preference', trace: 'off', serviceWorkers: 'block' })

const OUT = 'test-results/perf-scenes.json'
// Animated calendar frames per window: ~4 s at the 30 fps cap; the window also ends after WINDOW_MS
// (a slow machine) or as soon as the governor turns the scenes still.
const FRAMES = 120
const WINDOW_MS = 15_000
const LOAD_SAMPLES = 3
// How long the load test watches the live governor after the scenes are ready.
const GOVERNOR_MS = 8_000
const READY_MS = 20_000
const TOGGLES = 6
// ~one week row is 96 px (perf.spec.ts scrolls 13 steps for 3 months): 7 steps of 4 weeks ≈ 6 months.
const STEP_PX = 4 * 96
const SIX_MONTHS = 7

/** Page-side counters, one set per WebGL context and one for the whole page. */
type Counters = Record<
  'draws' | 'triangles' | 'lines' | 'useProgram' | 'uniforms' | 'bindTexture' | 'bindVao' | 'bufferBytes' | 'texUploads',
  number
>

/** One rAF callback that issued at least one draw call. */
interface FrameRecord extends Counters {
  /** Real `performance.now()` at the callback start (ms since navigation). */
  t: number
  /** CPU time of the callback (three's scene traversal, uniforms and GL command submission). */
  ms: number
  ctx: number
  detail: string | null
}

interface ContextSnapshot {
  id: number
  kind: 'calendar' | 'card' | 'other'
  live: Record<string, number>
  totals: Counters
}

interface Mark {
  t: number
  what: string
  value: string | null
}

interface BenchRead {
  frames: FrameRecord[]
  frameCount: number
  contexts: ContextSnapshot[]
  marks: Mark[]
  rafCallbacks: number
  rafMs: number
  longTasks: number
  longTaskMs: number
  now: number
  /** Epoch ms of the document's navigation start, to turn `t` into node-side times. */
  timeOrigin: number
  realClock: boolean
}

// Optional: a cast from `window` needs it; the init script sets it before any read.
type BenchWindow = Window & { __fftBench?: { read(from: number): BenchRead; now(): number; wrapRaf(): void } }

/** three's renderer.info, as the hook should return it (see the report: one getter in renderer.ts). */
interface SceneInfo {
  calls: number
  triangles: number
  points: number
  lines: number
  frame: number
  programs: number
  geometries: number
  textures: number
}

/**
 * Init script, registered BEFORE `seed()`: `page.clock` (even `setFixedTime`) swaps `performance` for a
 * fake rounded to whole ms, so the real one is kept here. Wraps WebGL2 calls and rAF callbacks.
 * `pin`: rAF callbacks get a timestamp that advances 34 ms per real frame and the app's
 * `performance.now()` stands still inside a callback, so the governor sees cheap, on-time frames and
 * stays at level 0 (scenes animate in slow motion; the GL work per frame is the same).
 */
function instrumentPage(pin: boolean) {
  const perf = window.performance
  const realClock = perf instanceof Performance
  const now = () => Performance.prototype.now.call(perf)
  const zero = (): Counters => ({ draws: 0, triangles: 0, lines: 0, useProgram: 0, uniforms: 0, bindTexture: 0, bindVao: 0, bufferBytes: 0, texUploads: 0 })
  const total = zero()
  const contexts: { canvas: HTMLCanvasElement; live: Record<string, number>; totals: Counters }[] = []
  const ids = new WeakMap<object, number>()
  const frames: FrameRecord[] = []
  const marks: Mark[] = []
  let lastCtx = -1
  let rafCallbacks = 0
  let rafMs = 0
  let longTasks = 0
  let longTaskMs = 0

  const getContext = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, ...a: unknown[]) => unknown
  // `getContext` is overloaded per context id: no typed assignment accepts one wrapper for all of them.
  ;(HTMLCanvasElement.prototype as unknown as { getContext: typeof getContext }).getContext = function (...a) {
    const ctx = getContext.apply(this, a)
    if (ctx && a[0] === 'webgl2' && !ids.has(ctx as object)) {
      ids.set(ctx as object, contexts.length)
      contexts.push({ canvas: this, live: {}, totals: zero() })
    }
    return ctx
  }

  // Wrapped by name: the prototype has no index signature, and its constants are not functions.
  const proto = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>
  const wrap = (name: string, count: (c: Counters, a: unknown[]) => void) => {
    const orig = proto[name]
    if (typeof orig !== 'function') return
    proto[name] = function (this: object, ...a: unknown[]) {
      const i = ids.get(this)
      if (i !== undefined) {
        count(contexts[i].totals, a)
        count(total, a)
        lastCtx = i
      }
      return orig.apply(this, a)
    }
  }
  // [mode, vertex count, instances] of each draw call.
  const drawArgs: Record<string, (a: unknown[]) => number[]> = {
    drawArrays: (a) => [a[0], a[2], 1] as number[],
    drawElements: (a) => [a[0], a[1], 1] as number[],
    drawArraysInstanced: (a) => [a[0], a[2], a[3]] as number[],
    drawElementsInstanced: (a) => [a[0], a[1], a[4]] as number[],
    drawRangeElements: (a) => [a[0], a[3], 1] as number[],
  }
  for (const [name, args] of Object.entries(drawArgs)) {
    wrap(name, (c, a) => {
      const [mode, n, instances] = args(a)
      c.draws++
      if (mode === 4) c.triangles += (n / 3) * instances
      else if (mode === 5 || mode === 6) c.triangles += Math.max(0, n - 2) * instances
      else if (mode === 1) c.lines += (n / 2) * instances
      else if (mode === 2 || mode === 3) c.lines += n * instances
    })
  }
  wrap('useProgram', (c) => c.useProgram++)
  wrap('bindTexture', (c) => c.bindTexture++)
  wrap('bindVertexArray', (c) => c.bindVao++)
  for (const name of Object.keys(proto)) if (name.startsWith('uniform')) wrap(name, (c) => c.uniforms++)
  const bytes = (data: unknown) => (typeof data === 'number' ? data : ((data as ArrayBufferView | null)?.byteLength ?? 0))
  wrap('bufferData', (c, a) => (c.bufferBytes += bytes(a[1])))
  wrap('bufferSubData', (c, a) => (c.bufferBytes += bytes(a[2])))
  for (const name of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'texStorage2D']) wrap(name, (c) => c.texUploads++)

  // Live GL objects per context: a count that grows after scrolling away and back is a leak.
  const kinds = ['Buffer', 'Texture', 'Program', 'Shader', 'VertexArray', 'Framebuffer', 'Renderbuffer']
  for (const kind of kinds) {
    for (const [prefix, step] of [['create', 1], ['delete', -1]] as const) {
      const orig = proto[prefix + kind]
      if (typeof orig !== 'function') continue
      proto[prefix + kind] = function (this: object, ...a: unknown[]) {
        const i = ids.get(this)
        const result = orig.apply(this, a)
        if (i !== undefined && (step === 1 ? result : a[0])) contexts[i].live[kind] = (contexts[i].live[kind] ?? 0) + step
        return result
      }
    }
  }

  const sceneDetail = () => document.querySelector('[data-testid="scene-canvas"]')?.getAttribute('data-scene-detail') ?? null
  // Runs from `wrapAppClock`, after page.clock has swapped `performance` and `requestAnimationFrame`
  // (the app calls the swapped ones, so a wrapper installed here, before the clock, would see nothing).
  const wrapRaf = () => {
    let frozen: number | null = null
    let lastReal = -1
    let virtual = 0
    if (pin) {
      const appPerf = window.performance
      const appNow = appPerf.now.bind(appPerf)
      Object.defineProperty(appPerf, 'now', { configurable: true, value: () => frozen ?? appNow() })
    }
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (cb) =>
      raf((time) => {
        if (time !== lastReal) {
          lastReal = time
          virtual = virtual ? virtual + 34 : time
        }
        const before = { ...total }
        const start = now()
        if (pin) frozen = window.performance.now()
        try {
          cb(pin ? virtual : time)
        } finally {
          frozen = null
          const ms = now() - start
          rafCallbacks++
          rafMs += ms
          if (total.draws > before.draws && frames.length < 100_000) {
            const delta = zero()
            for (const key of Object.keys(delta) as (keyof Counters)[]) delta[key] = total[key] - before[key]
            frames.push({ t: start, ms, ctx: lastCtx, detail: contexts[lastCtx]?.canvas.dataset.testid === 'scene-canvas' ? sceneDetail() : null, ...delta })
          }
        }
      })
  }

  new MutationObserver((records) => {
    for (const { target, attributeName } of records) {
      const el = target as HTMLElement
      marks.push({ t: now(), what: `${el.dataset.testid ?? el.tagName}.${attributeName}`, value: el.getAttribute(attributeName!) })
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-scenes-ready', 'data-scene-state', 'data-scene-detail'] })

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        longTasks++
        longTaskMs += entry.duration
      }
    }).observe({ type: 'longtask', buffered: true })
  } catch {
    // No longtask entries in this browser: the counts stay 0.
  }

  const kindOf = (canvas: HTMLCanvasElement): ContextSnapshot['kind'] =>
    canvas.dataset.testid === 'scene-canvas' ? 'calendar' : canvas.closest('[data-testid="card-stage"]') ? 'card' : 'other'
  ;(window as BenchWindow).__fftBench = {
    now,
    wrapRaf,
    read: (from) => ({
      frames: frames.slice(from),
      frameCount: frames.length,
      contexts: contexts.map((c, id) => ({ id, kind: kindOf(c.canvas), live: { ...c.live }, totals: { ...c.totals } })),
      marks: [...marks],
      rafCallbacks,
      rafMs,
      longTasks,
      longTaskMs,
      now: now(),
      timeOrigin: perf.timeOrigin,
      realClock,
    }),
  }
}

/** Second init script, registered after `seed()` installed page.clock. */
function wrapAppClock() {
  ;(window as BenchWindow).__fftBench!.wrapRaf()
}

// ---- Node side ---------------------------------------------------------------------------------

const round = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits
const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0)
const quantile = (values: number[], q: number) => {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}
const median = (values: number[]) => quantile(values, 0.5)

const read = (page: Page, from = 0) => page.evaluate((from) => (window as BenchWindow).__fftBench!.read(from), from)

/**
 * Opens a page with the bench instrumentation, seeded with `data` (date frozen at 1 June 2027); returns
 * the node-side epoch ms just before navigation. `pin` keeps the governor at level 0.
 */
async function openBench(page: Page, data: AppData, me: string, pin = true): Promise<number> {
  await page.addInitScript(instrumentPage, pin)
  await seed(page, { webgl: true, data, me })
  await page.addInitScript(wrapAppClock)
  const start = Date.now()
  await page.goto('/')
  return start
}

/**
 * Scenes ready, then the pointer on a stage (`festivalId`'s, else the first one): since T090 a calendar
 * stage animates only while hovered, so a frame window measures one live stage over still pictures.
 */
async function calendarRunning(page: Page, festivalId?: string) {
  await scenesReady(page)
  const stages = await sceneStages(page)
  const target = stages.find((s) => festivalId === undefined || s.festivalId === festivalId) ?? stages[0]
  await hoverStage(page, target.festivalId, target.segment)
  await expect(page.getByTestId('scene-overlay')).toHaveAttribute('data-scene-state', 'running')
}

/** three's renderer.info of the calendar and card canvases through the hook, null without it. */
function readSceneInfo(page: Page) {
  return page.evaluate(() => {
    const info = (canvas: Element | null) => {
      const hook = (canvas as (Element & { __fftSceneInfo?: () => SceneInfo }) | null)?.__fftSceneInfo
      return typeof hook === 'function' ? hook() : null
    }
    return {
      calendar: info(document.querySelector('[data-testid="scene-canvas"]')),
      card: info(document.querySelector('[data-testid="card-stage"] canvas')),
    }
  })
}

async function processCpu(browserCdp: CDPSession): Promise<Record<string, number>> {
  const { processInfo } = (await browserCdp.send('SystemInfo.getProcessInfo')) as {
    processInfo: { type: string; cpuTime: number }[]
  }
  const byType: Record<string, number> = {}
  for (const { type, cpuTime } of processInfo) byType[type] = (byType[type] ?? 0) + cpuTime * 1000
  return byType
}

async function heap(cdp: CDPSession) {
  await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = (await cdp.send('Performance.getMetrics')) as { metrics: { name: string; value: number }[] }
  const metric = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0
  return { jsHeapUsedMB: round(metric('JSHeapUsedSize') / 2 ** 20), domNodes: metric('Nodes'), jsListeners: metric('JSEventListeners') }
}

function summariseFrames(frames: FrameRecord[], durationMs: number) {
  const gaps = frames.slice(1).map((f, i) => f.t - frames[i].t)
  const per = (key: keyof Counters) => round(mean(frames.map((f) => f[key])), 1)
  return {
    frames: frames.length,
    windowMs: Math.round(durationMs),
    fps: round((frames.length * 1000) / Math.max(1, durationMs), 1),
    cpuMsAvg: round(mean(frames.map((f) => f.ms))),
    cpuMsP90: round(quantile(frames.map((f) => f.ms), 0.9)),
    cpuMsMax: round(Math.max(0, ...frames.map((f) => f.ms))),
    gapMsAvg: round(mean(gaps)),
    gapMsP90: round(quantile(gaps, 0.9)),
    drawCallsPerFrame: per('draws'),
    trianglesPerFrame: per('triangles'),
    linesPerFrame: per('lines'),
    useProgramPerFrame: per('useProgram'),
    uniformCallsPerFrame: per('uniforms'),
    bindTexturePerFrame: per('bindTexture'),
    bufferBytesPerFrame: per('bufferBytes'),
    texUploadsPerFrame: per('texUploads'),
    detailLevels: [...new Set(frames.map((f) => f.detail))],
  }
}

/** Merges `section` into the JSON report, so each test adds its own key and a failed test loses only its own. */
function report(section: string, value: unknown) {
  const all: Record<string, unknown> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {}
  all[section] = value
  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, `${JSON.stringify(all, null, 2)}\n`)
  const text = JSON.stringify(value)
  test.info().annotations.push({ type: 'perf-scenes', description: `${section}: ${text}` })
  console.log(`[perf-scenes] ${section}: ${text}`)
}

/**
 * Up to FRAMES animated calendar frames from now (fewer when WINDOW_MS runs out or the governor goes
 * still): CPU per rAF draw, GL work per frame, process CPU per second and per frame, live GL objects.
 */
async function measureWindow(page: Page, browserCdp: CDPSession) {
  const start = await read(page)
  const calendarIds = (state: BenchRead) => new Set(state.contexts.filter((c) => c.kind === 'calendar').map((c) => c.id))
  const cpu0 = await processCpu(browserCdp)
  const t0 = Date.now()
  await expect
    .poll(
      async () => {
        const now = await read(page, start.frameCount)
        const ids = calendarIds(now)
        const count = now.frames.filter((f) => ids.has(f.ctx)).length
        const state = await page.getByTestId('scene-overlay').getAttribute('data-scene-state')
        return count >= FRAMES || state !== 'running' || Date.now() - t0 > WINDOW_MS
      },
      { timeout: WINDOW_MS + 15_000, intervals: [250] },
    )
    .toBe(true)
  const end = await read(page, start.frameCount)
  const cpu1 = await processCpu(browserCdp)
  const ids = calendarIds(end)
  const frames = end.frames.filter((f) => ids.has(f.ctx))
  const durationMs = frames.length > 1 ? frames[frames.length - 1].t - frames[0].t : end.now - start.now
  const wallMs = end.now - start.now
  const cpuDelta = Object.fromEntries(Object.keys(cpu1).map((k) => [k, cpu1[k] - (cpu0[k] ?? 0)]))
  const rendererPlusGpu = (cpuDelta.renderer ?? 0) + (cpuDelta.GPU ?? 0)
  const calendar = end.contexts.find((c) => ids.has(c.id))
  const stages = await sceneStages(page)
  return {
    ...summariseFrames(frames, durationMs),
    processCpuMsPerSecond: Object.fromEntries(Object.entries(cpuDelta).map(([k, v]) => [k, round((v * 1000) / wallMs, 0)])),
    processCpuMsPerFrame: frames.length ? round(rendererPlusGpu / frames.length, 1) : null,
    longTasks: end.longTasks - start.longTasks,
    longTaskMs: round(end.longTaskMs - start.longTaskMs, 0),
    liveGl: calendar?.live ?? null,
    sceneState: await page.getByTestId('scene-overlay').getAttribute('data-scene-state'),
    sceneDetail: await page.getByTestId('scene-canvas').getAttribute('data-scene-detail'),
    stages: stages.length,
    characters: stages.reduce((n, s) => n + s.characters, 0),
    rendererInfo: (await readSceneInfo(page)).calendar,
    realClock: end.realClock,
  }
}

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the bench is desktop only (owner laptop method, R23)')
})

type LoadSample = Record<string, number | null>

/** One fresh page, governor live: time to scenes ready, then how long full detail lasts. */
async function loadSample(page: Page): Promise<{ sample: LoadSample; stuck?: unknown }> {
  const navStart = await openBench(page, bigData(), 'p0', false)
  // Not ready in READY_MS is a finding to report (marks attached), not a reason to drop the run.
  const gotReady = await page
    .locator('[data-testid="scene-overlay"][data-scenes-ready="true"]')
    .waitFor({ state: 'attached', timeout: READY_MS })
    .then(
      () => true,
      () => false,
    )
  if (!gotReady) {
    const stuck = await read(page)
    return { sample: { gotoToScenesReadyMs: null }, stuck: { marks: stuck.marks, frames: stuck.frameCount, contexts: stuck.contexts } }
  }
  const readyAt = Date.now()
  await expect
    .poll(async () => (await page.getByTestId('scene-overlay').getAttribute('data-scene-state')) === 'still' || Date.now() - readyAt > GOVERNOR_MS, {
      timeout: GOVERNOR_MS + 15_000,
      intervals: [250],
    })
    .toBe(true)
  const state = await read(page)
  // Bench `t` values are ms since this document's navigation start; node-side: since `goto`.
  const sinceGoto = (t: number) => Math.round(state.timeOrigin + t - navStart)
  const mark = (what: string, value: string) => state.marks.find((m) => m.what === what && m.value === value)
  const ready = mark('scene-overlay.data-scenes-ready', 'true')
  const level1 = mark('scene-canvas.data-scene-detail', '1')
  const level2 = mark('scene-canvas.data-scene-detail', '2')
  const calendar = state.contexts.find((c) => c.kind === 'calendar')
  const fullDetail = state.frames.filter((f) => f.ctx === calendar?.id && f.detail === '0')
  return {
    sample: {
      gotoToScenesReadyMs: ready ? sinceGoto(ready.t) : null,
      readyToLevel1Ms: ready && level1 ? Math.round(level1.t - ready.t) : null,
      readyToStillMs: ready && level2 ? Math.round(level2.t - ready.t) : null,
      fullDetailFrames: fullDetail.length,
      fullDetailCpuMsAvg: round(mean(fullDetail.map((f) => f.ms))),
      fullDetailCpuMsP90: round(quantile(fullDetail.map((f) => f.ms), 0.9)),
      fullDetailGapMsAvg: round(mean(fullDetail.slice(1).map((f, j) => f.t - fullDetail[j].t))),
      glPrograms: calendar?.live.Program ?? null,
      longTaskMsToNow: round(state.longTaskMs, 0),
    },
  }
}

// Governor live (not pinned): how long a fresh page takes to draw its scenes, and how long they stay
// animated at full detail before the governor steps down (null: still running after GOVERNOR_MS).
// Nothing is hovered here: since T108 every stage with friends moves on the 12 fps ambient beat (30
// only under hover), so the canvas stays running and a null `readyToStillMs` means no step down.
// One test per sample: page.clock belongs to the context, so a second page of the same context would
// get the fake `performance` before the bench could keep the real one.
for (let i = 1; i <= LOAD_SAMPLES; i++) {
  // Given 50 festivals and 10 people on a fresh page, governor live
  // When the page loads and the scenes start
  // Then navigation → scenes ready and the time until the governor steps down are reported
  test(`scene bench: load to scenes ready and governor, 50 festivals, sample ${i} @bench`, async ({ page }) => {
    const { sample, stuck } = await loadSample(page)
    if (stuck) report(`loadStuck${i}`, stuck)
    const previous = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')).load?.samples ?? []) : []
    const samples: LoadSample[] = [...previous, sample]
    const med = (key: string) => {
      const values = samples.flatMap((s) => (typeof s[key] === 'number' ? [s[key]] : []))
      return values.length ? median(values) : null
    }
    report('load', {
      gotoToScenesReadyMsMedian: med('gotoToScenesReadyMs'),
      readyToStillMsMedian: med('readyToStillMs'),
      fullDetailFramesMedian: med('fullDetailFrames'),
      fullDetailCpuMsAvgMedian: med('fullDetailCpuMsAvg'),
      glProgramsAfterLoad: med('glPrograms'),
      samples,
    })
  })
}

// Given 50 festivals and 10 people, governor pinned at full detail
// When the June 2027 weeks animate for FRAMES frames
// Then CPU, GL calls, triangles, process CPU and live GL objects per frame are reported
test('scene bench: animated frames, 50 festivals @bench', async ({ page, browser }) => {
  const browserCdp = await browser.newBrowserCDPSession()
  await openBench(page, bigData(), 'p0')
  await calendarRunning(page)
  report('framesFifty', await measureWindow(page, browserCdp))
})

// Given the seed fixture (Nuits sonores, Hellfest, Download in June), governor pinned
// When the June weeks animate for FRAMES frames
// Then the same per-frame figures are reported
test('scene bench: animated frames, June fixture @bench', async ({ page, browser }) => {
  const browserCdp = await browser.newBrowserCDPSession()
  await openBench(page, seedData, people.theo.id)
  await calendarRunning(page)
  report('framesJune', await measureWindow(page, browserCdp))
})

// Given the Hadra week (the largest dancefloor crowd), governor pinned
// When that week animates for FRAMES frames
// Then the same per-frame figures are reported
test('scene bench: animated frames, Hadra dancefloor week @bench', async ({ page, browser }) => {
  const browserCdp = await browser.newBrowserCDPSession()
  await openBench(page, seedData, people.theo.id)
  await calendarRunning(page)
  await scrollToWeek(page, '2027-07-12')
  await expect
    .poll(async () => (await sceneStages(page)).some((s) => s.festivalId === festivals.hadra.id && s.cast))
    .toBe(true)
  await calendarRunning(page, festivals.hadra.id)
  report('framesHadra', await measureWindow(page, browserCdp))
})

type ToggleTimer = { toggleTimer?: Promise<number> }

/** Clicks the card's attendance button and returns ms from the click to the painted opposite label. */
async function toggleToPaint(page: Page, from: string, to: string): Promise<number> {
  await page.evaluate((to) => {
    const dialog = document.querySelector('[role="dialog"]')!
    ;(window as ToggleTimer).toggleTimer = new Promise<number>((resolve) => {
      const now = () => (window as BenchWindow).__fftBench!.now()
      let start = 0
      addEventListener('click', () => (start = now()), { capture: true, once: true })
      const done = () => [...dialog.querySelectorAll('button')].some((b) => b.textContent?.trim() === to)
      new MutationObserver((_, observer) => {
        if (!start || !done()) return
        observer.disconnect()
        requestAnimationFrame(() => setTimeout(() => resolve(now() - start), 0))
      }).observe(dialog, { childList: true, subtree: true, characterData: true })
    })
  }, to)
  await page.getByRole('dialog').getByRole('button', { name: from, exact: true }).click()
  const ms = await page.evaluate(() => (window as ToggleTimer).toggleTimer!)
  await expect(page.getByRole('dialog').getByRole('button', { name: to, exact: true })).toBeVisible()
  return round(ms, 1)
}

// Given 50 festivals, scenes running and the card of a festival with 10 attendees open (card stage drawn)
// When "Je viens" / "Je ne viens plus" is pressed TOGGLES times
// Then click → painted label latency and the card stage's frame cost are reported
test('scene bench: "Je viens" toggle with the card open @bench', async ({ page }) => {
  await openBench(page, bigData(), 'p0')
  await calendarRunning(page)
  // f19: 10 attendees, p0 among them (same card as perf.spec.ts).
  const bar = page.locator('[data-testid="festival-bar"][data-festival-id="f19"]').first()
  await bar.scrollIntoViewIfNeeded()
  await bar.click()
  const stage = page.getByRole('dialog').getByTestId('card-stage')
  await expect(stage).toHaveAttribute('data-scenes-ready', 'true')
  const before = await read(page)
  const samples: number[] = []
  for (let i = 0; i < TOGGLES; i++) {
    const [from, to] = i % 2 === 0 ? ['Je ne viens plus', 'Je viens'] : ['Je viens', 'Je ne viens plus']
    samples.push(await toggleToPaint(page, from, to))
    await expect(stage).toHaveAttribute('data-scenes-ready', 'true')
  }
  const after = await read(page, before.frameCount)
  const card = after.contexts.find((c) => c.kind === 'card')
  const cardFrames = after.frames.filter((f) => f.ctx === card?.id)
  report('toggleCardOpen', {
    clickToPaintMsMedian: median(samples),
    clickToPaintMsMax: Math.max(...samples),
    samples,
    longTasks: after.longTasks - before.longTasks,
    longTaskMs: round(after.longTaskMs - before.longTaskMs, 0),
    cardFrames: summariseFrames(cardFrames, cardFrames.length > 1 ? cardFrames[cardFrames.length - 1].t - cardFrames[0].t : 0),
    cardLiveGl: card?.live ?? null,
    rendererInfo: await readSceneInfo(page),
  })
})

/** What the memory bench reads after each 6-month round trip. */
interface MemorySnapshot {
  jsHeapUsedMB: number
  domNodes: number
  jsListeners: number
  gl: Record<string, number> | null
  rendererInfo: SceneInfo | null
}

/**
 * One page shared by the two memory tests below (serial): the second round trip must run on the page
 * the first one warmed, or a leak could not be told from caches filling. Each test does one bounded
 * round trip within the default timeout (T093: one 180 s test broke "never raise a timeout").
 */
const memory: {
  page?: Page
  cdp?: CDPSession
  startTop: number
  before?: MemorySnapshot
  after?: MemorySnapshot
  firstTrip?: Record<string, unknown>
} = { startTop: 0 }

async function memorySnapshot(page: Page, cdp: CDPSession): Promise<MemorySnapshot> {
  const gl = (await read(page)).contexts.find((c) => c.kind === 'calendar')?.live ?? null
  return { ...(await heap(cdp)), gl, rendererInfo: (await readSceneInfo(page)).calendar }
}

/**
 * 6 months forward and back by wheel steps, then the scenes running again; returns each step's ms.
 * The wheel goes through the hovered stage's pointer: the stage under it animates at every step.
 */
async function scrollRoundTrip(page: Page, startTop: number): Promise<number[]> {
  const steps: number[] = []
  for (const dy of [STEP_PX, -STEP_PX]) {
    for (let i = 0; i < SIX_MONTHS; i++) {
      const top = await scroller(page).evaluate((el) => el.scrollTop)
      const t = Date.now()
      await page.mouse.wheel(0, dy)
      await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).not.toBe(top)
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))))
      steps.push(Date.now() - t)
    }
  }
  await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBeLessThanOrEqual(startTop + STEP_PX)
  await calendarRunning(page)
  return steps
}

const growth = (from: MemorySnapshot, to: MemorySnapshot) =>
  from.gl && to.gl ? Object.fromEntries(Object.keys(to.gl).map((k) => [k, to.gl![k] - (from.gl![k] ?? 0)])) : null

test.describe('scene bench: memory after scrolling 6 months and back', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }, testInfo) => {
    if (testInfo.project.name !== 'desktop') return
    // Not the `page` fixture, which lives for one test: same options as the bench's other pages.
    const page = await browser.newPage({ reducedMotion: 'no-preference' })
    memory.page = page
    memory.cdp = await page.context().newCDPSession(page)
    await memory.cdp.send('Performance.enable')
    await openBench(page, bigData(), 'p0')
    await calendarRunning(page)
    memory.startTop = await scroller(page).evaluate((el) => el.scrollTop)
    memory.before = await memorySnapshot(page, memory.cdp)
  })

  test.afterAll(async () => {
    await memory.page?.context().close()
  })

  // Given 50 festivals with scenes running
  // When the calendar scrolls 6 months forward and back once
  // Then JS heap, DOM node and live GL object growth, scroll step times and frame CPU are reported
  //      (growth after this first trip is caches filling)
  test('first round trip @bench', async () => {
    const { page, cdp, before } = memory
    const marker = await read(page!)
    const steps = await scrollRoundTrip(page!, memory.startTop)
    const during = await read(page!, marker.frameCount)
    const after = await memorySnapshot(page!, cdp!)
    memory.after = after
    const calendar = during.contexts.find((c) => c.kind === 'calendar')
    const scrollFrames = during.frames.filter((f) => f.ctx === calendar?.id)
    memory.firstTrip = {
      jsHeapGrowthMB: round(after.jsHeapUsedMB - before!.jsHeapUsedMB),
      domNodeGrowth: after.domNodes - before!.domNodes,
      glObjectGrowth: growth(before!, after),
      before,
      after,
      scrollStepMsAvg: round(mean(steps)),
      scrollStepMsP90: quantile(steps, 0.9),
      scrollStepMsMax: Math.max(...steps),
      scrollFrameCpuMsP90: round(quantile(scrollFrames.map((f) => f.ms), 0.9)),
      scrollFrameCpuMsMax: round(Math.max(0, ...scrollFrames.map((f) => f.ms))),
      longTasks: during.longTasks - marker.longTasks,
      longTaskMs: round(during.longTaskMs - marker.longTaskMs, 0),
    }
    report('memoryScroll6Months', memory.firstTrip)
  })

  // Given the page of the first round trip, its caches filled
  // When the calendar scrolls 6 months forward and back a second time
  // Then the growth of this second trip is reported (`secondTrip`): any growth again is a leak (T091)
  test('second round trip, leak check @bench', async () => {
    const { page, cdp, after } = memory
    await scrollRoundTrip(page!, memory.startTop)
    const second = await memorySnapshot(page!, cdp!)
    report('memoryScroll6Months', {
      ...memory.firstTrip,
      secondTrip: {
        jsHeapGrowthMB: round(second.jsHeapUsedMB - after!.jsHeapUsedMB),
        domNodeGrowth: second.domNodes - after!.domNodes,
        glObjectGrowth: growth(after!, second),
      },
      second,
    })
  })
})
