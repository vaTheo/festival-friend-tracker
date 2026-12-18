// Viewer ambiance overrides (006 R13, FR-026): page memory only, never stored nor synced, gone on
// reload. A festival shows `override ?? ambianceFor(festival, today)`; the calendar overlay and the
// card both read it, and today, from here, and wake on its one midnight timer (FR-023).
import { useSyncExternalStore } from 'react'
import { ambianceFor, type Ambiance } from '@/domain/ambiance'
import { toIsoDate } from '@/domain/dates'
import type { Festival } from '@/domain/types'

type Dated = Pick<Festival, 'id' | 'startDate' | 'endDate'>

// Not pruned on a festival delete: ids are never reused, and the map holds at most one entry per
// festival switched during this page's life.
const overrides = new Map<string, Ambiance>()
const listeners = new Set<() => void>()
let midnight = 0

const emit = () => listeners.forEach((listener) => listener())

/** Milliseconds from `now` to the next local midnight, when ambiances and cast segments can change. */
function msToMidnight(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()
}

function armMidnight(): void {
  midnight = window.setTimeout(() => {
    armMidnight()
    emit()
  }, msToMidnight(new Date()))
}

/** Today's local date, the one every ambiance of the page is computed on. */
export function currentDay(): string {
  return toIsoDate(new Date())
}

/** Calls `listener` after each change and at each local midnight; returns the unsubscribe. */
export function subscribeAmbiance(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) armMidnight()
  return () => {
    if (listeners.delete(listener) && listeners.size === 0) clearTimeout(midnight)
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

/** Re-renders on a change of this festival's override and at midnight. */
export function useAmbiance(festival: Dated): Ambiance {
  return useSyncExternalStore(subscribeAmbiance, () => ambianceOf(festival, currentDay()))
}
