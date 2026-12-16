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
const IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g

const matches = (file, patterns) => patterns.some((pattern) => pattern.test(file))

/** Test ids as `{ id, prefix }`: a prefix (template literal) matches any id that starts with it. */
function srcTestIds(text) {
  const ids = []
  for (const m of text.matchAll(SRC_TEST_ID)) {
    if (m[5] !== undefined) {
      if (m[5]) ids.push({ id: m[5], prefix: m[6] !== undefined })
    } else ids.push({ id: m[1] ?? m[2] ?? m[3] ?? m[4], prefix: false })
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
  return ids.filter(({ id }) => id)
}

function sameTestId(a, b) {
  if (a.id === b.id) return true
  return (a.prefix && b.id.startsWith(a.id)) || (b.prefix && a.id.startsWith(b.id))
}

/** Rule 3: the folder whose test ids link a feature file to specs (`scenes` as a whole). */
function featureFolder(file) {
  const m = /^src\/features\/([^/]+)\/./.exec(file)
  return m ? `src/features/${m[1]}/` : null
}

const isDomain = (file) => /^src\/(domain|sync)\//.test(file)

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

  const specIds = new Map(specFiles.map((spec) => [spec, specTestIds(read(spec) ?? '')]))
  const folderIds = new Map()
  function idsOfFolder(folder) {
    if (!folderIds.has(folder)) {
      folderIds.set(folder, srcFiles.filter((f) => f.startsWith(folder)).flatMap((f) => srcTestIds(read(f) ?? '')))
    }
    return folderIds.get(folder)
  }

  const reasons = {}
  const pick = (spec, reason) => {
    reasons[spec] ??= reason
  }
  const full = (fullReason) => ({ mode: 'full', specs: [], reasons: {}, fullReason })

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
    const seen = new Set()
    const queue = [file]
    while (queue.length > 0) {
      for (const importer of importers.get(queue.pop()) ?? []) {
        if (seen.has(importer)) continue
        seen.add(importer)
        if (SPEC.test(importer)) {
          pick(importer, `imports ${file}`)
          found = true
        } else if (importer.startsWith('tests/')) queue.push(importer)
      }
    }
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
    if (folder) found = pickFolder(folder, `${file} is in ${folder}`)

    if (isDomain(file)) {
      // Rule 4: follow importers through src/domain, src/sync and test modules up to features and specs.
      const seen = new Set()
      const queue = [file]
      while (queue.length > 0) {
        for (const importer of importers.get(queue.pop()) ?? []) {
          if (seen.has(importer)) continue
          seen.add(importer)
          // A test module importing it reaches only the specs that use that module: followed, not a full run.
          if (importer.startsWith('src/') && matches(importer, FULL_RUN)) return full(`${file} is imported by ${importer}`)
          if (isDomain(importer) || (importer.startsWith('tests/') && !SPEC.test(importer))) queue.push(importer)
          else if (SPEC.test(importer)) {
            pick(importer, `imports ${file}`)
            found = true
          } else {
            const feature = featureFolder(importer)
            if (feature && pickFolder(feature, `${file} is imported by ${importer}`)) found = true
          }
        }
      }
    } else if (pickImporters(file)) found = true

    // Rule 5: never an empty run for an app change.
    if (!found) return full(`${file} is not linked to any spec`)
  }

  const specs = Object.keys(reasons).sort()
  const sorted = Object.fromEntries(specs.map((spec) => [spec, reasons[spec]]))
  return specs.length > 0 ? { mode: 'some', specs, reasons: sorted } : { mode: 'none', specs: [], reasons: {} }
}
