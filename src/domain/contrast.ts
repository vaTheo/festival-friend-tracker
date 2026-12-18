/** WCAG 2.x contrast helpers used to pick readable text on bar gradients (data-model "Contrast"). */
import { INK, WHITE } from '@/domain/golden-hour'

const AA = 4.5

function channel(value: number): number {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** Red, green and blue bytes of `#rgb` or `#rrggbb` (any alpha suffix is ignored). */
export function rgbOf(hex: string): [number, number, number] {
  const digits = hex.slice(1)
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits.slice(0, 6)
  const n = Number.parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Relative luminance of `#rgb` or `#rrggbb` (any alpha suffix is ignored). */
export function luminance(hex: string): number {
  const [r, g, b] = rgbOf(hex)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Ink if it reaches AA on every stop, else white if it does, else null (the pair is rejected). */
export function pickText(stops: string[]): typeof INK | typeof WHITE | null {
  if (stops.every((s) => contrast(INK, s) >= AA)) return INK
  if (stops.every((s) => contrast(WHITE, s) >= AA)) return WHITE
  return null
}
