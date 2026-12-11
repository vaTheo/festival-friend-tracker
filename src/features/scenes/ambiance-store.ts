// Viewer ambiance overrides (006 R13, FR-026): page memory only, never stored nor synced, gone on
// reload. A festival shows `override ?? ambianceFor(festival, today)`; the calendar overlay and the
// card both read it from here.
import { useSyncExternalStore } from 'react'
import { ambianceFor, type Ambiance } from '@/domain/ambiance'
import { toIsoDate } from '@/domain/dates'
import type { Festival } from '@/domain/types'

type Dated = Pick<Festival, 'id' | 'startDate' | 'endDate'>

const overrides = new Map<string, Ambiance>()
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((listener) => listener())

/** Calls `listener` after each change; returns the unsubscribe. */
export function subscribeAmbiance(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Sets the override of a festival; null goes back to its dates. A no-op write tells nobody. */
export function setAmbianceOverride(festivalId: string, ambiance: Ambiance | null): void {
  if (ambiance === null ? !overrides.delete(festivalId) : overrides.get(festivalId) === ambiance) return
  if (ambiance !== null) overrides.set(festivalId, ambiance)
  emit()
}

/** Forgets every override (tests; a reload does the same). */
export function resetAmbianceOverrides(): void {
  if (overrides.size === 0) return
  overrides.clear()
  emit()
}

/** The ambiance a festival shows on `today`: the viewer's override, else its dates'. */
export function ambianceOf(festival: Dated, today: string): Ambiance {
  return overrides.get(festival.id) ?? ambianceFor(festival, today)
}

const nothing = (): undefined => undefined

/** Re-renders on a change of this festival's override; today is read per render (a card open past midnight). */
export function useAmbiance(festival: Dated): Ambiance {
  const override = useSyncExternalStore(subscribeAmbiance, () => overrides.get(festival.id), nothing)
  return override ?? ambianceFor(festival, toIsoDate(new Date()))
}
