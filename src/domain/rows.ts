// Week row height of the full-page calendar (research.md R1): 4 weeks (3 on phone) fill the
// space, within limits; past a limit the number of visible weeks changes instead.

export const MIN_ROW = 72
export const MIN_ROW_PHONE = 64
export const MAX_ROW = 160
// Phone rows may grow taller: 3 rows fill 375×812 (research R16).
export const MAX_ROW_PHONE = 240
const TARGET_WEEKS = 4
const TARGET_WEEKS_PHONE = 3

/** Row height in px for `available` px of week rows (weekday header excluded). */
export function computeRowHeight(available: number, isPhone: boolean): number {
  const min = isPhone ? MIN_ROW_PHONE : MIN_ROW
  const max = isPhone ? MAX_ROW_PHONE : MAX_ROW
  return Math.min(max, Math.max(min, available / (isPhone ? TARGET_WEEKS_PHONE : TARGET_WEEKS)))
}

/** How many weeks fit, possibly fractional (a partly visible last row). */
export function visibleWeeks(available: number, rowHeight: number): number {
  return available / rowHeight
}
