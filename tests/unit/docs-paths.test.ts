// Documentation guard: every backticked path, markdown link and `npm run` command of the checked pages
// must exist in the tree. Add a page to PAGES, or run others once with DOC_PATHS="a.md b.md" npx vitest run.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { describe, expect, test } from 'vitest'

const ROOT = process.cwd()
const PAGES = ['README.md', 'book/src/specs/architecture/010-source-layout.md']
const EXTRA = (process.env.DOC_PATHS ?? '').split(/\s+/).filter(Boolean)

const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 })
  .split('\n')
  .filter((f) => f && existsSync(join(ROOT, f)))
const known = new Set<string>(tracked)
for (const file of tracked) for (let dir = dirname(file); dir !== '.'; dir = dirname(dir)) known.add(dir)
const scripts = new Set(Object.keys(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts as Record<string, string>))

const GENERATED = /^(dist|test-results|playwright-report|node_modules|coverage)(\/|$)|^\.env(\.local)?$|^origin\//
const FILE_LIKE = /\.(ts|tsx|md|mjs|mts|json|sql|yml|yaml|css|svg|png|html)$/
const SKIP = /[\s*<>{}$()|=,;]|^https?:|^[a-z]+:\/\/|^~|^\.\.\.|\.\.\.$/

/** Shorthand is allowed: `domain/edits.ts` under a page that lives in `src/`, or a bare `edits.ts`. */
function exists(token: string, pageDir: string): boolean {
  const path = normalize(token.replace(/^\.\//, '').replace(/\/$/, ''))
  if (!path || path === '.') return true
  if (known.has(path) || known.has(normalize(join(pageDir, path)))) return true
  return [...known].some((file) => file.endsWith('/' + path))
}

export function problems(page: string): string[] {
  const text = readFileSync(join(ROOT, page), 'utf8')
  const pageDir = dirname(page)
  const found: string[] = []
  for (const [, raw] of text.matchAll(/`([^`\n]+)`/g)) {
    for (const [, name] of raw.matchAll(/npm run ([\w:-]+)/g)) if (!scripts.has(name)) found.push(`npm script not found: ${name}`)
    const token = raw.replace(/:\d+(-\d+)?$/, '')
    if (SKIP.test(token) || GENERATED.test(token) || !(token.includes('/') || FILE_LIKE.test(token))) continue
    if (!exists(token, pageDir)) found.push(`path not found: ${token}`)
  }
  for (const [, target] of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
    if (/^[a-z]+:/.test(target) || GENERATED.test(target)) continue
    if (!known.has(normalize(join(pageDir, target)).replace(/\/$/, ''))) found.push(`link target not found: ${target}`)
  }
  return found
}

describe('documentation paths and commands', () => {
  test.each([...PAGES, ...EXTRA])('%s names only paths and npm scripts that exist', (page) => {
    expect(problems(page)).toEqual([])
  })

  test('the checker is not vacuous: it rejects a missing path and accepts shorthand', () => {
    expect(exists('src/nowhere/missing.ts', '.')).toBe(false)
    expect(exists('domain/edits.ts', 'book')).toBe(true)
    expect(scripts.has('nope')).toBe(false)
  })
})
