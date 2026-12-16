// 018 T4: every e2e spec is reachable by `npm run quick`, so a new spec that reads the page only by
// role (no test id of src/, no src/ import) fails here instead of being skipped by every quick run.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { selectE2e } from '../../scripts/quick-select.mjs'

// Specs no quick selection reaches, each with why that is fine. Keep it short: a new spec belongs here
// only when it checks something every full run covers anyway.
const ALLOWED: Record<string, string> = {
  'tests/e2e/shell.spec.ts':
    'checks the shell (src/features/shell, App.tsx) by role; any change there already gives a full run',
  'tests/e2e/f3-webgl-smoke.spec.ts':
    'checks the browser (SwiftShader flag of playwright.config.ts, a full-run file) on a blank page, no app screen',
}

// A tracked file deleted but not yet staged is still listed by git: left out, not read.
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src', 'tests'], {
  encoding: 'utf8',
}).trim().split('\n').filter((f) => existsSync(f))
const srcFiles = files.filter((f) => f.startsWith('src/'))
// Same pattern as quick-select's SPEC: Playwright also runs specs in subfolders of tests/e2e.
const specFiles = files.filter((f) => /^tests\/e2e\/.*\.spec\.ts$/.test(f))
const texts = new Map<string, string>()

function readFile(file: string): string {
  if (!texts.has(file)) texts.set(file, readFileSync(file, 'utf8'))
  return texts.get(file)!
}

// One file per feature folder is enough (the folder's test ids link all its files alike), plus every
// src/ file outside the features and the feature files a test module imports by path: one selection
// per src/ file took ~2 s. Candidates are a subset of src/, so a miss here (a folder index import, a
// per-file rule 3 in quick-select) can only turn the guard red, never green: then scan every src/ file.
function candidates(): string[] {
  const testModules = files.filter((f) => /^tests\/(e2e|support)\/.*\.ts$/.test(f)).map(readFile).join('\n')
  const folders = new Set<string>()
  return srcFiles.filter((file) => {
    const folder = /^src\/features\/[^/]+\//.exec(file)?.[0]
    if (!folder) return true
    if (testModules.includes(file.slice('src/'.length).replace(/\.tsx?$/, ''))) return true
    if (folders.has(folder)) return false
    folders.add(folder)
    return true
  })
}

function linkedSpecs(): Set<string> {
  const linked = new Set<string>()
  for (const file of candidates()) {
    const decision = selectE2e({ changed: [file], specFiles, readFile, listSrc: () => srcFiles })
    if (decision.mode === 'some') for (const spec of decision.specs) linked.add(spec)
  }
  return linked
}

describe('018 e2e links', () => {
  // Given every spec under tests/e2e and the selection of `npm run quick`
  // When each app area (feature folder, src/ file) is changed alone
  // Then every spec runs for at least one of them, except the allow-list
  test('every e2e spec is linked to an app area by npm run quick', () => {
    const linked = linkedSpecs()
    const unlinked = specFiles.filter((spec) => !linked.has(spec) && !(spec in ALLOWED))
    expect(unlinked, 'read the page through a data-testid written under src/ (tests/AGENTS.md, checklist)').toEqual([])
  })

  // Given the allow-list
  // When the specs are linked again
  // Then each entry still exists and is still unlinked (a stale entry hides nothing)
  test('the allow-list holds only existing, unlinked specs', () => {
    const linked = linkedSpecs()
    for (const spec of Object.keys(ALLOWED)) {
      expect(specFiles, spec).toContain(spec)
      expect(linked.has(spec), `${spec} is linked now: drop it from ALLOWED`).toBe(false)
    }
  })
})
