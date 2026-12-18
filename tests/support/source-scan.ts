// Reads src/ as text for the guard tests: comments apart from code, the import edges of a module,
// colour literals. A small scanner, not a parser: good enough for this code base's style.
import path from 'node:path'

export interface Comment {
  line: number
  text: string
}

export interface ImportEdge {
  /** Resolved `/src/...` path, or the bare package name (`react`, `three/addons/...`). */
  target: string
  /** `import type`, `import { type A }` only, or `typeof import(...)`: erased at build. */
  typeOnly: boolean
  /** `import('...')`: its own chunk, outside the static graph. */
  dynamic: boolean
}

// A `/` after one of these starts a regex literal, otherwise it is a division or a JSX closing tag.
const REGEX_BEFORE = /[(,=:[!&|?{};+\-*%~^]/

/** Blanks the comments out of `source` (lines kept) and returns them with their 1-based line. */
export function splitComments(source: string): { code: string; comments: Comment[] } {
  const comments: Comment[] = []
  let code = ''
  let line = 1
  let last = ''
  let i = 0
  while (i < source.length) {
    const c = source[i]
    const next = source[i + 1]
    let end = i + 1
    if (c === '/' && (next === '/' || next === '*')) {
      const close = next === '/' ? source.indexOf('\n', i) : source.indexOf('*/', i + 2)
      end = close === -1 ? source.length : next === '/' ? close : close + 2
      const text = source.slice(i, end)
      text.split('\n').forEach((t, k) => comments.push({ line: line + k, text: t }))
      code += text.replace(/[^\n]/g, ' ')
    } else {
      if (c === "'" || c === '"' || c === '`' || (c === '/' && (last === '' || REGEX_BEFORE.test(last)))) {
        end = literalEnd(source, i)
      }
      code += source.slice(i, end)
      const trimmed = source.slice(i, end).trim()
      if (trimmed) last = trimmed[trimmed.length - 1]
    }
    for (let k = i; k < end; k++) if (source[k] === '\n') line++
    i = end
  }
  return { code, comments }
}

/** End (exclusive) of the string, template or regex literal opening at `start`. */
function literalEnd(source: string, start: number): number {
  const quote = source[start]
  let inClass = false
  for (let i = start + 1; i < source.length; i++) {
    const c = source[i]
    if (c === '\\') i++
    // A quote or regex never spans lines here: an apostrophe in JSX text loses one line at most.
    else if (c === '\n' && quote !== '`') return i
    else if (quote === '/' && c === '[') inClass = true
    else if (quote === '/' && c === ']') inClass = false
    else if (c === quote && !inClass) return i + 1
  }
  return source.length
}

const STATIC = /(?:^|[\n;])\s*(?:import|export)\s+(type\s+)?([\w$*{}\s,]+?)\s+from\s*(['"])([^'"]+)\3/g
const BARE = /(?:^|[\n;])\s*import\s*(['"])([^'"]+)\1/g
const DYNAMIC = /(typeof\s+)?\bimport\(\s*(['"`])([^'"`]+)\2\s*\)/g

/** Import edges of the module at `file` (a `/src/...` path), read from comment-free `code`. */
export function importsOf(file: string, code: string, files: ReadonlySet<string>): ImportEdge[] {
  const edges: ImportEdge[] = []
  for (const m of code.matchAll(STATIC)) {
    const typeOnly = m[1] !== undefined || /^\{\s*(?:type\s+[\w$]+(?:\s+as\s+[\w$]+)?\s*,?\s*)+\}$/.test(m[2].trim())
    edges.push({ target: resolve(file, m[4], files), typeOnly, dynamic: false })
  }
  for (const m of code.matchAll(BARE)) edges.push({ target: resolve(file, m[2], files), typeOnly: false, dynamic: false })
  for (const m of code.matchAll(DYNAMIC)) {
    edges.push({ target: resolve(file, m[3], files), typeOnly: m[1] !== undefined, dynamic: m[1] === undefined })
  }
  return edges
}

function resolve(from: string, specifier: string, files: ReadonlySet<string>): string {
  const bare = specifier.replace(/\?.*$/, '')
  let base: string
  if (bare.startsWith('@/')) base = `/src/${bare.slice(2)}`
  else if (bare.startsWith('.')) base = path.posix.join(path.posix.dirname(from), bare)
  else return bare
  const found = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((ext) => base + ext).find((f) => files.has(f))
  return found ?? base
}

const COLOR_LITERAL = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?)\(/gi

/** `file:line: literal` for each colour written in `source` (constitution V: tokens only). */
export function colorLiterals(file: string, source: string): string[] {
  return source
    .split('\n')
    .flatMap((line, i) => [...line.matchAll(COLOR_LITERAL)].map((m) => `${file}:${i + 1}: ${m[0]}`))
}
