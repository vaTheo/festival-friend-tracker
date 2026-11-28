// Bundle split check (003 R17): three must stay out of the entry's static graph and the scene
// engine must be reached only through a dynamic import. Reads the Vite manifest, not minified text.
// Fails on: missing manifest, three (src or __THREE__/REVISION marker) in the static graph, engine not lazy.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
// Optional argument: another build directory, so the check can run without touching the shared dist/.
const dist = path.resolve(root, process.argv[2] ?? 'dist')
const manifestPath = path.join(dist, '.vite', 'manifest.json')
const ENGINE = 'src/features/scenes/engine/scene-engine.ts'

function fail(message) {
  console.error(`check-bundle: FAIL - ${message}`)
  process.exit(1)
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

if (!existsSync(path.join(root, ENGINE))) {
  console.log('check-bundle: engine not built yet; three is out of the entry chunk')
  process.exit(0)
}

if (!manifest[ENGINE]) fail(`${ENGINE} has no chunk of its own: it is bundled statically, load it with import()`)
if (closure.has(ENGINE)) fail(`${ENGINE} is in the entry's static graph`)
const staticImporters = Object.keys(manifest).filter((key) => manifest[key].imports?.includes(ENGINE))
if (staticImporters.length > 0) fail(`${ENGINE} is imported statically by ${staticImporters.join(', ')}`)
if (!Object.values(manifest).some((chunk) => chunk.dynamicImports?.includes(ENGINE))) {
  fail(`${ENGINE} is never listed under dynamicImports`)
}
console.log('check-bundle: OK - three and the scene engine are reached only through dynamic imports')
