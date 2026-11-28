// Week row height of the full-page calendar (research.md R1): 5 weeks fill the
// space, within limits; past a limit the number of visible weeks changes instead.

export const MIN_ROW = 72
export const MIN_ROW_PHONE = 64
export const MAX_ROW = 160
const TARGET_WEEKS = 5

/** Row height in px for `available` px of week rows (weekday header excluded). */
export function computeRowHeight(available: number, isPhone: boolean): number {
  const min = isPhone ? MIN_ROW_PHONE : MIN_ROW
  return Math.min(MAX_ROW, Math.max(min, available / TARGET_WEEKS))
}

/** How many weeks fit, possibly fractional (a partly visible last row). */
export function visibleWeeks(available: number, rowHeight: number): number {
  return available / rowHeight
}
