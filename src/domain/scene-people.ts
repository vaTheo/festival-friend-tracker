/**
 * Cast of a stage and its changes (data-model.md "Cast", "Cast change", research R4): pure, keyed by
 * person id because person colours repeat (12-colour palette, no cap on attendees, FR-004).
 */
import { lookKey, resolveOutfit } from '@/domain/outfit'
import type { AppData, Person } from '@/domain/types'

export interface CastMember {
  personId: string
  /** `Person.color`, whatever the shirt: a topless member keeps it (the dot alone turns white, 009). */
  colour: string
  name: string
  /** Look key of the resolved outfit (007 data-model "Look key"): a new one rebuilds the character. */
  look: string
}

/** The `data-outfits` stage marker (contracts/ui.md "Calendar and card stages"): `<id>=<look>` in cast order. */
export const outfitsMarker = (cast: readonly CastMember[]): string => cast.map((m) => `${m.personId}=${m.look}`).join(' ')

export function castMember(person: Pick<Person, 'id' | 'color' | 'name' | 'outfit'>): CastMember {
  return { personId: person.id, colour: person.color, name: person.name, look: lookKey(resolveOutfit(person)) }
}

/** Scene seconds a leaver stays drawn after the change: it waves and walks off inside it. */
export const FAREWELL_S = 2

export interface PeopleChange {
  /** Person ids before the change, in cast order. */
  previous: readonly string[]
  joined: readonly string[]
  left: readonly string[]
  /** Scene time (s) of the change. */
  at: number
  /** The earlier change still running when this one happened: it finishes, it is never cut. */
  chained: PeopleChange | null
}

export interface PeopleDiff {
  /** Indices in the cast of the people who were not there before the change. */
  newcomers: number[]
  /** For each cast index, its index in `change.previous`, -1 for a newcomer. */
  previousIndex: number[]
  left: string[]
  /** For each leaver, its index in `change.previous` (where it stood in the old layout). */
  leftIndex: number[]
  /** Scene time of the change, -Infinity without change (everything long settled). */
  at: number
}

/** Attendees of `festivalId` in attendance order; rows pointing to a missing person are skipped. */
export function castOf(data: Pick<AppData, 'people' | 'attendance'>, festivalId: string): CastMember[] {
  const byId = new Map(data.people.map((p) => [p.id, p]))
  return data.attendance.flatMap((a) => {
    const person = a.festivalId === festivalId ? byId.get(a.personId) : undefined
    return person ? [castMember(person)] : []
  })
}

/** The earlier change if its farewell is still running at `at`, with its own chain pruned the same way. */
function stillRunning(change: PeopleChange | null, at: number): PeopleChange | null {
  if (!change || at - change.at >= FAREWELL_S) return null
  return { ...change, chained: stillRunning(change.chained, at) }
}

/**
 * The change from `previous` to `next` at `at`. Returns null when nobody joined or left and no
 * earlier change is still running; a change during a running one chains it so nothing is cut.
 */
export function peopleChange(
  previous: readonly string[],
  next: readonly string[],
  at: number,
  running: PeopleChange | null = null,
): PeopleChange | null {
  const joined = next.filter((id) => !previous.includes(id))
  const left = previous.filter((id) => !next.includes(id))
  const chained = stillRunning(running, at)
  if (joined.length === 0 && left.length === 0) return chained
  return { previous: previous.slice(), joined, left, at, chained }
}

export function peopleDiff(cast: readonly string[], change: PeopleChange | null): PeopleDiff {
  if (!change) return { newcomers: [], previousIndex: cast.map((_, i) => i), left: [], leftIndex: [], at: -Infinity }
  const previousIndex = cast.map((id) => change.previous.indexOf(id))
  const left = change.previous.filter((id) => !cast.includes(id))
  return {
    newcomers: previousIndex.flatMap((p, i) => (p < 0 ? [i] : [])),
    previousIndex,
    left,
    leftIndex: left.map((id) => change.previous.indexOf(id)),
    at: change.at,
  }
}

/** Seconds since the change (Infinity without one), for walk-in and goodbye timelines. */
export function sinceChange(change: PeopleChange | null, time: number): number {
  return change ? time - change.at : Infinity
}

/** Progress 0..1 of a `duration`-long move that started at the change (walk-in); 1 without change. */
export function changeProgress(change: PeopleChange | null, time: number, duration: number): number {
  return change ? Math.min(1, Math.max(0, (time - change.at) / duration)) : 1
}

/** True while a change still needs the stage alive: its leavers are drawn until `at + FAREWELL_S`. */
export function farewellRunning(change: PeopleChange | null, time: number): boolean {
  return change !== null && time - change.at < FAREWELL_S
}
