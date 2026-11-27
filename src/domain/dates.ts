// Dates are plain `YYYY-MM-DD` strings (no time zone, research.md R9).
// Arithmetic goes through UTC midnight so daylight-saving never shifts a day.
import type { IsoDate, TimeOfDay } from './types'

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const DISPLAY_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
const DAY_MS = 86_400_000

const pad = (n: number) => String(n).padStart(2, '0')

function isRealDate(y: number, m: number, d: number): boolean {
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

function toUtcMs(iso: IsoDate): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function fromUtcMs(ms: number): IsoDate {
  const date = new Date(ms)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

/** True for a real calendar date written `YYYY-MM-DD`. */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value)
  return !!match && isRealDate(Number(match[1]), Number(match[2]), Number(match[3]))
}

/** The local calendar day of a Date, as `YYYY-MM-DD`. */
export function toIsoDate(date: Date): IsoDate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(iso) + days * DAY_MS)
}

/** Number of days from start to end, both included. */
export function dayCount(start: IsoDate, end: IsoDate): number {
  return Math.round((toUtcMs(end) - toUtcMs(start)) / DAY_MS) + 1
}

/** Monday of the week containing the date. */
export function startOfWeek(iso: IsoDate): IsoDate {
  const weekday = new Date(toUtcMs(iso)).getUTCDay() // 0 = Sunday
  return addDays(iso, -((weekday + 6) % 7))
}

/** `2027-06-18` → `18/06/2027`. */
export function isoToDisplay(iso: IsoDate): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** `18/06/2027` → `2027-06-18`; null when unreadable or not a real date. */
export function displayToIso(text: string): IsoDate | null {
  const match = DISPLAY_DATE.exec(text.trim())
  if (!match) return null
  const [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])]
  return isRealDate(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null
}

/** `14:00` → `14h00`. */
function formatTime(time: TimeOfDay): string {
  return time.replace(':', 'h')
}

interface DateRange {
  startDate: IsoDate
  endDate: IsoDate
  startTime?: TimeOfDay | null
  endTime?: TimeOfDay | null
}

/**
 * Card label: "du 18/06/2027 à 14h00 au 21/06/2027", or for one day
 * "le 18/06/2027 de 14h00 à 23h00". Times appear only when set.
 */
export function formatDateRange({ startDate, endDate, startTime, endTime }: DateRange): string {
  const start = isoToDisplay(startDate)
  if (startDate === endDate) {
    if (startTime && endTime) return `le ${start} de ${formatTime(startTime)} à ${formatTime(endTime)}`
    if (startTime) return `le ${start} à ${formatTime(startTime)}`
    if (endTime) return `le ${start} jusqu'à ${formatTime(endTime)}`
    return `le ${start}`
  }
  const from = startTime ? `${start} à ${formatTime(startTime)}` : start
  const end = isoToDisplay(endDate)
  const to = endTime ? `${end} à ${formatTime(endTime)}` : end
  return `du ${from} au ${to}`
}
