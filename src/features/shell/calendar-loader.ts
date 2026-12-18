// The calendar screen's chunk, fetched once (split from the code gate). main.tsx awaits it before the first render
// when the gate is already open, so a joined device or a local-only build renders exactly as before.
import type CalendarApp from './CalendarApp'

type CalendarScreen = typeof CalendarApp

let loaded: CalendarScreen | null = null
let loading: Promise<CalendarScreen> | null = null

/** The calendar screen if its chunk is already here, else null. */
export function loadedCalendar(): CalendarScreen | null {
  return loaded
}

export function loadCalendar(): Promise<CalendarScreen> {
  loading ??= import('./CalendarApp').then(
    (module) => (loaded = module.default),
    (reason: unknown) => {
      // A failed fetch (offline, new deploy) must not stick: the next call tries again.
      loading = null
      throw reason
    },
  )
  return loading
}
