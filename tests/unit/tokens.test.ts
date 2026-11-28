import { describe, expect, test } from 'vitest'
import css from '@/index.css?raw'
import { CSS_TOKENS } from '@/domain/golden-hour'

const rootBlock = /^:root\s*\{([\s\S]*?)^\}/m.exec(css)?.[1] ?? ''

describe('src/index.css mirrors src/domain/golden-hour.ts', () => {
  // Given Vitest vide les fichiers CSS par défaut
  // When on importe src/index.css?raw
  // Then on reçoit bien la source (vite.config.ts test.css.include la laisse passer)
  test('reads the real stylesheet', () => {
    expect(rootBlock, 'src/index.css?raw came back empty: check test.css.include').not.toBe('')
  })

  // Given chaque jeton listé dans CSS_TOKENS
  // When on lit le bloc :root de src/index.css
  // Then il y est déclaré avec le même hex en majuscules
  test.each(Object.entries(CSS_TOKENS))('%s is %s in :root', (token, hex) => {
    expect(rootBlock).toMatch(new RegExp(`^\\s*${token}:\\s*${hex};`, 'm'))
  })

  // Given une seule palette claire (pas de variante sombre)
  // When on cherche un bloc .dark
  // Then il n'existe plus (la custom-variant dark reste tolérée)
  test('has no .dark block', () => {
    expect(css).not.toMatch(/^\.dark\s*\{/m)
  })

  // Given les rayons et la durée du mandala de R1
  // When on lit le bloc :root
  // Then les valeurs exactes y figurent
  test('declares bar and card radii and the mandala duration', () => {
    expect(rootBlock).toMatch(/--radius-bar:\s*14px;/)
    expect(rootBlock).toMatch(/--radius-card:\s*24px;/)
    expect(rootBlock).toMatch(/--dur-mandala:\s*120s;/)
  })
})
