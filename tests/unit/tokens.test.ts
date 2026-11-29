import { describe, expect, test } from 'vitest'
import css from '@/index.css?raw'
import { CSS_TOKENS, OLIVE, OLIVE_DEEP } from '@/domain/golden-hour'

const rootBlock = /^:root\s*\{([\s\S]*?)^\}/m.exec(css)?.[1] ?? ''
const reducedRoot = /prefers-reduced-motion:\s*reduce\)\s*\{\s*:root\s*\{([\s\S]*?)\}/.exec(css)?.[1] ?? ''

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

  // Given les durées des micro-animations de R14 (rayons, toast, icône : 700 ms ; balayage : 400 ms)
  // When on lit le bloc :root puis celui de prefers-reduced-motion
  // Then elles valent 700ms et 400ms, et tombent à 0.01ms en mouvement réduit
  test.each([
    ['--dur-glow', '700ms'],
    ['--dur-sweep', '400ms'],
  ])('%s is %s and collapses under reduced motion', (token, value) => {
    expect(rootBlock).toMatch(new RegExp(`^\\s*${token}:\\s*${value};`, 'm'))
    expect(reducedRoot).toMatch(new RegExp(`^\\s*${token}:\\s*0\\.01ms;`, 'm'))
  })

  // Given les verts olive de la prairie, des buissons et des arbres de la scène rivière (T089)
  // When on lit le bloc :root et le miroir TypeScript
  // Then --olive et --olive-deep y figurent avec le même hex que OLIVE et OLIVE_DEEP
  test.each([
    ['--olive', OLIVE],
    ['--olive-deep', OLIVE_DEEP],
  ])('declares the river green %s', (token, hex) => {
    expect(hex).toMatch(/^#[0-9A-F]{6}$/)
    expect(CSS_TOKENS[token]).toBe(hex)
    expect(rootBlock).toMatch(new RegExp(`^\\s*${token}:\\s*${hex};`, 'm'))
  })
})
