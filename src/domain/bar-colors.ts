/**
 * Wristband colours of a festival bar (data-model.md "BarColors"): a gradient pair picked by the
 * festival id, so a festival keeps its look everywhere (SC-006), with AA-readable text (SC-002).
 */
import {
  BERRY,
  BLUSH,
  CORAL,
  INK,
  MAGENTA,
  MANGO,
  SUN,
  TANGERINE,
  TERRACOTTA_DEEP,
  WHITE,
} from '@/domain/golden-hour'
import { fnv1a } from '@/domain/seed'

export interface BarColors {
  from: string
  to: string
  text: typeof INK | typeof WHITE
}

// TERRACOTTA is never a stop: it fails 4.5:1 with both text colours (tests/unit/bar-colors.test.ts).
export const BAR_PAIRS: ReadonlyArray<readonly [string, string]> = [
  [SUN, TANGERINE],
  [SUN, CORAL],
  [SUN, BLUSH],
  [TANGERINE, BLUSH],
  [TANGERINE, MANGO],
  [CORAL, BLUSH],
  [CORAL, MANGO],
  [BLUSH, MANGO],
  [MAGENTA, BERRY],
  [BERRY, TERRACOTTA_DEEP],
]

// Text is fixed per pair rather than computed at render; the unit test pins it to pickText.
const DARK_FROM = 8

export function barColors(festivalId: string): BarColors {
  const index = fnv1a(festivalId) % BAR_PAIRS.length
  const [from, to] = BAR_PAIRS[index]
  return { from, to, text: index >= DARK_FROM ? WHITE : INK }
}
