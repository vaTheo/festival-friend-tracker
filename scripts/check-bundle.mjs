// Bundle checks. Secret scan (004 FR-028, SC-010): no file of the build may carry a Supabase secret
// key (`sb_secret_…`, or a legacy `service_role` key, plain or as a JWT). Split check (003 R17): three
// must stay out of the entry's static graph and the scene engine must be reached only through a dynamic
// import. Gate split (005): the calendar screen is a dynamic import too, so a visitor without the group
// code downloads none of it. Reads the Vite manifest, not minified text.
// Fails on: a secret key, missing manifest, three (src or __THREE__/REVISION marker) in the static graph,
// engine or calendar screen not lazy.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
// Optional argument: another build directory, so the check can run without touching the shared dist/.
const dist = path.resolve(root, process.argv[2] ?? 'dist')
const manifestPath = path.join(dist, '.vite', 'manifest.json')
const ENGINE = 'src/features/scenes/engine/scene-engine.ts'
const CALENDAR = 'src/features/shell/CalendarApp.tsx'

function fail(message) {
  console.error(`check-bundle: FAIL - ${message}`)
  process.exit(1)
}

const JWT = /eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g

/** Why `text` holds a secret key, or null. Legacy keys are JWTs: their role is in the base64 payload. */
function secretIn(text) {
  if (text.includes('sb_secret_')) return 'a Supabase secret key (sb_secret_)'
  if (text.includes('service_role')) return 'the text service_role'
  for (const [, payload] of text.matchAll(JWT)) {
    try {
      if (JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role === 'service_role') return 'a service_role JWT'
    } catch {
      // Not a JWT after all.
    }
  }
  return null
}

function scanSecrets() {
  for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const file = path.join(entry.parentPath, entry.name)
    const found = secretIn(readFileSync(file, 'latin1'))
    if (found) {
      fail(`${path.relative(root, file)} contains ${found}: only the publishable key (sb_publishable_…) may be built in; set VITE_SUPABASE_KEY to it`)
    }
  }
}

function threeRevision() {
  const pkg = JSON.parse(readFileSync(path.join(root, 'node_modules/three/package.json'), 'utf8'))
  return pkg.version.split('.')[1]
}

// Collects the entry chunk and everything it imports statically, recursively.
function staticClosure(manifest, key, seen = new Set()) {
  if (seen.has(key)) return seen
  seen.add(key)
  for (const dep of manifest[key]?.imports ?? []) staticClosure(manifest, dep, seen)
  return seen
}

// Minifiers rename the REVISION binding, so also look for the `__THREE__` global three sets with it.
function containsThree(code, revision) {
  return code.includes('__THREE__') || new RegExp(`REVISION\\W{0,4}["']${revision}["']`).test(code)
}

if (!existsSync(dist)) fail(`${path.relative(root, dist)} missing: build first`)
scanSecrets()
if (!existsSync(manifestPath)) fail(`${path.relative(root, manifestPath)} missing: run vite build with build.manifest: true`)
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const entries = Object.keys(manifest).filter((key) => manifest[key].isEntry)
if (entries.length === 0) fail('no isEntry chunk in the manifest')

const revision = threeRevision()
const closure = new Set()
for (const entry of entries) staticClosure(manifest, entry, closure)

for (const key of closure) {
  const chunk = manifest[key]
  if ((chunk.src ?? key).includes('node_modules/three/')) {
    fail(`three is in the entry's static graph via ${key} (${chunk.file}); import it only through a dynamic import()`)
  }
  if (chunk.file.endsWith('.js') && containsThree(readFileSync(path.join(dist, chunk.file), 'utf8'), revision)) {
    fail(`${chunk.file} (static import of the entry) contains three (REVISION ${revision}); import it only through a dynamic import()`)
  }
}

/**
 * `key` has a chunk of its own, reached only through import(), never from the entry's static graph.
 * `noStaticImporter`: no chunk may import it statically (the calendar chunk may: Rollup hoists code it
 * shares with the engine into it, and the engine itself only loads after the calendar).
 */
function assertLazy(key, noStaticImporter) {
  if (!manifest[key]) fail(`${key} has no chunk of its own: it is bundled statically, load it with import()`)
  if (closure.has(key)) fail(`${key} is in the entry's static graph`)
  const staticImporters = Object.keys(manifest).filter((other) => manifest[other].imports?.includes(key))
  if (noStaticImporter && staticImporters.length > 0) fail(`${key} is imported statically by ${staticImporters.join(', ')}`)
  if (!Object.values(manifest).some((chunk) => chunk.dynamicImports?.includes(key))) fail(`${key} is never listed under dynamicImports`)
}

assertLazy(CALENDAR, false)
assertLazy(ENGINE, true)

// Offline worker (016 R2-R4): precaches only the app's own files, all of them, and never forces an update.
function checkWorker() {
  const swPath = path.join(dist, 'sw.js')
  if (!existsSync(swPath)) fail('sw.js missing: the build has no offline worker (vite-plugin-pwa, 016)')
  const sw = readFileSync(swPath, 'utf8')
  const urls = [...sw.matchAll(/url:\s*"([^"]+)"/g)].map((match) => match[1])
  if (urls.length === 0) fail('sw.js holds no precache list')
  const foreign = urls.filter((url) => url.includes('://') || url.startsWith('//'))
  if (foreign.length > 0) fail(`sw.js precaches another site: ${foreign.join(', ')} (constitution I)`)
  const needed = ['index.html', manifest['index.html']?.file, manifest[CALENDAR].file, manifest[ENGINE].file]
  for (const file of needed) {
    if (!file || !urls.includes(file)) fail(`sw.js does not precache ${file}: the app would not open offline (016 FR-003)`)
  }
  // A page-requested SKIP_WAITING listener is allowed (nothing sends it); an unconditional skip or claim is not.
  const unconditional = sw.replace(/self\.addEventListener\("message",[^}]*SKIP_WAITING[^}]*\}\)/, '')
  if (/skipWaiting\(\)|clientsClaim\(\)/.test(unconditional)) fail('sw.js activates a new version before the page asks (016 FR-009: only once the page is idle)')
  if (/registerRoute\((?!new \w+\.NavigationRoute)/.test(sw)) fail('sw.js has a runtime route: only precache and navigation are allowed (016 R2)')

  const webManifestPath = path.join(dist, 'manifest.webmanifest')
  if (!existsSync(webManifestPath)) fail('manifest.webmanifest missing: the app cannot be installed (016 FR-006)')
  const web = JSON.parse(readFileSync(webManifestPath, 'utf8'))
  if (web.start_url !== './' || web.scope !== './') fail('manifest.webmanifest start_url/scope must be ./ so the app follows the base (016 FR-007)')
}

checkWorker()
console.log('check-bundle: OK - no secret key; three, the scene engine and the calendar screen are reached only through dynamic imports; the offline worker keeps only the app\'s own files and never forces an update')
