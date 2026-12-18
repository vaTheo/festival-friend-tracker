// 020 R4: sizes of a build, raw and gzip (zlib default level), as JSON on stdout: every .js and .css file
// of the build, the entry chunk, and the chunks it reaches by static import (names without hash), read
// from the Vite manifest. Run after `npm run build`; optional argument: another build directory.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

const root = path.resolve(import.meta.dirname, '..')
const dist = path.resolve(root, process.argv[2] ?? 'dist')
const manifestPath = path.join(dist, '.vite', 'manifest.json')
if (!existsSync(manifestPath)) {
  console.error(`bundle-sizes: no manifest at ${manifestPath}; run npm run build first`)
  process.exit(1)
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))

function size(file) {
  const bytes = readFileSync(path.join(dist, file))
  return { raw: bytes.length, gzip: gzipSync(bytes).length }
}

function total(extension) {
  const sum = { raw: 0, gzip: 0 }
  for (const file of readdirSync(dist, { recursive: true }).map(String)) {
    if (!file.endsWith(extension) || file.startsWith('.vite')) continue
    const { raw, gzip } = size(file)
    sum.raw += raw
    sum.gzip += gzip
  }
  return sum
}

// `assets/scene-engine-AbC_12.js` → `scene-engine`: the name survives a rebuild, the hash does not.
const unhashed = (file) => path.basename(file).replace(/-[\w-]{8}\.\w+$/, '')

const [entryKey, entry] = Object.entries(manifest).find(([, chunk]) => chunk.isEntry)
const reached = new Set()
const queue = [...(entry.imports ?? [])]
while (queue.length > 0) {
  const key = queue.shift()
  if (reached.has(key)) continue
  reached.add(key)
  queue.push(...(manifest[key].imports ?? []))
}

const sizes = {
  css: total('.css'),
  entry: { file: unhashed(manifest[entryKey].file), ...size(entry.file) },
  entryStaticChunks: [...reached].map((key) => unhashed(manifest[key].file)).sort(),
  js: total('.js'),
}
console.log(JSON.stringify(sizes, null, 2))
