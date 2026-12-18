// Week row height of the full-page calendar: 4 weeks (3 on phone) always fill the space, so a tall
// window gets taller rows and bigger scenes; only below the minimum height do the visible weeks change.

export const MIN_ROW = 72
export const MIN_ROW_PHONE = 64
const TARGET_WEEKS = 4
const TARGET_WEEKS_PHONE = 3

/** Row height in whole px for `available` px of week rows (weekday header excluded); a fractional height broke the scenes. */
export function computeRowHeight(available: number, isPhone: boolean): number {
  const min = isPhone ? MIN_ROW_PHONE : MIN_ROW
  return Math.max(min, Math.floor(available / (isPhone ? TARGET_WEEKS_PHONE : TARGET_WEEKS)))
}
