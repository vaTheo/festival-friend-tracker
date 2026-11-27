/** Dot size and gap on line 2 of a festival bar, in px (Tailwind size-2 and gap-0.5). */
export const DOT_PX = 8
export const DOT_GAP_PX = 2
/** Upper bound for one character of the "+N" count at 9 px. */
const CHAR_PX = 6

/**
 * How many dots to draw in `width` px for `count` people. When they don't all
 * fit, room is kept for the "+N" count after the dots.
 */
export function visibleDotCount(width: number, count: number): number {
  const step = DOT_PX + DOT_GAP_PX
  if (count * step - DOT_GAP_PX <= width) return count
  const label = (1 + String(count).length) * CHAR_PX
  return Math.max(0, Math.min(count, Math.floor((width - label) / step)))
}
