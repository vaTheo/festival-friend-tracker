/** Calendar date without time zone, `YYYY-MM-DD`. */
export type IsoDate = string
/** Local time of day, `HH:mm`. */
export type TimeOfDay = string

export interface Festival {
  id: string
  name: string
  startDate: IsoDate
  endDate: IsoDate
  startTime: TimeOfDay | null
  endTime: TimeOfDay | null
  camping: boolean
  musicStyle: string
  volunteering: boolean
  eventUrl: string | null
  ticketUrl: string | null
  notes: string
  /** ISO timestamp. */
  createdAt: string
  /** ISO timestamp. */
  updatedAt: string
}

export interface Person {
  id: string
  name: string
  /** `#RRGGBB`. */
  color: string
  /** ISO timestamp of the last local change (version 2), the item's "latest save" time for sync. */
  updatedAt: string
}

export interface Attendance {
  festivalId: string
  personId: string
  /** ISO timestamp of when the pair was created (version 2). */
  updatedAt: string
}

export const DATA_VERSION = 2

export interface AppData {
  version: number
  festivals: Festival[]
  people: Person[]
  attendance: Attendance[]
}
