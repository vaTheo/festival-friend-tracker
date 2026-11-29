// SC-004 / SC-009 volume shared by unit tests and Playwright (no Playwright import here).
import type { AppData, Festival, Person } from '../../src/domain/types'

/** `createdAt` / `updatedAt` of every row, equal to the e2e fixtures' `stamp`. */
const stamp = '2027-05-01T10:00:00.000Z'

const bigColors = ['#DC2626', '#EA580C', '#CA8A04', '#65A30D', '#16A34A', '#0D9488', '#0891B2', '#2563EB', '#7C3AED', '#DB2777']

/** SC-004 volume: 50 festivals from mid-May 2027 and 10 people (perf and screenshot 32). */
export function bigData(): AppData {
  const people: Person[] = bigColors.map((color, i) => ({ id: `p${i}`, name: `Personne ${i + 1}`, color, updatedAt: stamp }))
  const festivals: Festival[] = []
  const attendance: AppData['attendance'] = []
  for (let i = 0; i < 50; i++) {
    // One festival starting every 5 days from mid-May 2027, 1 to 4 days long.
    const start = new Date(Date.UTC(2027, 4, 15 + i * 5))
    const end = new Date(start.getTime() + (i % 4) * 86_400_000)
    const iso = (d: Date) => d.toISOString().slice(0, 10)
    festivals.push({
      id: `f${i}`,
      name: `Festival numéro ${i + 1}`,
      startDate: iso(start),
      endDate: iso(end),
      startTime: null,
      endTime: null,
      camping: i % 2 === 0,
      musicStyle: 'Rock',
      volunteering: false,
      eventUrl: null,
      ticketUrl: null,
      notes: '',
      createdAt: stamp,
      updatedAt: stamp,
    })
    for (let p = 0; p < (i % 10) + 1; p++) attendance.push({ festivalId: `f${i}`, personId: `p${p}`, updatedAt: stamp })
  }
  return { version: 2, people, festivals, attendance }
}
