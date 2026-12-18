// Documentation guard: every backticked path, markdown link and `npm run` command of the checked pages
// must exist in the tree. Add a page to PAGES, or run others once with DOC_PATHS="a.md b.md" npx vitest run.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { describe, expect, test } from 'vitest'

const ROOT = process.cwd()
const SKILLS = ['e2e-test-execution', 'test-creation', 'global-rules', 'add-living-scene', 'add-outfit-item', 'stored-format-change', 'spec-cycle']
// The generated speckit-* skills are left out: they point at optional files.
const PAGES = [
  'README.md',
  'AGENTS.md',
  'src/features/scenes/AGENTS.md',
  'tests/AGENTS.md',
  'supabase/AGENTS.md',
  'book/src/specs/architecture/010-source-layout.md',
  'book/src/specs/architecture/050-scene-overlay.md',
  'book/src/specs/dev-guide/003-testing.md',
  ...SKILLS.map((name) => `.agents/skills/${name}/SKILL.md`),
]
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
// Not paths: a bare extension, a time zone, a slash command, a path under /tmp, a Tailwind class (`bg-dusk/85`).
const NOT_A_PATH = /^\.\w+$|^Europe\/|^\/(?!src\/)(speckit|tmp)|^[a-z-]+\/\d+$/
// A line that says where a file is written, or that forbids a folder, may name what is not in the tree.
const WRITTEN = /->|→|écrit|écrite|written|INTERDIT|forbid|never create|ne jamais/i

/** Shorthand is allowed: `domain/edits.ts` under a page that lives in `src/`, or a bare `edits.ts`. */
function exists(token: string, pageDir: string): boolean {
  const path = normalize(token.replace(/^\.\//, '').replace(/^\/(?=src\/)/, '').replace(/^@\//, 'src/').replace(/\/$/, ''))
  if (!path || path === '.') return true
  if (known.has(path) || known.has(normalize(join(pageDir, path)))) return true
  if (path.startsWith('src/') && [...known].some((file) => file.replace(/\.(tsx?|mjs)$/, '') === path)) return true
  return [...known].some((file) => file.endsWith('/' + path))
}

export function problems(page: string): string[] {
  const text = readFileSync(join(ROOT, page), 'utf8')
  const pageDir = dirname(page)
  const found: string[] = []
  for (const line of text.split('\n')) checkLine(line, pageDir, found)
  return found
}

function checkLine(line: string, pageDir: string, found: string[]): void {
  const text = line
  for (const [, raw] of text.matchAll(/`([^`\n]+)`/g)) {
    for (const [, name] of raw.matchAll(/npm run ([\w:-]+)/g)) if (!scripts.has(name)) found.push(`npm script not found: ${name}`)
    const token = raw.replace(/:\d+(-\d+)?$/, '')
    if (SKIP.test(token) || GENERATED.test(token) || NOT_A_PATH.test(token) || WRITTEN.test(text) || !(token.includes('/') || FILE_LIKE.test(token))) continue
    if (!token.includes('/') && !FILE_LIKE.test(token)) continue
    if (!FILE_LIKE.test(token) && !token.startsWith('@/') && !known.has(token.replace(/\/$/, ''))) continue
    if (!exists(token, pageDir)) found.push(`path not found: ${token}`)
  }
  for (const [, target] of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
    if (/^[a-z]+:/.test(target) || GENERATED.test(target)) continue
    if (!known.has(normalize(join(pageDir, target)).replace(/\/$/, ''))) found.push(`link target not found: ${target}`)
  }
}

describe('documentation paths and commands', () => {
  test.each([...PAGES, ...EXTRA])('%s names only paths and npm scripts that exist', (page) => {
    expect(problems(page)).toEqual([])
  })

  test('every SKILL.md has a name and a description, and every skill the root guide names exists', () => {
    const skills = tracked.filter((f) => /^\.agents\/skills\/[^/]+\/SKILL\.md$/.test(f))
    expect(skills.length).toBeGreaterThan(0)
    for (const file of skills) {
      const front = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(ROOT, file), 'utf8'))?.[1] ?? ''
      expect({ file, name: /^name: \S/m.test(front), description: /^description: \S/m.test(front) }).toEqual({ file, name: true, description: true })
    }
    const named = [...readFileSync(join(ROOT, 'AGENTS.md'), 'utf8').matchAll(/\.agents\/skills\/([\w-]+)/g)].map((m) => m[1])
    for (const name of named) expect(known.has(`.agents/skills/${name}`)).toBe(true)
  })

  test('the checker is not vacuous: it rejects a missing path and accepts shorthand', () => {
    expect(exists('src/nowhere/missing.ts', '.')).toBe(false)
    expect(exists('domain/edits.ts', 'book')).toBe(true)
    expect(scripts.has('nope')).toBe(false)
  })
})
