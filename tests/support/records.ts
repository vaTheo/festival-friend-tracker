// Stamps and the festival builder shared by the store and sync unit tests.
import type { Festival } from '@/domain/types'

/** Stamp of every person and row already stored. */
export const OLD = '2027-05-01T10:00:00.000Z'

/** Clock of the change under test. */
export const NOW = '2027-06-01T08:00:00.000Z'

/** A festival named after its id, every optional field empty and stamped `OLD`, then `fields`. */
export const festival = (id: string, fields: Partial<Festival> = {}): Festival => ({
  id,
  name: id,
  startDate: '2027-06-18',
  endDate: '2027-06-21',
  startTime: null,
  endTime: null,
  camping: false,
  musicStyle: '',
  volunteering: false,
  eventUrl: null,
  ticketUrl: null,
  notes: '',
  createdAt: OLD,
  updatedAt: OLD,
  ...fields,
})
