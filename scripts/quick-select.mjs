// 018: maps changed files to the e2e specs `npm run quick` runs (specs/018-quick-tests/design.md, rules 1 to 6).
// Pure: the file system comes in through `readFile` / `listSrc`, so Vitest drives it on an in-memory tree.
import path from 'node:path'

// Rule 2: a change here can break any screen.
const FULL_RUN = [
  /^src\/storage\//,
  /^src\/(App\.tsx|main\.tsx|index\.css)$/,
  /^src\/features\/shell\//,
  /^src\/components\//,
  /^src\/lib\//,
  /^tests\/e2e\/(fixtures|helpers|supabase-mock)\.ts$/,
  /^tests\/support\//,
  /^(playwright|vite|pwa)\.config\.ts$/,
  /^index\.html$/,
  /^package(-lock)?\.json$/,
  /^tsconfig[^/]*\.json$/,
]

// Rule 6, plus the files no e2e spec runs (unit and SQL tests, scripts, backend migrations).
const NO_E2E = [
  /^book\//,
  /^specs\//,
  /\.md$/,
  /^\.agents\//,
  /^\.github\//,
  /^\.claude\//,
  /^\.specify\//,
  /^tests\/unit\//,
  /^tests\/sql\//,
  /^supabase\//,
  /^scripts\//,
  /^vitest\.sql\.config\.ts$/,
  /^(\.env\.example|\.gitignore|components\.json)$/,
]

const SPEC = /^tests\/e2e\/.*\.spec\.ts$/
const CODE = /\.(ts|tsx|mts|mjs|js)$/
const EXTENSIONS = ['', '.ts', '.tsx', '.mts', '.mjs', '.js', '/index.ts', '/index.tsx']
// Test ids written in src: `data-testid="…"`, `data-testid={'…'}`, a template's static prefix, or a `…TestId="…"` prop.
// A `[data-testid="…"]` selector reads another feature's element: not a definition.
const SRC_TEST_ID = /(?<!\[)(?:data-testid|\w+TestId)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*(?:'([^']*)'|"([^"]*)"|`([^`$]*)(\$\{)?[^`]*`)\s*\})/g
const SPEC_TEST_ID = /getByTestId\(\s*(?:'([^']*)'|"([^"]*)"|`([^`$]*)(\$\{)?[^`]*`)|\[data-testid\^?=\s*["']([^"']*)["']\]/g
// Marker attributes the specs and helpers select on like a test id (`[data-calendar-scroller]`).
const MARKERS = ['data-calendar-scroller']
const IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g
const NAMED_IMPORT = /import\s+(?:type\s+)?(?:\{([^}]*)\}|\*\s+as\s+\w+)\s+from\s+['"](\.[^'"]+)['"]/g
const TOP_LEVEL = /^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let)\s+(\w+)/gm

const matches = (file, patterns) => patterns.some((pattern) => pattern.test(file))
const isDomain = (file) => /^src\/(domain|sync)\//.test(file)
const full = (fullReason) => ({ mode: 'full', specs: [], reasons: {}, fullReason })

/** Test ids as `{ id, prefix }`: a prefix (template literal) matches any id that starts with it. */
function srcTestIds(text) {
  const ids = []
  for (const m of text.matchAll(SRC_TEST_ID)) {
    if (m[5] !== undefined) {
      if (m[5]) ids.push({ id: m[5], prefix: m[6] !== undefined })
    } else ids.push({ id: m[1] ?? m[2] ?? m[3] ?? m[4], prefix: false })
  }
  for (const marker of MARKERS) {
    if (new RegExp(`(?<!\\[)\\b${marker}\\b(?!\\])`).test(text)) ids.push({ id: marker, prefix: false })
  }
  return ids.filter(({ id }) => id)
}

function specTestIds(text) {
  const ids = []
  for (const m of text.matchAll(SPEC_TEST_ID)) {
    if (m[3] !== undefined) {
      if (m[3]) ids.push({ id: m[3], prefix: m[4] !== undefined })
    } else ids.push({ id: m[1] ?? m[2] ?? m[5], prefix: false })
  }
  for (const marker of MARKERS) if (text.includes(marker)) ids.push({ id: marker, prefix: false })
  return ids.filter(({ id }) => id)
}

function sameTestId(a, b) {
  if (a.id === b.id) return true
  return (a.prefix && b.id.startsWith(a.id)) || (b.prefix && a.id.startsWith(b.id))
}

/**
 * Test ids per top-level declaration of a test module, closed over the calls between them
 * (`onBar` calls `bars`), so a spec gets only the ids of the helpers it imports.
 */
function declarationIds(text) {
  const starts = [...text.matchAll(TOP_LEVEL)].map((m) => ({ name: m[1], at: m.index }))
  const bodies = new Map(starts.map((d, i) => [d.name, text.slice(d.at, starts[i + 1]?.at ?? text.length)]))
  const names = [...bodies.keys()]
  const ids = new Map()
  for (const name of names) {
    const seen = new Set([name])
    const queue = [name]
    const found = []
    while (queue.length > 0) {
      const body = bodies.get(queue.pop())
      found.push(...specTestIds(body))
      for (const other of names) {
        if (!seen.has(other) && new RegExp(`\\b${other}\\b`).test(body)) {
          seen.add(other)
          queue.push(other)
        }
      }
    }
    ids.set(name, found)
  }
  return ids
}

/** Rule 3: the folder whose test ids link a feature file to specs (`scenes` as a whole). */
function featureFolder(file) {
  const m = /^src\/features\/([^/]+)\/./.exec(file)
  return m ? `src/features/${m[1]}/` : null
}

export function selectE2e({ changed, specFiles, readFile, listSrc }) {
  const srcFiles = listSrc()
  const known = new Set([...srcFiles, ...specFiles])
  const changedSet = new Set(changed)
  const texts = new Map()

  function read(file) {
    if (!texts.has(file)) {
      try {
        texts.set(file, readFile(file))
      } catch {
        texts.set(file, null)
      }
    }
    return texts.get(file)
  }

  // A changed path that no longer exists (deleted, renamed away) still resolves, so its importers are found.
  function resolve(from, specifier) {
    let base
    if (specifier.startsWith('@/')) base = `src/${specifier.slice(2)}`
    else if (specifier.startsWith('.')) base = path.posix.join(path.posix.dirname(from), specifier)
    else return null
    const candidates = EXTENSIONS.map((ext) => base + ext)
    return (
      candidates.find((c) => known.has(c)) ??
      candidates.find((c) => changedSet.has(c)) ??
      candidates.find((c) => c.startsWith('tests/') && read(c) !== null) ??
      null
    )
  }

  // Import graph over src code, the specs and the test modules they reach.
  const importers = new Map()
  const visited = new Set()
  const queue = [...srcFiles.filter((f) => CODE.test(f)), ...specFiles]
  while (queue.length > 0) {
    const file = queue.pop()
    if (visited.has(file)) continue
    visited.add(file)
    const text = read(file)
    if (text === null) continue
    for (const m of text.matchAll(IMPORT)) {
      const target = resolve(file, m[1])
      if (!target) continue
      if (!importers.has(target)) importers.set(target, new Set())
      importers.get(target).add(file)
      if (target.startsWith('tests/') && !visited.has(target)) queue.push(target)
    }
  }

  /** Breadth-first over the importers of `file`; `visit` returns true to keep walking past an importer. */
  function walkImporters(file, visit) {
    const seen = new Set()
    const queue = [file]
    while (queue.length > 0) {
      for (const importer of importers.get(queue.pop()) ?? []) {
        if (seen.has(importer)) continue
        seen.add(importer)
        if (visit(importer)) queue.push(importer)
      }
    }
  }

  // A spec's ids: its own, plus those of the helpers it imports by name from a test module.
  const moduleIds = new Map()
  function specIdsOf(spec) {
    const text = read(spec) ?? ''
    const ids = specTestIds(text)
    for (const m of text.matchAll(NAMED_IMPORT)) {
      const module = resolve(spec, m[2])
      if (!module?.startsWith('tests/') || SPEC.test(module)) continue
      if (!moduleIds.has(module)) moduleIds.set(module, declarationIds(read(module) ?? ''))
      const declared = moduleIds.get(module)
      const names = m[1] === undefined
        ? [...declared.keys()]
        : m[1].split(',').map((part) => part.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0])
      for (const name of names) ids.push(...(declared.get(name) ?? []))
    }
    return ids
  }
  const specIds = new Map(specFiles.map((spec) => [spec, specIdsOf(spec)]))

  const folderIds = new Map()
  function idsOfFolder(folder) {
    if (!folderIds.has(folder)) {
      folderIds.set(folder, srcFiles.filter((f) => f.startsWith(folder)).flatMap((f) => srcTestIds(read(f) ?? '')))
    }
    return folderIds.get(folder)
  }

  // `pick` stays a closure: it fills this call's `reasons`.
  const reasons = {}
  const pick = (spec, reason) => {
    reasons[spec] ??= reason
  }

  function pickFolder(folder, why) {
    const ids = idsOfFolder(folder)
    let found = false
    for (const [spec, used] of specIds) {
      const hit = used.find((u) => ids.some((id) => sameTestId(id, u)))
      if (hit) {
        pick(spec, `${why} (test id ${hit.id}${hit.prefix ? '…' : ''})`)
        found = true
      }
    }
    return found
  }

  /** Specs that import `file`, directly or through other test modules. Returns whether any was found. */
  function pickImporters(file) {
    let found = false
    walkImporters(file, (importer) => {
      if (SPEC.test(importer)) {
        pick(importer, `imports ${file}`)
        found = true
        return false
      }
      return importer.startsWith('tests/')
    })
    return found
  }

  for (const file of changed) {
    // Rule 1: a deleted spec is not in specFiles and has nothing left to run.
    if (SPEC.test(file)) {
      if (specFiles.includes(file)) pick(file, 'spec changed')
      continue
    }
    if (matches(file, FULL_RUN)) return full(`${file} touches every screen`)
    if (matches(file, NO_E2E)) continue
    if (!file.startsWith('src/')) return full(`${file} is not linked to any spec`)

    let found = false
    const folder = featureFolder(file)
    if (folder) {
      found = pickFolder(folder, `${file} is in ${folder}`)
      // A component drawn by another feature (PersonDot on every bar) also runs that feature's specs.
      // Shell is the composition root and imports everything: left out.
      walkImporters(file, (importer) => {
        const other = featureFolder(importer)
        if (other === folder) return true
        if (other && other !== 'src/features/shell/' && pickFolder(other, `${file} is drawn by ${importer}`)) found = true
        return false
      })
    }

    if (isDomain(file)) {
      // Rule 4: follow importers through src/domain, src/sync and test modules up to features and specs.
      let fullReason = null
      walkImporters(file, (importer) => {
        if (fullReason) return false
        // A test module importing it reaches only the specs that use that module: followed, not a full run.
        if (importer.startsWith('src/') && matches(importer, FULL_RUN)) {
          fullReason = `${file} is imported by ${importer}`
          return false
        }
        if (isDomain(importer) || (importer.startsWith('tests/') && !SPEC.test(importer))) return true
        if (SPEC.test(importer)) {
          pick(importer, `imports ${file}`)
          found = true
          return false
        }
        const feature = featureFolder(importer)
        if (feature) {
          // Anti-goal per importer: a feature reached with no linked spec must not be dropped silently.
          if (pickFolder(feature, `${file} is imported by ${importer}`)) found = true
          else fullReason = `${file} is imported by ${importer}, which no spec covers`
        }
        return false
      })
      if (fullReason) return full(fullReason)
    } else if (pickImporters(file)) found = true

    // Rule 5: never an empty run for an app change.
    if (!found) return full(`${file} is not linked to any spec`)
  }

  const specs = Object.keys(reasons).sort()
  const sorted = Object.fromEntries(specs.map((spec) => [spec, reasons[spec]]))
  return specs.length > 0 ? { mode: 'some', specs, reasons: sorted } : { mode: 'none', specs: [], reasons: {} }
}

const UNIT_RELATED = /\.(ts|tsx|mts|mjs)$/
// Reads every spec with fs, so `vitest related` never reaches it from a changed spec or feature file.
const LINK_GUARD = 'tests/unit/e2e-links.test.ts'

/** Vitest arguments of the unit step, or null: the whole suite with a full e2e run, else the related tests. */
export function unitArgs({ changed, mode, exists }) {
  if (mode === 'full') return ['vitest', 'run']
  const related = changed.filter((file) => UNIT_RELATED.test(file) && exists(file))
  if (changed.some((file) => SPEC.test(file) || featureFolder(file)) && !related.includes(LINK_GUARD)) related.push(LINK_GUARD)
  return related.length > 0 ? ['vitest', 'related', '--run', '--passWithNoTests', ...related] : null
}
