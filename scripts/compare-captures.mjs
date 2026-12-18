// Proves two sets of Playwright captures show the same app (020 research R2): files are compared by
// hash first, and only differing ones are decoded, in headless Chromium since Node has no PNG decoder.
//   save <dir>                       copy test-results/screenshots/ into <dir>
//   classify <run1> <run2> [run3…]   print the baseline manifest (stable / noisy per capture) as JSON
//   check <dir> [--baseline f] [--images d]   compare a fresh capture set with the baseline
// A noisy capture's `cause` decides how check treats it: `scene-time` passes while the diff stays inside
// `allowance.box`, whatever its size (poses prove the scenes); `layout-race`, `scroll` and `new-id` likewise; `corner` and `antialias` pass while the diff stays inside `allowance.box` and under `allowance.pixels`.
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

const root = path.resolve(import.meta.dirname, '..')
const CAPTURES = path.join(root, 'test-results/screenshots')
const BASELINE = path.join(root, 'specs/020-codebase-tidy-up/baseline/captures.json')
const IMAGES = path.join(root, '.tidy-baseline/run-1')
const REPORT = path.join(root, 'test-results/compare-report')
const PROJECT = /-(desktop-1920|desktop|phone)\.png$/

/** Relative paths (forward slashes) of every PNG under `dir`, sorted. */
function listPngs(dir) {
  if (!existsSync(dir)) throw new Error(`no such folder: ${dir}`)
  return readdirSync(dir, { recursive: true })
    .map((file) => String(file).split(path.sep).join('/'))
    .filter((file) => file.endsWith('.png'))
    .sort()
}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

/**
 * Decodes each `[a, b]` pair of PNG paths in one browser and returns, per pair: pixels where any channel
 * (alpha included) differs by more than 1, the largest channel difference, and the box of those pixels.
 */
async function diffPairs(pairs) {
  if (pairs.length === 0) return []
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const results = []
    for (const [a, b] of pairs) {
      results.push(await page.evaluate(diffInPage, { one: readFileSync(a).toString('base64'), other: readFileSync(b).toString('base64') }))
    }
    return results
  } finally {
    await browser.close()
  }
}

// Runs in the page: same decode as tests/support/pixels.ts, without colour conversion so values are the file's.
async function diffInPage({ one, other }) {
  const read = async (b64) => {
    const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' })
    const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
    ctx.drawImage(bitmap, 0, 0)
    return { width: bitmap.width, height: bitmap.height, data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data }
  }
  const [a, b] = [await read(one), await read(other)]
  if (a.width !== b.width || a.height !== b.height) {
    const width = Math.max(a.width, b.width)
    const height = Math.max(a.height, b.height)
    return { pixels: width * height, maxDelta: 255, box: { x: 0, y: 0, width, height }, size: `${a.width}x${a.height} vs ${b.width}x${b.height}` }
  }
  let pixels = 0
  let maxDelta = 0
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1]
  for (let i = 0; i < a.data.length; i += 4) {
    let delta = 0
    for (let k = 0; k < 4; k++) delta = Math.max(delta, Math.abs(a.data[i + k] - b.data[i + k]))
    if (delta > maxDelta) maxDelta = delta
    if (delta <= 1) continue
    pixels++
    const x = (i / 4) % a.width
    const y = Math.floor(i / 4 / a.width)
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  return { pixels, maxDelta, box: pixels ? { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 } : null }
}

const projectOf = (file) => file.match(PROJECT)?.[1] ?? ''
const boxText = (box) => (box ? `${box.width}×${box.height} at (${box.x}, ${box.y})` : '')

/** Splits two file lists into the shared files and those present in only one. */
function pairUp(first, second) {
  const inSecond = new Set(second)
  const inFirst = new Set(first)
  return {
    shared: first.filter((file) => inSecond.has(file)),
    onlyFirst: first.filter((file) => !inSecond.has(file)),
    onlySecond: second.filter((file) => !inFirst.has(file)),
  }
}

function save(dir) {
  const target = path.resolve(dir)
  if (existsSync(target) && readdirSync(target).length > 0) throw new Error(`${dir} is not empty: remove it first`)
  const count = listPngs(CAPTURES).length
  mkdirSync(target, { recursive: true })
  cpSync(CAPTURES, target, { recursive: true })
  console.log(`saved ${count} captures to ${dir}`)
}

/** Smallest box holding both boxes (either may be null). */
function union(a, b) {
  if (!a || !b) return a ?? b
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y }
}

const PAD = 2
const pad = (box) => box && { x: Math.max(0, box.x - PAD), y: Math.max(0, box.y - PAD), width: box.width + 2 * PAD, height: box.height + 2 * PAD }
const inside = (box, outer) =>
  !box || (!!outer && box.x >= outer.x && box.y >= outer.y && box.x + box.width <= outer.x + outer.width && box.y + box.height <= outer.y + outer.height)

/** The first run is the reference (its hashes and images); each later run is diffed against it. */
async function classify(runs) {
  const [reference, ...others] = runs
  const lists = runs.map(listPngs)
  const everywhere = lists.reduce((kept, list) => pairUp(kept, list).shared)
  const partial = [...new Set(lists.flat())].filter((file) => !everywhere.includes(file)).sort()
  const rows = everywhere.map((file) => ({ file, project: projectOf(file), sha256: sha256(path.join(reference, file)) }))
  const pairs = []
  for (const row of rows) {
    for (const run of others) if (sha256(path.join(run, row.file)) !== row.sha256) pairs.push([row, run])
  }
  const diffs = await diffPairs(pairs.map(([row, run]) => [path.join(reference, row.file), path.join(run, row.file)]))
  const noisy = new Map()
  pairs.forEach(([row], i) => {
    const seen = noisy.get(row.file) ?? { pixels: 0, maxDelta: 0, box: null }
    const diff = diffs[i]
    noisy.set(row.file, { pixels: Math.max(seen.pixels, diff.pixels), maxDelta: Math.max(seen.maxDelta, diff.maxDelta), box: union(seen.box, diff.box), size: seen.size ?? diff.size })
  })
  const manifest = rows.map((row) => {
    const diff = noisy.get(row.file)
    if (!diff) return { ...row, class: 'stable', allowance: { pixels: 0, maxDelta: 0 } }
    // A size change is not noise: its whole-image allowance would accept any later change (check fails it anyway).
    const allowance = { pixels: diff.pixels, maxDelta: diff.maxDelta, box: pad(diff.box) }
    return { ...row, class: 'noisy', allowance, cause: diff.size ? `size differs: ${diff.size}` : '' }
  })
  const resized = manifest.filter((row) => row.cause?.startsWith('size differs'))
  console.log(JSON.stringify(manifest, null, 2))
  for (const file of partial) console.error(`not in every run: ${file}`)
  for (const row of resized) console.error(`${row.cause}: ${row.file}`)
  console.error(`${manifest.length} captures over ${runs.length} runs: ${manifest.length - noisy.size} stable, ${noisy.size} noisy, ${partial.length} not in every run, ${resized.length} with a size change`)
  if (partial.length + resized.length > 0) {
    console.error('manifest incomplete: do not commit it; fix the runs and classify again')
    process.exitCode = 1
  }
}

async function check(dir, baselinePath, imagesDir) {
  const manifest = JSON.parse(readFileSync(baselinePath, 'utf8'))
  const byFile = new Map(manifest.map((row) => [row.file, row]))
  const { shared, onlyFirst: missing, onlySecond: extra } = pairUp(manifest.map((row) => row.file), listPngs(dir))
  const rows = []
  const toDecode = []
  for (const file of shared) {
    const { class: kind, allowance, cause, sha256: expected } = byFile.get(file)
    const row = { file, class: kind, cause, allowance, status: 'identical' }
    rows.push(row)
    if (sha256(path.join(dir, file)) === expected) continue
    const reference = path.join(imagesDir, file)
    // The decoded reference must be the very image the manifest hashed, or the comparison proves nothing.
    if (!existsSync(reference) || sha256(reference) !== expected) row.status = 'no reference image'
    else toDecode.push(row)
  }
  const diffs = await diffPairs(toDecode.map((row) => [path.join(imagesDir, row.file), path.join(dir, row.file)]))
  toDecode.forEach((row, i) => {
    Object.assign(row, diffs[i])
    row.status = verdict(row)
  })
  const changed = rows.filter((row) => row.status !== 'identical')
  const failed = changed.filter((row) => !ACCEPTED.has(row.status))
  const count = (status) => changed.filter((row) => row.status === status).length
  const summary = {
    captures: shared.length,
    differ: failed.length,
    withinAllowance: count('within allowance'),
    sceneTime: count('scene-time'),
    missing: missing.length,
    extra: extra.length,
  }
  const line = `${summary.captures} captures, ${summary.differ} differ, ${summary.withinAllowance} within allowance, ${summary.sceneTime} scene-time to look at side by side, ${summary.missing} missing, ${summary.extra} extra`
  mkdirSync(path.dirname(REPORT), { recursive: true })
  writeFileSync(`${REPORT}.json`, `${JSON.stringify({ summary, missing, extra, rows: changed }, null, 2)}\n`)
  writeFileSync(`${REPORT}.md`, markdown(line, changed, missing, extra))
  console.log(line)
  if (failed.length + missing.length + extra.length > 0) process.exitCode = 1
}

const ACCEPTED = new Set(['within allowance', 'scene-time'])

/** How check treats a decoded capture that is not byte-identical to its reference. */
function verdict(row) {
  if (row.size) return 'size differs'
  if (row.class === 'stable') return 'over allowance'
  // Page time from driveUntil moves the cast: any count inside the box where the cast moved (the pose record
  // proves the scene, the images are looked at); a change elsewhere on the page is a real difference.
  if (row.cause === 'scene-time') return inside(row.box, row.allowance.box) ? 'scene-time' : 'over allowance'
  // Still stages framed another way under load (24, 25, 26; cause not found), or a phone page restored at another
  // scroll position after a sheet closes: any count inside the box.
  // A random festival id (28) recolours its bar and reseeds its stage: any count inside the box.
  if (row.cause === 'layout-race' || row.cause === 'scroll' || row.cause === 'new-id') return inside(row.box, row.allowance.box) ? 'within allowance' : 'over allowance'
  if (row.cause === 'corner' || row.cause === 'antialias') {
    return row.pixels <= row.allowance.pixels && inside(row.box, row.allowance.box) ? 'within allowance' : 'over allowance'
  }
  return row.pixels > row.allowance.pixels || row.maxDelta > row.allowance.maxDelta ? 'over allowance' : 'within allowance'
}

function markdown(line, differ, missing, extra) {
  const lines = ['# Capture comparison', '', line, '']
  if (differ.length > 0) {
    lines.push('| File | Class | Cause | Status | Pixels | Max delta | Allowance | Box |', '|---|---|---|---|---|---|---|---|')
    for (const row of differ) {
      const { pixels = '', maxDelta = '', allowance } = row
      lines.push(`| ${row.file} | ${row.class} | ${row.cause ?? ''} | ${row.status}${row.size ? ` (${row.size})` : ''} | ${pixels} | ${maxDelta} | ${allowance.pixels} / ${allowance.maxDelta}${allowance.box ? ` in ${boxText(allowance.box)}` : ''} | ${boxText(row.box)} |`)
    }
    lines.push('')
  }
  for (const file of missing) lines.push(`- missing: ${file}`)
  for (const file of extra) lines.push(`- extra: ${file}`)
  return `${lines.join('\n')}\n`
}

/** Value of `--name <value>` in `args`, or `fallback`. */
function option(args, name, fallback) {
  const at = args.indexOf(name)
  if (at === -1) return fallback
  const value = args[at + 1]
  if (value === undefined || value.startsWith('--')) throw new Error(`${name} needs a value (usage: check <dir> [--baseline <file>] [--images <dir>])`)
  return path.resolve(value)
}

const [command, ...args] = process.argv.slice(2)
const positional = args.filter((arg, i) => !arg.startsWith('--') && !args[i - 1]?.startsWith('--'))
try {
  if (command === 'save' && positional.length === 1) save(positional[0])
  else if (command === 'classify' && positional.length >= 2) await classify(positional.map((dir) => path.resolve(dir)))
  else if (command === 'check' && positional.length === 1) await check(path.resolve(positional[0]), option(args, '--baseline', BASELINE), option(args, '--images', IMAGES))
  else {
    console.error('usage: compare-captures.mjs save <dir> | classify <run1> <run2> [<run3>…] | check <dir> [--baseline <file>] [--images <dir>]')
    process.exitCode = 2
  }
} catch (error) {
  console.error(`compare-captures: ${error.message}`)
  process.exitCode = 2
}
