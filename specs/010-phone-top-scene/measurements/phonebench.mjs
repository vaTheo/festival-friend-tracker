// T201: SC-005 / US3-2 / FR-005 of feature 010. Phone boost (new) against the old build, same 16-festival page, production
// builds, headless Chromium on the real GPU (ANGLE over EGL, no window). Copy of 006 appbench.mjs with a phone context
// (375 x 812 at 2x, isMobile, hasTouch; phone cells use tap() only, never the mouse) and the seven cells of research R12.
// Usage: node phonebench.mjs --mode egl --old 6286 --new 6186 --out <dir> [--reps 2] [--window 25000] [--settle 5000]
//        node phonebench.mjs --mode idle --new 6186 --out <dir>      (headless SwiftShader: no attendees, reduced motion)
import { mkdirSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import {
  acquireLock, browserPid, chromium, cdpMetrics, cpuPct, cpuTicks, gapStats, launch, loadavg, pageProbe, parseArgs, rendererString, round,
} from './lib.mjs'

const args = parseArgs(process.argv.slice(2))
const OUT = args.out
const REPS = Number(args.reps ?? 2)
const WINDOW = Number(args.window ?? 25000)
const SETTLE = Number(args.settle ?? 5000)
const DPR = Number(args.dpr ?? 2)
mkdirSync(OUT, { recursive: true })

const stamp = '2026-12-01T10:00:00.000Z'
const colors = ['#DC2626', '#EA580C', '#CA8A04', '#65A30D', '#16A34A', '#0D9488', '#0891B2', '#2563EB', '#7C3AED', '#DB2777']
// Per week: Mon-Tue, Wed, Thu-Fri, Sat-Sun (4 stages a week, 4 weeks = 16 stages).
const SLOTS = [[0, 1], [2, 2], [3, 4], [5, 6]]

// one: a single festival (Sat-Sun of the first week, 8 people), for the US3-2 cells.
function data(withPeople, one = false) {
  const now = new Date()
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7), 12)
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const day = (n) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + n, 12)
  const people = colors.map((color, i) => ({ id: `p${i}`, name: `Personne ${i + 1}`, color, updatedAt: stamp }))
  const festivals = []
  const attendance = []
  for (let w = 0; w < 4; w++) {
    SLOTS.forEach(([a, b], s) => {
      const i = w * 4 + s
      if (one && i !== 3) return
      festivals.push({ id: `f${i}`, name: `Festival ${i + 1}`, startDate: iso(day(w * 7 + a)), endDate: iso(day(w * 7 + b)), startTime: null, endTime: null, camping: i % 2 === 0, musicStyle: 'Rock', volunteering: false, eventUrl: null, ticketUrl: null, notes: '', createdAt: stamp, updatedAt: stamp })
      if (withPeople) for (let p = 0; p < (one ? 8 : (i % 8) + 1); p++) attendance.push({ festivalId: `f${i}`, personId: `p${p}`, updatedAt: stamp })
    })
  }
  return { version: 2, people, festivals, attendance }
}

const stages = (page) =>
  page.locator('[data-testid="scene-overlay"] [data-testid="scene-stage"]').evaluateAll((nodes) =>
    nodes.map((el) => {
      const r = el.getBoundingClientRect()
      return { festivalId: el.dataset.festivalId, characters: Number(el.dataset.characters), box: { x: r.x, y: r.y, width: r.width, height: r.height } }
    }),
  )
// Frames that drew anything, including WEBGL_multi_draw calls (the new engine batches; lib's probe misses them).
function frameProbe() {
  const f = (window.__frames = { frames: 0, calls: 0 })
  let last = null
  const hit = () => {
    f.calls++
    const t = document.timeline.currentTime
    if (t !== last) (last = t), f.frames++
  }
  const wrap = (o, k) => {
    const fn = o[k]
    if (typeof fn === 'function') o[k] = function (...a) { hit(); return fn.apply(this, a) }
  }
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) wrap(C.prototype, k)
    const ge = C.prototype.getExtension
    C.prototype.getExtension = function (name) {
      const ext = ge.call(this, name)
      if (ext && /multi_draw/i.test(name) && !ext.__wrapped) {
        ext.__wrapped = true
        for (const k of Object.keys(Object.getPrototypeOf(ext)).concat(Object.keys(ext))) if (/^multiDraw/.test(k)) wrap(ext, k)
        for (const k of ['multiDrawArraysWEBGL', 'multiDrawElementsWEBGL', 'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL']) if (!Object.prototype.hasOwnProperty.call(ext, k)) wrap(ext, k)
      }
      return ext
    }
  }
}
// Headless only: SwiftShader is slow, so the frame-time governor would turn every scene still and an idle
// check would prove nothing. Like tests/e2e/perf-scenes.spec.ts `pin`: page time advances 34 ms per real
// frame and stands still inside it, so the governor sees cheap on-time frames and stays at full detail.
function pinClock() {
  const realRaf = window.requestAnimationFrame.bind(window)
  let T = performance.now()
  performance.now = () => T
  let queue = new Map()
  let next = 1
  let scheduled = false
  const run = () => {
    scheduled = false
    T += 34
    const list = queue
    queue = new Map()
    for (const cb of list.values()) cb(T)
  }
  window.requestAnimationFrame = (cb) => {
    const id = next++
    queue.set(id, cb)
    if (!scheduled) (scheduled = true), realRaf(run)
    return id
  }
  window.cancelAnimationFrame = (id) => void queue.delete(id)
}
const readBench = (page) => page.evaluate(() => ({ draws: window.__frames.calls, drawFrames: window.__frames.frames, contexts: window.__bench.contexts, lost: window.__bench.lost.length }))

const PHONE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
const LAPTOP = { viewport: { width: 1280, height: 800 } }

async function open(browser, port, { withPeople = true, one = false, phone = false, reducedMotion = 'no-preference', pin = false } = {}) {
  const device = phone ? PHONE : LAPTOP
  const context = await browser.newContext({ ...device, deviceScaleFactor: DPR, reducedMotion })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
  const d = data(withPeople, one)
  await page.addInitScript(({ raw, me }) => {
    if (sessionStorage.getItem('fft:bench-seeded')) return
    sessionStorage.setItem('fft:bench-seeded', '1')
    localStorage.clear()
    localStorage.setItem('fft:data', raw)
    localStorage.setItem('fft:me', me)
  }, { raw: JSON.stringify(d), me: d.people[0].id })
  await page.addInitScript(pageProbe, { countDraws: false })
  await page.addInitScript(frameProbe)
  if (pin) await page.addInitScript(pinClock)
  await page.goto(`http://localhost:${port}/`)
  await page.locator('[data-testid="scene-overlay"][data-scenes-ready="true"]').waitFor({ state: 'attached', timeout: 60_000 })
  // The calendar opens months back on this build: jump to the seeded weeks like a user.
  const today = page.getByRole('button', { name: "Aujourd'hui" })
  await (phone ? today.tap() : today.click())
  await page.waitForTimeout(1500)
  // End the old engine's intro like a user (tests/e2e calmScenes), then rest the pointer away.
  const header = page.locator('[data-calendar-scroller] [role=columnheader]').first()
  if (phone) await header.tap()
  else {
    await header.click()
    await page.mouse.move(4, 4)
  }
  return { page, errors, height: device.viewport.height }
}

async function hover(page, height) {
  const visible = (await stages(page)).filter((s) => s.box.y >= 0 && s.box.y + s.box.height <= height)
  // No stage at all (no attendees): rest the pointer on the calendar's middle instead.
  // Same festival on both engines: f7, 8 people (the old engine counts its characters differently).
  const target = visible.find((s) => s.festivalId === 'f7') ?? visible.sort((a, b) => b.characters - a.characters)[0] ?? { festivalId: 'none', characters: 0, box: { x: 540, y: 300, width: 200, height: 160 } }
  const at = { x: target.box.x + target.box.width / 2, y: target.box.y + target.box.height * 0.75 }
  await page.mouse.move(at.x - 4, at.y - 4)
  await page.mouse.move(at.x, at.y)
  return target
}

// Which stages carry the 010 marks, and the engine's detail level, at one instant.
const marks = (page) =>
  page.evaluate(() => {
    const ids = (attr) => [...document.querySelectorAll(`[data-testid="scene-stage"][${attr}]`)].map((el) => el.dataset.festivalId)
    return { boosted: ids('data-boosted'), smooth: ids('data-smooth'), mode: document.querySelector('[data-testid="scene-overlay"]')?.dataset.boostMode ?? null, detail: document.querySelector('[data-testid="scene-canvas"]')?.dataset.sceneDetail ?? null }
  })

async function measure(page, height, { probe = true, hovered = false } = {}) {
  const cdp = await page.context().newCDPSession(page)
  let target = null
  if (hovered) target = await hover(page, height)
  await page.waitForTimeout(SETTLE)
  await cdp.send('Performance.enable')
  const b0 = await readBench(page)
  const marksStart = await marks(page)
  if (probe) await page.evaluate(() => window.__bench.start())
  const pid = browserPid()
  const m0 = await cdpMetrics(cdp)
  const c0 = cpuTicks(pid)
  const w0 = Date.now()
  await page.waitForTimeout(WINDOW)
  const m1 = await cdpMetrics(cdp)
  const c1 = cpuTicks(pid)
  const seconds = (Date.now() - w0) / 1000
  const gaps = probe ? await page.evaluate(() => window.__bench.stop()) : null
  const b1 = await readBench(page)
  const marksEnd = await marks(page)
  const dt = m1.Timestamp - m0.Timestamp
  const all = await stages(page)
  const frames = b1.drawFrames - b0.drawFrames
  return {
    seconds: round(dt, 2),
    stagesInView: all.filter((s) => s.box.y >= 0 && s.box.y + s.box.height <= height).length,
    stagesWithPeopleInView: all.filter((s) => s.box.y >= 0 && s.box.y + s.box.height <= height && s.characters > 0).length,
    frames,
    framesPerSec: round(frames / dt, 1),
    callsPerFrame: frames ? round((b1.draws - b0.draws) / frames, 1) : null,
    mainBusyPct: round((100 * (m1.TaskDuration - m0.TaskDuration)) / dt, 2),
    scriptPct: round((100 * (m1.ScriptDuration - m0.ScriptDuration)) / dt, 2),
    cpu: cpuPct(c0, c1, seconds),
    long: gaps ? gapStats(gaps) : null,
    heapMB: round(m1.JSHeapUsedSize / 1048576, 1),
    contexts: b1.contexts,
    contextsLost: b1.lost,
    marksStart,
    marksEnd,
    hovered: target?.festivalId ?? null,
    hoveredCharacters: target?.characters ?? null,
  }
}

// Real Intel GPU WITHOUT a window (owner rule D75, headed run refused): headless Chromium, ANGLE over EGL.
const EGL_ARGS = ['--ignore-gpu-blocklist', '--enable-gpu', '--use-gl=angle', '--use-angle=gl-egl', '--enable-gpu-rasterization', '--enable-zero-copy']
const start = (gpu) => (gpu === 'egl' ? chromium.launch({ headless: true, args: EGL_ARGS, env: { ...process.env, DISPLAY: '' } }) : launch(gpu))

async function cell(gpu, engine, port, name, opts, measureOpts) {
  const load = loadavg()
  const browser = await start(gpu)
  try {
    const renderer = await rendererString(browser)
    const { page, errors, height } = await open(browser, port, opts)
    const m = await measure(page, height, measureOpts)
    m.overlay = await page.evaluate(() => ({ ...document.querySelector('[data-testid="scene-canvas"]')?.dataset }))
    m.viewport = height
    m.shot = `${OUT}/${gpu}-${engine}-${name.replace(/[^a-z0-9]+/gi, '-')}.png`
    m.storedVersion = await page.evaluate(() => JSON.parse(localStorage.getItem('fft:data') ?? '{}').festivals?.length ?? 'none')
    await page.screenshot({ path: m.shot })
    return { engine, name, renderer, load, ...m, errors }
  } catch (e) {
    return { engine, name, failed: String(e).slice(0, 300), load }
  } finally {
    await browser.close()
  }
}

const line = (r) => (r.failed ? `${r.cellNo} ${r.engine} ${r.name}: FAILED ${r.failed}` : `rep${r.rep ?? '-'} cell${r.cellNo ?? '-'} ${r.engine} ${r.name}: fps=${r.framesPerSec} calls/f=${r.callsPerFrame} main=${r.mainBusyPct}% gpu=${r.cpu.gpu}% rend=${r.cpu.renderer}% p95=${r.long?.p95 ?? '-'} over33=${r.long?.over33 ?? '-'} inView=${r.stagesInView}/${r.stagesWithPeopleInView} hovered=${r.hovered}(${r.hoveredCharacters}) mode=${r.marksEnd.mode} boosted=${r.marksStart.boosted}>${r.marksEnd.boosted} smooth=${r.marksStart.smooth}>${r.marksEnd.smooth} detail=${r.marksEnd.detail} load=${r.load[0]} errors=${r.errors.length}`)

// Research R12 cells: number, engine, device, one festival, pointer on a stage (laptop only).
const CELLS = [
  [1, 'old', 'phone', 'phone', { phone: true }, {}],
  [2, 'new', 'phone', 'phone', { phone: true }, {}],
  [3, 'new', 'laptop', 'laptop away', {}, { hovered: false }],
  [4, 'new', 'laptop', 'laptop hovered', {}, { hovered: true }],
  [5, 'new', 'phone', 'phone one festival', { phone: true, one: true }, {}],
  [6, 'old', 'phone', 'phone one festival', { phone: true, one: true }, {}],
  [7, 'old', 'laptop', 'laptop hovered', {}, { hovered: true }],
]
const results = []
const meta = { started: new Date().toISOString(), mode: args.mode, dpr: DPR, windowMs: WINDOW, settleMs: SETTLE, reps: REPS, cores: cpus().length }
if (args.mode === 'egl') {
  const port = { old: args.old, new: args.new }
  const lock = await acquireLock()
  meta.lockWaitMs = lock.waited
  try {
    for (let rep = 1; rep <= REPS; rep++) {
      // Order swapped on the second repeat, so a drift of the machine does not favour one cell.
      for (const [cellNo, engine, , name, opts, mo] of rep % 2 ? CELLS : [...CELLS].reverse()) {
        const r = { rep, cellNo, ...(await cell('egl', engine, port[engine], name, opts, mo)) }
        results.push(r)
        console.log(line(r))
      }
    }
  } finally {
    await lock.release()
  }
} else {
  // Headless on the phone: idle cases must draw nothing (SC-005 second half). Reduced motion may keep a
  // data-boosted mark but never a data-smooth one.
  for (const [name, opts, mo] of [
    ['no attendees', { phone: true, withPeople: false, pin: true }, { probe: false }],
    ['reduced motion', { phone: true, reducedMotion: 'reduce', pin: true }, { probe: false }],
    ['control: ambient with attendees', { phone: true, pin: true }, { probe: false }],
  ]) {
    const r = await cell('sw', args.engine ?? 'new', args.new, name, opts, mo)
    results.push(r)
    console.log(line(r))
  }
}
meta.finished = new Date().toISOString()
meta.loadAfter = loadavg()
writeFileSync(`${OUT}/${args.mode}.json`, JSON.stringify({ meta, results }, null, 1))
console.log(`wrote ${OUT}/${args.mode}.json`)
