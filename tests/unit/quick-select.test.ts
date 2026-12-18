// 018: which e2e specs `npm run quick` runs for a set of changed files (design.md, rules 1 to 6, in order).
import { describe, expect, test } from 'vitest'
import { selectE2e, unitArgs } from '../../scripts/quick-select.mjs'

// A small tree: two features with their test ids, a scenes engine, domain modules and four specs.
const TREE: Record<string, string> = {
  'src/storage/store.ts': "import { stamp } from '@/domain/z'\nexport const store = stamp",
  'src/domain/types.ts': 'export type AppData = { version: 2 }',
  'src/domain/outfit.ts': 'export const OUTFITS = 3',
  'src/domain/z.ts': 'export const stamp = 1',
  'src/domain/lonely.ts': 'export const LONELY = 1',
  'src/domain/inner.ts': 'export const INNER = 1',
  'src/domain/outer.ts': "import { INNER } from './inner'\nexport const OUTER = INNER",
  'src/features/people/PersonDot.tsx': '<span data-testid="attendee-dot" />',
  'src/features/people/OutfitPicker.tsx':
    "import { OUTFITS } from '@/domain/outfit'\nimport { OUTER } from '../../domain/outer'\nimport { BOTH } from '@/domain/both'\n" +
    '<div data-testid="outfit-picker"><Swatches groupTestId="skin-swatches" /></div>',
  'src/features/people/Row.tsx': '<li data-testid={`outfit-row-${id}`} />',
  'src/features/calendar/FestivalBar.tsx': "<div data-testid={'festival-bar'} />",
  'src/features/scenes/overlay/SceneOverlay.tsx': '<div data-testid="scene-overlay" />',
  'src/features/scenes/engine/y.ts': 'export const y = 1',
  'src/features/scenes/overlay/measure.ts': "const BARS = '[data-testid=\"festival-bar\"]'",
  'src/features/sync/Quiet.tsx': "import { BOTH } from '@/domain/both'\n<p>no test id here</p>",
  'src/domain/both.ts': 'export const BOTH = 1',
  'src/features/people/Shared.tsx': 'export const Shared = 1',
  'src/features/people/ViaShared.tsx': "import { Shared } from './Shared'\nexport const ViaShared = Shared",
  'src/features/calendar/Grid.tsx': "import { ViaShared } from '@/features/people/ViaShared'\n<div data-calendar-scroller />",
  'src/features/shell/CalendarApp.tsx': "import { PersonDot } from '@/features/people/PersonDot'",
  'src/vite-env.d.ts': '/// <reference types="vite/client" />',
  'src/domain/palette.ts': 'export const PALETTE = 1',
  'tests/e2e/fixtures.ts': "import type { AppData } from '../../src/domain/types'\nexport const seed = 1",
  'tests/support/casts.ts': "import { PALETTE } from '@/domain/palette'\nexport const CASTS = PALETTE",
  'tests/e2e/people.spec.ts':
    "import { seed } from './fixtures'\npage.getByTestId('outfit-picker')\npage.locator('[data-testid=\"attendee-dot\"]')",
  'tests/e2e/helpers.ts':
    "export const scroller = (page) => page.locator('[data-calendar-scroller]')\n" +
    "export const bars = (page) => page.locator('[data-testid=\"festival-bar\"]')\n" +
    'export async function onBar(page) {\n  return bars(page)\n}\n' +
    'export async function storedData(page) {\n  return page.evaluate(() => 1)\n}\n',
  'tests/e2e/drag.spec.ts': "import { onBar, type Point } from './helpers'\nawait onBar(page)",
  'tests/e2e/stored.spec.ts': "import { storedData } from './helpers'\nawait storedData(page)",
  'tests/e2e/scroll.spec.ts': "import { scroller } from './helpers'\nscroller(page)",
  'tests/e2e/rows.spec.ts': "import { CASTS } from '../support/casts'\npage.getByTestId('outfit-row-theo')",
  'tests/e2e/calendar.spec.ts': "import { seed } from './fixtures'\npage.getByTestId('festival-bar')",
  'tests/e2e/scenes.spec.ts': "import { OUTFITS } from '../../src/domain/outfit'\npage.getByTestId('scene-overlay')",
}

const specFiles = Object.keys(TREE).filter((file) => file.endsWith('.spec.ts'))

function readFile(file: string): string {
  const text = TREE[file]
  if (text === undefined) throw new Error(`ENOENT: ${file}`)
  return text
}

function select(changed: string[]) {
  return selectE2e({ changed, specFiles, readFile, listSrc: () => Object.keys(TREE).filter((f) => f.startsWith('src/')) })
}

describe('018 quick-select', () => {
  test('rule 1: a changed spec runs itself', () => {
    const decision = select(['tests/e2e/rows.spec.ts'])
    expect(decision.mode).toBe('some')
    expect(decision.specs).toEqual(['tests/e2e/rows.spec.ts'])
    expect(decision.reasons['tests/e2e/rows.spec.ts']).toMatch(/changed/)
  })

  test('rule 2: the store gives a full run, whatever else changed', () => {
    const decision = select(['tests/e2e/rows.spec.ts', 'src/storage/store.ts'])
    expect(decision.mode).toBe('full')
    expect(decision.fullReason).toContain('src/storage/store.ts')
  })

  test('rule 2: shared test files and configs give a full run', () => {
    for (const file of ['tests/e2e/fixtures.ts', 'package-lock.json', 'tsconfig.app.json', 'src/features/shell/CalendarApp.tsx']) {
      expect(select([file]).mode).toBe('full')
    }
  })

  test('rule 3: a people file runs the specs using a test id written under src/features/people/', () => {
    const decision = select(['src/features/people/PersonDot.tsx'])
    expect(decision.mode).toBe('some')
    // outfit-picker and attendee-dot (people.spec), outfit-row-${id} by its static prefix (rows.spec).
    expect(decision.specs).toEqual(['tests/e2e/people.spec.ts', 'tests/e2e/rows.spec.ts'])
    expect(decision.reasons['tests/e2e/people.spec.ts']).toContain('src/features/people/PersonDot.tsx')
  })

  test('rule 3: a scenes engine file runs the specs using any test id under src/features/scenes/', () => {
    const decision = select(['src/features/scenes/engine/y.ts'])
    // measure.ts reads festival-bar through a selector: calendar.spec stays out.
    expect(decision.specs).toEqual(['tests/e2e/scenes.spec.ts'])
  })

  test('rule 3: a spec reaching a test id through an imported helper is picked, by helper name', () => {
    const decision = select(['src/features/calendar/FestivalBar.tsx'])
    // onBar calls bars (festival-bar); scroller reads data-calendar-scroller; storedData reads no test id.
    expect(decision.specs).toEqual(['tests/e2e/calendar.spec.ts', 'tests/e2e/drag.spec.ts', 'tests/e2e/scroll.spec.ts'])
    expect(decision.reasons['tests/e2e/drag.spec.ts']).toContain('festival-bar')
    expect(decision.specs).not.toContain('tests/e2e/stored.spec.ts')
  })

  test('rule 3: a feature file drawn by another feature runs that feature\'s specs too, shell left out', () => {
    // Shared.tsx reaches calendar/Grid.tsx through people/ViaShared.tsx.
    const decision = select(['src/features/people/Shared.tsx'])
    expect(decision.specs).toEqual([
      'tests/e2e/calendar.spec.ts',
      'tests/e2e/drag.spec.ts',
      'tests/e2e/people.spec.ts',
      'tests/e2e/rows.spec.ts',
      'tests/e2e/scroll.spec.ts',
    ])
    expect(decision.reasons['tests/e2e/scroll.spec.ts']).toContain('src/features/calendar/Grid.tsx')
    // PersonDot is imported only by shell: its own folder, no full run.
    expect(select(['src/features/people/PersonDot.tsx']).mode).toBe('some')
  })

  test('rule 4: a domain importer whose feature has no linked spec gives a full run', () => {
    const decision = select(['src/domain/both.ts'])
    expect(decision.mode).toBe('full')
    expect(decision.fullReason).toContain('src/features/sync/Quiet.tsx')
  })

  test('rule 4: a domain file runs the specs of the features importing it, plus the specs importing it', () => {
    const decision = select(['src/domain/outfit.ts'])
    expect(decision.mode).toBe('some')
    expect(decision.specs).toEqual(['tests/e2e/people.spec.ts', 'tests/e2e/rows.spec.ts', 'tests/e2e/scenes.spec.ts'])
    expect(decision.reasons['tests/e2e/scenes.spec.ts']).toMatch(/imports/)
  })

  test('rule 4: a domain file reached through another domain file follows to its feature', () => {
    expect(select(['src/domain/inner.ts']).specs).toEqual(['tests/e2e/people.spec.ts', 'tests/e2e/rows.spec.ts'])
  })

  test('rule 4: a domain file imported by the store gives a full run', () => {
    const decision = select(['src/domain/z.ts'])
    expect(decision.mode).toBe('full')
    expect(decision.fullReason).toContain('src/storage/store.ts')
  })

  test('rule 4: a domain file imported by a shared test module runs the specs using that module', () => {
    const decision = select(['src/domain/palette.ts'])
    expect(decision.specs).toEqual(['tests/e2e/rows.spec.ts'])
    expect(decision.reasons['tests/e2e/rows.spec.ts']).toMatch(/imports src\/domain\/palette\.ts/)
    // fixtures.ts reaches every spec that imports it.
    expect(select(['src/domain/types.ts']).specs).toEqual(['tests/e2e/calendar.spec.ts', 'tests/e2e/people.spec.ts'])
  })

  test('rule 5: a src file with no linked spec gives a full run with its reason', () => {
    for (const file of ['src/features/sync/Quiet.tsx', 'src/domain/lonely.ts', 'src/vite-env.d.ts']) {
      const decision = select([file])
      expect(decision.mode).toBe('full')
      expect(decision.fullReason).toContain(file)
    }
  })

  test('rule 6: docs only run no e2e', () => {
    const decision = select(['book/src/x.md', 'specs/018-quick-tests/plan.md', 'README.md', '.agents/skills/a/SKILL.md'])
    expect(decision).toEqual({ mode: 'none', specs: [], reasons: {} })
  })

  test('unit tests and scripts run no e2e', () => {
    expect(select(['tests/unit/quick-select.test.ts', 'scripts/quick-select.mjs']).mode).toBe('none')
  })

  test('an unknown path outside the docs gives a full run', () => {
    expect(select(['public/icons/icon.svg']).mode).toBe('full')
  })

  test('a deleted file does not crash: a deleted spec runs nothing, a deleted feature file runs its folder', () => {
    expect(select(['tests/e2e/gone.spec.ts']).mode).toBe('none')
    expect(select(['src/features/people/Gone.tsx']).specs).toEqual(['tests/e2e/people.spec.ts', 'tests/e2e/rows.spec.ts'])
    expect(select(['src/domain/gone.ts']).mode).toBe('full')
  })

  test('an empty change runs nothing', () => {
    expect(select([]).mode).toBe('none')
  })

  // Given a full e2e decision (here package.json changed)
  // When the unit step is chosen
  // Then the whole unit suite runs, not only the tests related to the changed files
  test('unit step: a full run runs every unit test', () => {
    expect(unitArgs({ changed: ['package.json'], mode: 'full', exists: () => true })).toEqual(['vitest', 'run'])
  })

  // Given a changed spec or feature file, which the link guard reads with fs and not by import
  // When the unit step is chosen
  // Then the guard joins the related run, and a deleted path is left out
  test('unit step: a spec or feature change adds the e2e link guard, deleted paths skipped', () => {
    const exists = (file: string) => !file.includes('Gone')
    expect(unitArgs({ changed: ['tests/e2e/new.spec.ts'], mode: 'some', exists })).toEqual(
      ['vitest', 'related', '--run', '--passWithNoTests', 'tests/e2e/new.spec.ts', 'tests/unit/e2e-links.test.ts'],
    )
    expect(unitArgs({ changed: ['src/features/people/Gone.tsx', 'src/domain/dates.ts'], mode: 'some', exists })).toEqual(
      ['vitest', 'related', '--run', '--passWithNoTests', 'src/domain/dates.ts', 'tests/unit/e2e-links.test.ts'],
    )
  })

  // Given only docs, or only a non-code file outside specs and features
  // When the unit step is chosen
  // Then no unit test runs
  test('unit step: no code change runs no unit test', () => {
    expect(unitArgs({ changed: ['book/src/x.md'], mode: 'none', exists: () => true })).toBeNull()
    expect(unitArgs({ changed: ['src/domain/dates.ts'], mode: 'some', exists: () => true })).toEqual(
      ['vitest', 'related', '--run', '--passWithNoTests', 'src/domain/dates.ts'],
    )
  })
})
