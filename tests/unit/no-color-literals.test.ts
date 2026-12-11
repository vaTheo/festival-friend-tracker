import { describe, expect, test } from 'vitest'

// Constitution V v2.0.1: UI code takes colours from tokens or src/domain/golden-hour.ts only.
const sources: Record<string, string> = {
  ...import.meta.glob<string>('/src/features/**/*.{ts,tsx}', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob<string>('/src/App.tsx', { query: '?raw', import: 'default', eager: true }),
}

const COLOR_LITERAL = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?)\(/gi

function colorLiterals(file: string, source: string): string[] {
  return source
    .split('\n')
    .flatMap((line, i) => [...line.matchAll(COLOR_LITERAL)].map((m) => `${file}:${i + 1}: ${m[0]}`))
}

describe('no colour literal in src/features and src/App.tsx', () => {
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

  // Given tous les fichiers UI de src/features et src/App.tsx
  // When on y cherche des couleurs écrites en dur
  // Then aucun n'en contient
  test('UI files hold no colour literal', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(10)
    expect(Object.entries(sources).flatMap(([file, source]) => colorLiterals(file, source))).toEqual([])
  })
})
