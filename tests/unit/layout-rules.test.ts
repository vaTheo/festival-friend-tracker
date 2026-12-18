// The ten rules of the source layout (specs/020-codebase-tidy-up/contracts/layout.md), read from the
// source text. A rule the tree still breaks is `test.fails` naming the task that makes it live: the
// test turns red the day the rule holds, and that task flips it to `test`.
import { describe, expect, test } from 'vitest'
import { colorLiterals, importsOf, splitComments, type Comment, type ImportEdge } from '../support/source-scan'

const raw = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })
const exceptionsDoc = Object.values(
  import.meta.glob<string>('/specs/020-codebase-tidy-up/exceptions.md', { query: '?raw', import: 'default', eager: true }),
).join('')

interface Module {
  file: string
  source: string
  code: string
  comments: Comment[]
  imports: ImportEdge[]
}

const files = new Set(Object.keys(raw))
// shadcn/ui output is generated and kept as the CLI writes it: no rule reads it.
const modules: Module[] = Object.entries(raw)
  .filter(([file]) => !file.startsWith('/src/components/ui/'))
  .map(([file, source]) => {
    const { code, comments } = splitComments(source)
    return { file, source, code, comments, imports: importsOf(file, code, files) }
  })
  .sort((a, b) => a.file.localeCompare(b.file))

const AREA = /^\/src\/(features\/scenes\/(?:engine|scenarios|overlay)|features\/[^/]+|[^/]+)\//

/** `domain`, `sync`, `storage`, `lib`, `components`, `features/<name>` (scenes split in three), or `entry`. */
function area(file: string): string {
  return AREA.exec(file)?.[1] ?? 'entry'
}

function under(prefixes: string[]): Module[] {
  return modules.filter((m) => prefixes.some((p) => m.file.startsWith(p)))
}

/** Edges to another module of src/, as `from → to (kind)`, kept when `forbidden` says so. */
function internalEdges(from: Module[], forbidden: (m: Module, edge: ImportEdge) => boolean): string[] {
  const edges = from.flatMap((m) =>
    m.imports
      .filter((edge) => files.has(edge.target) && forbidden(m, edge))
      .map((edge) => `${m.file} → ${edge.target}${edge.typeOnly ? ' (type)' : edge.dynamic ? ' (dynamic)' : ''}`),
  )
  return [...new Set(edges)]
}

const REACT = /^react(?:-dom)?(?:\/|$)/

function reactImporters(prefixes: string[]): string[] {
  return under(prefixes).flatMap((m) => m.imports.filter((e) => REACT.test(e.target)).map((e) => `${m.file} → ${e.target}`))
}

// Rule 3: what each layer below features/ may import (its own layer is always allowed).
const LAYER_MAY: Record<string, string[]> = {
  domain: [],
  sync: ['domain'],
  storage: ['domain', 'sync'],
  lib: ['domain'],
  components: ['domain', 'lib'],
}

function layerViolations(layers: string[]): string[] {
  return internalEdges(
    modules.filter((m) => layers.includes(area(m.file))),
    (m, edge) => {
      const to = area(edge.target)
      return to !== area(m.file) && !LAYER_MAY[area(m.file)].includes(to)
    },
  )
}

// Rule 4: the arrows between features. Any other edge, a loop included, is a violation; a module
// left at the features/scenes root, outside overlay/, engine/ and scenarios/, has no arrow.
// The overlay takes engine values by dynamic import, so `three` stays out of the calendar chunk; a
// three-free engine module (governor.ts) may be imported statically.
const OVERLAY = 'features/scenes/overlay'
const ENGINE = 'features/scenes/engine'
const SCENARIOS = 'features/scenes/scenarios'
const FEATURE_MAY: Record<string, string[]> = {
  'features/shell': ['features/calendar', 'features/festival', 'features/people', 'features/sync', OVERLAY],
  'features/calendar': ['features/people', OVERLAY],
  'features/festival': ['features/people', OVERLAY],
  'features/people': [OVERLAY],
  'features/sync': [],
  [OVERLAY]: [ENGINE, SCENARIOS],
  [SCENARIOS]: [ENGINE],
  [ENGINE]: [SCENARIOS],
}

/** The static value imports from `file` reach `three`: such an engine module stays behind a dynamic import. */
function reachesThree(file: string, importsOf: ReadonlyMap<string, ImportEdge[]>, seen = new Set<string>()): boolean {
  if (seen.has(file)) return false
  seen.add(file)
  return (importsOf.get(file) ?? []).some(
    (e) => !e.typeOnly && !e.dynamic && (/^three(?:\/|$)/.test(e.target) || reachesThree(e.target, importsOf, seen)),
  )
}

const importsByFile = new Map(modules.map((m) => [m.file, m.imports]))

function featureEdgeAllowed(from: string, to: string, file: string, edge: ImportEdge): boolean {
  if (from === to || !to.startsWith('features/')) return true
  if (!(FEATURE_MAY[from] ?? []).includes(to)) return false
  if (from === OVERLAY) return edge.typeOnly || edge.dynamic || !reachesThree(edge.target, importsByFile)
  if (from === ENGINE) return file === '/src/features/scenes/engine/scene-engine.ts'
  return true
}

// Rule 5: the code screen and the app gate load before the calendar chunk.
const EAGER_ROOTS = ['/src/App.tsx', '/src/features/sync/CodeScreen.tsx']
const LAZY_ONLY = /^(?:\/src\/features\/(?:calendar|scenes)\/|three(?:\/|$))/

function eagerGraphViolations(): string[] {
  const byFile = new Map(modules.map((m) => [m.file, m]))
  const seen = new Set<string>(EAGER_ROOTS)
  const queue = [...EAGER_ROOTS]
  const violations: string[] = []
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    for (const edge of byFile.get(file)?.imports ?? []) {
      if (edge.typeOnly || edge.dynamic) continue
      if (LAZY_ONLY.test(edge.target)) violations.push(`${file} → ${edge.target}`)
      else if (byFile.has(edge.target) && !seen.has(edge.target)) {
        seen.add(edge.target)
        queue.push(edge.target)
      }
    }
  }
  return violations
}

/** Files of the first table of exceptions.md ("Files over 400 lines kept"), as `/src/...` paths. */
function longFileExceptions(doc: string): string[] {
  const section = doc.split(/^## /m).find((s) => s.startsWith('Files over 400 lines kept')) ?? ''
  return section
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) => line.split('|')[1].trim().replace(/`/g, ''))
    .map((file) => (file.startsWith('/') ? file : `/${file}`))
}

function lineCount(source: string): number {
  return source.split('\n').length - (source.endsWith('\n') ? 1 : 0)
}

// Rule 7: a name check, not a proof. Each singleton is bound to the basename of its file, so a move
// keeps the rule green and a same-named variable elsewhere is ignored; a split that moves a cache to
// a new basename (W6) updates its binding here.
const SINGLETONS: Record<string, string> = {
  toonCache: 'materials.ts',
  flatCache: 'prop-materials.ts',
  mappedCache: 'prop-materials.ts',
  lycraCache: 'prop-materials.ts',
  instanceMaterials: 'draw-helpers.ts',
  stageMaterial: 'draw-helpers.ts',
  prepared: 'draw-helpers.ts',
  slot: 'card-engine.ts', // the warm engine
  reached: 'page-ready.ts',
  overrides: 'ambiance-store.ts', // the ambiance store's map
  defaultStore: 'store.ts',
  pendingLoss: 'context-claims.ts', // the canvases whose context loss waits a microtask
}

const PASCAL_COMPONENT = /^[A-Z][A-Za-z0-9]*\.tsx$/
const KEBAB_MODULE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*\.tsx?$/

// Rule 10: task (T042), requirement (FR-012a, SC-004, US3, Story 5), research or decision (R12, D69).
// Also feature references ("(012, 019)", "feature 014"), perf-pass items (P01-P99) and gate codes (G1-G9).
// ADR-0009 stays allowed: ADRs live in the book, which outlasts the feature folders.
const SPEC_NUMBER = /\b(?:T\d{1,3}|(?:FR|SC)-\d{3}[a-z]?|US\d{1,2}|Story \d+|[RD]\d{1,2}|P\d{2}|G[1-9]|feature 0\d{2})\b|\(0\d{2}\b/g

describe('source layout (specs/020-codebase-tidy-up/contracts/layout.md)', () => {
  // Given les modules de src/ lus comme texte
  // When on cherche l'objet de stockage et les accès à une clé hors de src/storage/
  // Then localStorage n'est nommé que dans store.ts et aucune autre couche ne lit ni n'écrit une clé
  test('rule 1: stored data', () => {
    // Strings are kept on purpose: `window['localStorage']` names the storage as much as a property access.
    const named = modules.filter((m) => m.file !== '/src/storage/store.ts' && /\blocalStorage\b/.test(m.code))
    const keyAccess = modules.filter(
      (m) => !m.file.startsWith('/src/storage/') && /\b(?:sessionStorage|indexedDB)\b|\.(?:getItem|setItem|removeItem)\(/.test(m.code),
    )
    expect([...new Set([...named, ...keyAccess].map((m) => m.file))]).toEqual([])
  })

  // Given les couches domain, sync et storage
  // When on lit leurs imports
  // Then aucune n'importe react ni react-dom
  test('rule 2: domain, sync and storage are React-free', () => {
    expect(reactImporters(['/src/domain/', '/src/sync/', '/src/storage/'])).toEqual([])
  })

  // Given le moteur et les scénarios des scènes
  // When on lit leurs imports
  // Then aucun n'importe react ni react-dom
  test('rule 2: scenes engine and scenarios are React-free', () => {
    expect(reactImporters(['/src/features/scenes/engine/', '/src/features/scenes/scenarios/'])).toEqual([])
  })

  // Given les couches domain, sync et storage
  // When on lit leurs imports vers le reste de src/, types compris
  // Then domain n'importe rien, sync seulement domain, storage seulement domain et sync
  test('rule 3: layer direction of domain, sync and storage', () => {
    expect(layerViolations(['domain', 'sync', 'storage'])).toEqual([])
  })

  // Given src/lib et src/components hors ui/
  // When on lit leurs imports vers le reste de src/
  // Then ils n'importent que domain et lib, et aucune couche sous features/ n'importe une feature
  test('rule 3: lib and components import domain and lib only', () => {
    expect(layerViolations(['lib', 'components'])).toEqual([])
  })

  // Given les modules de chaque feature
  // When on lit leurs imports vers une autre feature
  // Then chaque arête suit une flèche du contrat, donc sans boucle
  test('rule 4: feature direction', () => {
    const violations = internalEdges(
      modules.filter((m) => area(m.file).startsWith('features/')),
      (m, edge) => !featureEdgeAllowed(area(m.file), area(edge.target), m.file, edge),
    )
    expect(violations).toEqual([])
  })

  // Given App.tsx et l'écran du code
  // When on suit leurs imports statiques de valeurs, de proche en proche
  // Then aucun module atteint n'importe calendar, scenes ni three, et les deux points d'entrée paresseux gardent leur chemin
  test('rule 5: lazy boundary', () => {
    // A renamed root would make the walk pass on nothing.
    for (const root of EAGER_ROOTS) expect(files.has(root), root).toBe(true)
    expect(eagerGraphViolations()).toEqual([])
    expect(files.has('/src/features/shell/CalendarApp.tsx')).toBe(true)
    expect(files.has('/src/features/scenes/engine/scene-engine.ts')).toBe(true)
  })

  // Given les fichiers de src/ hors components/ui/ et la liste d'exceptions.md
  // When on compte leurs lignes
  // Then aucun ne dépasse 400 lignes sans figurer dans la liste, qui a au plus 5 lignes
  test('rule 6: size', () => {
    const allowed = longFileExceptions(exceptionsDoc)
    expect(allowed.length).toBeLessThanOrEqual(5)
    const long = modules.filter((m) => lineCount(m.source) > 400 && !allowed.includes(m.file))
    expect(long.map((m) => `${m.file}: ${lineCount(m.source)} lines`)).toEqual([])
  })

  // Given les caches et singletons partagés nommés par le contrat
  // When on cherche leur déclaration au niveau du module
  // Then chacun est déclaré une seule fois parmi les fichiers du nom attendu
  test('rule 7: one copy of shared state', () => {
    const copies = Object.entries(SINGLETONS).map(([name, basename]) => {
      const declaration = new RegExp(`^(?:export\\s+)?(?:const|let)\\s+${name}\\b`, 'm')
      const owners = modules.filter((m) => m.file.endsWith(`/${basename}`) && declaration.test(m.code))
      return { name, in: owners.map((m) => m.file) }
    })
    expect(copies.filter((c) => c.in.length !== 1)).toEqual([])
  })

  // Given les noms de fichiers de src/
  // When on les compare aux deux formes permises
  // Then un composant est en PascalCase.tsx et tout autre module en kebab-case
  test('rule 8: names', () => {
    const misnamed = modules
      .map((m) => m.file)
      .filter((file) => {
        const name = file.slice(file.lastIndexOf('/') + 1)
        return !PASCAL_COMPONENT.test(name) && !KEBAB_MODULE.test(name)
      })
    expect(misnamed).toEqual([])
  })

  // Given src/features, src/App.tsx, src/lib et src/components hors ui/
  // When on y cherche des couleurs écrites en dur
  // Then aucun n'en contient
  test('rule 9: colour', () => {
    const ui = under(['/src/features/', '/src/App.tsx', '/src/lib/', '/src/components/'])
    expect(ui.flatMap((m) => colorLiterals(m.file, m.source))).toEqual([])
  })

  // Given les commentaires de src/
  // When on y cherche un numéro de tâche, d'exigence, de recherche ou de décision
  // Then aucun n'en porte
  test('rule 10: comments', () => {
    const numbered = modules.flatMap((m) =>
      m.comments.flatMap((c) => [...c.text.matchAll(SPEC_NUMBER)].map((n) => `${m.file}:${c.line}: ${n[0]}`)),
    )
    expect(numbered).toEqual([])
  })
})

describe('source scanner', () => {
  // Given un module avec chaque forme d'import, des commentaires et des chaînes trompeuses
  // When le scanner le lit
  // Then il rend les arêtes avec leur genre et les commentaires avec leur ligne, sans rien prendre dans une chaîne
  test('reads imports and comments, not strings', () => {
    const source = [
      "import { a } from './a'",
      "import type { B } from '@/domain/types'",
      "import { type C, type D } from '../x/c'",
      "import e, { type F } from 'react'",
      "export { g } from './g'",
      "import './side.css'",
      "const url = 'https://x/y' // T042 here",
      "const re = /['\"]/g, half = 1 / 2",
      '/* FR-012 one',
      " * import { z } from './nope' */",
      "const lazy = () => import('./lazy')",
      "type Lazy = typeof import('./lazy-type')",
    ].join('\n')
    const known = new Set(['/src/m/a.ts', '/src/domain/types.ts', '/src/x/c.tsx', '/src/m/lazy.ts'])
    const { code, comments } = splitComments(source)
    expect(importsOf('/src/m/index.ts', code, known)).toEqual([
      { target: '/src/m/a.ts', typeOnly: false, dynamic: false },
      { target: '/src/domain/types.ts', typeOnly: true, dynamic: false },
      { target: '/src/x/c.tsx', typeOnly: true, dynamic: false },
      { target: 'react', typeOnly: false, dynamic: false },
      { target: '/src/m/g', typeOnly: false, dynamic: false },
      { target: '/src/m/side.css', typeOnly: false, dynamic: false },
      { target: '/src/m/lazy.ts', typeOnly: false, dynamic: true },
      { target: '/src/m/lazy-type', typeOnly: true, dynamic: false },
    ])
    expect(comments).toEqual([
      { line: 7, text: '// T042 here' },
      { line: 9, text: '/* FR-012 one' },
      { line: 10, text: " * import { z } from './nope' */" },
    ])
  })

  // Given une chaîne de modules dont le dernier importe three, à côté d'une chaîne pure, d'une boucle et d'imports de type ou dynamiques
  // When on demande lesquels atteignent three par leurs imports statiques de valeurs
  // Then seule la chaîne vers three est prise, de proche en proche, sans boucler
  test('follows static value imports to three', () => {
    const sources: Record<string, string> = {
      '/src/e/governor.ts': "import { clamp } from './maths'",
      '/src/e/maths.ts': "import type { Mesh } from 'three'\nimport { governor } from './governor'",
      '/src/e/renderer.ts': "import { draw } from './draw'",
      '/src/e/draw.ts': "import * as THREE from 'three'",
      '/src/e/lazy.ts': "const engine = () => import('./draw')",
    }
    const known = new Set(Object.keys(sources))
    const graph = new Map(Object.entries(sources).map(([file, source]) => [file, importsOf(file, splitComments(source).code, known)]))
    const reaching = Object.keys(sources).filter((file) => reachesThree(file, graph))
    expect(reaching).toEqual(['/src/e/renderer.ts', '/src/e/draw.ts'])
  })

  // Given les deux tables d'exceptions.md, dont celle des symboles gardés pour les tests
  // When on lit la liste des fichiers longs
  // Then seule la première table compte, chemins préfixés par /
  test('reads the long-file exceptions from their own table only', () => {
    const doc = [
      '## Files over 400 lines kept',
      '| File | Lines | Job | Why |',
      '|---|---|---|---|',
      '| `src/a.ts` | 450 | a | b |',
      '## Code used only by tests kept',
      '| Symbol | Guard |',
      '|---|---|',
      '| `x` | y |',
    ].join('\n')
    expect(longFileExceptions(doc)).toEqual(['/src/a.ts'])
  })
})
