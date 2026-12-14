// Copy of the opt-combined bench helpers (PNG tools dropped), so the script runs from this repo.
// Shared helpers of the bench tools: the shared lock, browser launch (real GPU or SwiftShader), per
// process CPU from /proc, CDP metrics, the page probe (WebGL contexts, rAF gaps, long animation
// frames), PNG read / write, small statistics. No dependency beyond the repo's Playwright.
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'


const require = createRequire(new URL('../../../package.json', import.meta.url))
export const { chromium } = require('@playwright/test')

export const LOCK = '/tmp/ratatouille/bootstrap-fft-t/opt/bench.lock'
/** Longest time one run keeps the shared lock before letting others in (ms). */
export const LOCK_BUDGET_MS = 5 * 60 * 1000

/** argv "--name value" pairs (and bare "--flag") into an object. */
export function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) continue
    const next = argv[i + 1]
    if (next === undefined || next.startsWith('--')) out[a.slice(2)] = true
    else {
      out[a.slice(2)] = next
      i++
    }
  }
  return out
}

/**
 * Takes the shared bench lock (flock on LOCK) and keeps it until release(): a `flock` child holds it
 * while its stdin stays open, so the lock also goes if this process dies.
 */
export function acquireLock() {
  mkdirSync(LOCK.slice(0, LOCK.lastIndexOf('/')), { recursive: true })
  const asked = Date.now()
  return new Promise((resolve, reject) => {
    const child = spawn('flock', [LOCK, 'sh', '-c', 'echo locked; cat > /dev/null'], { stdio: ['pipe', 'pipe', 'inherit'] })
    child.on('error', reject)
    child.stdout.once('data', () => {
      const waited = Date.now() - asked
      const since = Date.now()
      resolve({
        waited,
        heldMs: () => Date.now() - since,
        release: () =>
          new Promise((done) => {
            child.once('exit', done)
            child.stdin.end()
          }),
      })
    })
  })
}

export const loadavg = () => readFileSync('/proc/loadavg', 'utf8').split(' ').slice(0, 3).map(Number)

/** Real GPU: headed Chromium on DISPLAY=:0, ANGLE over GL, background throttling off (wf1 report). */
export const HW_ARGS = [
  '--ignore-gpu-blocklist',
  '--use-gl=angle',
  '--use-angle=gl',
  '--enable-gpu-rasterization',
  '--enable-zero-copy',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
  '--disable-background-timer-throttling',
  // Without it the headed window on this laptop runs rAF at ~1-30 Hz (throttled); with it, 60 Hz.
  '--disable-frame-rate-limit',
]
export const SW_ARGS = ['--enable-unsafe-swiftshader']

export function launch(gpu) {
  if (gpu === 'hw') return chromium.launch({ headless: false, args: HW_ARGS, env: { ...process.env, DISPLAY: process.env.DISPLAY || ':0' } })
  return chromium.launch({ args: SW_ARGS })
}

// --- /proc CPU per Chromium process type -------------------------------------------------------
const HZ = 100
function readProcs() {
  const procs = {}
  for (const d of readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue
    try {
      const stat = readFileSync(`/proc/${d}/stat`, 'utf8')
      const rest = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
      procs[d] = { ppid: Number(rest[1]), ticks: Number(rest[11]) + Number(rest[12]), cmd: readFileSync(`/proc/${d}/cmdline`, 'utf8') }
    } catch {
      // the process ended meanwhile
    }
  }
  return procs
}

/** pid of the browser process this node process launched (newest Chromium child without --type). */
export function browserPid() {
  const procs = readProcs()
  const mine = Object.entries(procs).filter(([, p]) => p.ppid === process.pid && !/--type=/.test(p.cmd) && /chrom|headless/i.test(p.cmd))
  return mine.length ? mine.map(([pid]) => Number(pid)).sort((a, b) => b - a)[0] : null
}

/** CPU ticks of the browser's process tree by type: renderer, gpu, browser, other. */
export function cpuTicks(root) {
  const procs = readProcs()
  const tree = new Set([String(root)])
  for (let grew = true; grew; ) {
    grew = false
    for (const [pid, p] of Object.entries(procs)) if (!tree.has(pid) && tree.has(String(p.ppid))) (tree.add(pid), (grew = true))
  }
  const out = { renderer: 0, gpu: 0, browser: 0, other: 0 }
  for (const pid of tree) {
    const p = procs[pid]
    if (!p) continue
    const type = /--type=([a-z-]+)/.exec(p.cmd)?.[1]
    out[type === 'renderer' ? 'renderer' : type === 'gpu-process' ? 'gpu' : type ? 'other' : 'browser'] += p.ticks
  }
  return out
}

export const cpuPct = (t0, t1, seconds) => Object.fromEntries(Object.keys(t0).map((k) => [k, round((100 * (t1[k] - t0[k])) / HZ / seconds, 1)]))

// --- page probe ----------------------------------------------------------------------------------
/**
 * Init script: counts WebGL contexts (one per canvas that got one) and their losses, records long
 * animation frames (passive), and offers a rAF gap probe that runs only between start and stop.
 */
export function pageProbe(options) {
  const w = window
  const bench = (w.__bench = { contexts: 0, lost: [], restored: 0, loaf: [], gaps: [], on: false, draws: 0, triangles: 0, drawFrames: 0 })
  // Optional (pages without the harness counters, e.g. the app): every WebGL draw counted, and the
  // animation frames that drew (draws sharing one document.timeline time are one frame).
  if (options && options.countDraws) {
    let lastFrame = null
    const count = (mode, n, instances) => {
      bench.draws++
      if (mode === 4) bench.triangles += Math.floor(n / 3) * instances
      const t = document.timeline.currentTime
      if (t !== lastFrame) {
        lastFrame = t
        bench.drawFrames++
      }
    }
    for (const C of [w.WebGL2RenderingContext, w.WebGLRenderingContext]) {
      if (!C) continue
      const p = C.prototype
      const de = p.drawElements
      const da = p.drawArrays
      p.drawElements = function (mode, n, ...rest) {
        count(mode, n, 1)
        return de.call(this, mode, n, ...rest)
      }
      p.drawArrays = function (mode, first, n) {
        count(mode, n, 1)
        return da.call(this, mode, first, n)
      }
      if (p.drawElementsInstanced) {
        const dei = p.drawElementsInstanced
        p.drawElementsInstanced = function (mode, n, type, offset, instances) {
          count(mode, n, instances)
          return dei.call(this, mode, n, type, offset, instances)
        }
        const dai = p.drawArraysInstanced
        p.drawArraysInstanced = function (mode, first, n, instances) {
          count(mode, n, instances)
          return dai.call(this, mode, first, n, instances)
        }
      }
    }
  }
  const original = HTMLCanvasElement.prototype.getContext
  const seen = new WeakSet()
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = original.call(this, type, ...rest)
    if (ctx && /webgl/.test(String(type)) && !seen.has(this)) {
      seen.add(this)
      bench.contexts++
      this.addEventListener('webglcontextlost', () => bench.lost.push(this.dataset.index ?? this.dataset.key ?? '?'))
      this.addEventListener('webglcontextrestored', () => bench.restored++)
    }
    return ctx
  }
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) bench.loaf.push([e.startTime, e.duration])
    }).observe({ type: 'long-animation-frame', buffered: true })
  } catch {
    bench.loaf = null
  }
  bench.start = () => {
    bench.gaps = []
    bench.on = true
    let last = -1
    const tick = (t) => {
      if (!bench.on) return
      if (last >= 0) bench.gaps.push(t - last)
      last = t
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  bench.stop = () => {
    bench.on = false
    return bench.gaps
  }
}

/** Renderer string of a throwaway page (closed before measuring: it would be one more context). */
export async function rendererString(browser) {
  const page = await browser.newPage()
  try {
    return await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'no WEBGL_debug_renderer_info'
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
      return name
    })
  } finally {
    await page.close()
  }
}

export async function cdpMetrics(cdp) {
  return Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
}

// --- statistics ------------------------------------------------------------------------------
export const round = (n, d = 2) => (Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : null)
export function quantile(sorted, q) {
  if (!sorted.length) return null
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}
export function gapStats(gaps) {
  const s = [...gaps].sort((a, b) => a - b)
  return {
    rafFrames: gaps.length,
    over33: gaps.filter((g) => g > 33.4).length,
    over50: gaps.filter((g) => g > 50).length,
    p50: round(quantile(s, 0.5), 1),
    p95: round(quantile(s, 0.95), 1),
    max: round(s.at(-1) ?? NaN, 1),
  }
}

