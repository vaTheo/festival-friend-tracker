import { describe, expect, test } from 'vitest'
import { colorLiterals } from '../support/source-scan'

// Constitution V v2.0.1: UI code takes colours from tokens or src/domain/golden-hour.ts only.
// shadcn/ui output under src/components/ui/ is generated and kept as the CLI writes it.
const sources: Record<string, string> = import.meta.glob<string>(
  ['/src/features/**/*.{ts,tsx}', '/src/App.tsx', '/src/lib/**/*.{ts,tsx}', '/src/components/**/*.{ts,tsx}', '!/src/components/ui/**'],
  { query: '?raw', import: 'default', eager: true },
)

describe('no colour literal in src/features, src/App.tsx, src/lib and src/components outside ui/', () => {
  // Given une ligne avec chaque forme de littéral interdit
  // When le détecteur la lit
  // Then il signale chacune avec le fichier et la ligne
  test('the detector catches every literal form', () => {
    const sample = "a\nstyle={{ color: '#abc', b: '#A1B2C3', c: '#a1b2c3d4', d: 'rgb(1,2,3)', e: 'rgba(0,0,0,.1)', f: 'hsl(1 2% 3%)', g: 0xFF5A1F }}"
    expect(colorLiterals('x.tsx', sample)).toEqual([
      'x.tsx:2: #abc',
      'x.tsx:2: #A1B2C3',
      'x.tsx:2: #a1b2c3d4',
      'x.tsx:2: rgb(',
      'x.tsx:2: rgba(',
      'x.tsx:2: hsl(',
      'x.tsx:2: 0xFF5A1F',
    ])
  })

  // Given tous les fichiers UI de src/features, src/App.tsx, src/lib et src/components hors ui/
  // When on y cherche des couleurs écrites en dur
  // Then aucun n'en contient
  test('UI files hold no colour literal', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(10)
    expect(Object.entries(sources).flatMap(([file, source]) => colorLiterals(file, source))).toEqual([])
  })
})
