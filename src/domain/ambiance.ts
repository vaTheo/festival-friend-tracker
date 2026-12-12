// Scene ambiance derived from today's date (FR-023); ISO dates compare as strings, no time zone.
import type { Festival, IsoDate } from '@/domain/types'

export type Ambiance = 'before' | 'during' | 'after'

export function ambianceFor(
  festival: Pick<Festival, 'startDate' | 'endDate'>,
  today: IsoDate,
): Ambiance {
  if (today < festival.startDate) return 'before'
  return today > festival.endDate ? 'after' : 'during'
}
