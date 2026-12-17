// Proves two sets of Playwright captures show the same app (020 research R2): files are compared by
// hash first, and only differing ones are decoded, in headless Chromium since Node has no PNG decoder.
//   save <dir>                       copy test-results/screenshots/ into <dir>
//   classify <run1> <run2>           print the baseline manifest (stable / noisy per capture) as JSON
//   check <dir> [--baseline f] [--images d]   compare a fresh capture set with the baseline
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

async function classify(run1, run2) {
  const { shared, onlyFirst, onlySecond } = pairUp(listPngs(run1), listPngs(run2))
  const rows = shared.map((file) => ({ file, project: projectOf(file), sha256: sha256(path.join(run1, file)) }))
  const differing = rows.filter((row) => row.sha256 !== sha256(path.join(run2, row.file)))
  const diffs = await diffPairs(differing.map((row) => [path.join(run1, row.file), path.join(run2, row.file)]))
  const noisy = new Map(differing.map((row, i) => [row.file, diffs[i]]))
  const manifest = rows.map((row) => {
    const diff = noisy.get(row.file)
    if (!diff) return { ...row, class: 'stable', allowance: { pixels: 0, maxDelta: 0 } }
    // A size change is not noise: its whole-image allowance would accept any later change (check fails it anyway).
    return { ...row, class: 'noisy', allowance: { pixels: diff.pixels, maxDelta: diff.maxDelta }, cause: diff.size ? `size differs: ${diff.size}` : '' }
  })
  const resized = manifest.filter((row) => row.cause?.startsWith('size differs'))
  console.log(JSON.stringify(manifest, null, 2))
  for (const file of onlyFirst) console.error(`only in ${run1}: ${file}`)
  for (const file of onlySecond) console.error(`only in ${run2}: ${file}`)
  for (const row of resized) console.error(`${row.cause}: ${row.file}`)
  console.error(`${manifest.length} captures: ${manifest.length - noisy.size} stable, ${noisy.size} noisy, ${onlyFirst.length + onlySecond.length} in one run only, ${resized.length} with a size change`)
  if (onlyFirst.length + onlySecond.length + resized.length > 0) {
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
    const { class: kind, allowance, sha256: expected } = byFile.get(file)
    const row = { file, class: kind, allowance, status: 'identical' }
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
    const over = row.pixels > row.allowance.pixels || row.maxDelta > row.allowance.maxDelta
    row.status = row.size ? 'size differs' : over ? 'over allowance' : 'within allowance'
  })
  const failed = rows.filter((row) => row.status !== 'identical' && row.status !== 'within allowance')
  const differ = rows.filter((row) => row.status !== 'identical')
  const summary = { captures: shared.length, differ: differ.length, failed: failed.length, missing: missing.length, extra: extra.length }
  const line = `${summary.captures} captures, ${summary.differ} differ, ${summary.failed} failed, ${summary.missing} missing, ${summary.extra} extra`
  mkdirSync(path.dirname(REPORT), { recursive: true })
  writeFileSync(`${REPORT}.json`, `${JSON.stringify({ summary, missing, extra, rows: differ }, null, 2)}\n`)
  writeFileSync(`${REPORT}.md`, markdown(line, differ, missing, extra))
  console.log(line)
  if (failed.length + missing.length + extra.length > 0) process.exitCode = 1
}

function markdown(line, differ, missing, extra) {
  const lines = ['# Capture comparison', '', line, '']
  if (differ.length > 0) {
    lines.push('| File | Class | Status | Pixels | Max delta | Allowance | Box |', '|---|---|---|---|---|---|---|')
    for (const row of differ) {
      const { pixels = '', maxDelta = '', allowance } = row
      lines.push(`| ${row.file} | ${row.class} | ${row.status}${row.size ? ` (${row.size})` : ''} | ${pixels} | ${maxDelta} | ${allowance.pixels} / ${allowance.maxDelta} | ${boxText(row.box)} |`)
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
  else if (command === 'classify' && positional.length === 2) await classify(...positional.map((dir) => path.resolve(dir)))
  else if (command === 'check' && positional.length === 1) await check(path.resolve(positional[0]), option(args, '--baseline', BASELINE), option(args, '--images', IMAGES))
  else {
    console.error('usage: compare-captures.mjs save <dir> | classify <run1> <run2> | check <dir> [--baseline <file>] [--images <dir>]')
    process.exitCode = 2
  }
} catch (error) {
  console.error(`compare-captures: ${error.message}`)
  process.exitCode = 2
}
