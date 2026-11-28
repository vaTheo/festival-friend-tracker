// Jump of a just-added attendee's character (003 R14): the pure attendance diff and the hand-off
// from the stages hook to the lazy engine. No React and no DOM, so the engine chunk can import it.
import type { SceneSpec } from '@/domain/scene-spec'
import type { Attendance, Festival, Person } from '@/domain/types'

/**
 * A joyful jump asked of characters of one spec (indexes into `spec.characters`). The scene builder
 * calls `onStart` on the first animated frame and `onEnd` when it lands or is disposed mid-jump;
 * never in still mode, and dropped when no animated frame comes before `before` (performance.now ms).
 */
export interface JumpRequest {
  characters: number[]
  before: number
  onStart(): void
  onEnd(): void
}

// A jump not started by then (still mode, hidden tab, governor step) would surprise later.
export const JUMP_WINDOW_MS = 1500

// Rides on the spec object passed through `setStages`: an attendee change always yields a new spec
// (its colours are in the cache key), so the builder of that new scene takes the jump exactly once.
const pending = new WeakMap<SceneSpec, JumpRequest>()

export function requestJump(spec: SceneSpec, request: JumpRequest) {
  pending.set(spec, request)
}

/** The jump waiting for the scene built from `spec`, removed so a rebuild never replays it. */
export function takeJump(spec: SceneSpec): JumpRequest | undefined {
  const request = pending.get(spec)
  pending.delete(spec)
  return request
}

interface AttendanceState {
  festivals: Festival[]
  attendance: Attendance[]
}

const pairsOf = (attendance: Attendance[]) => new Set(attendance.map((a) => `${a.festivalId}|${a.personId}`))

/** Festival id → people who became attendees of a festival that already existed `before`. */
export function addedAttendees(before: AttendanceState, after: AttendanceState): Map<string, Set<string>> {
  const known = pairsOf(before.attendance)
  // A festival created with its attendees rises as a sun instead; its scene does not jump.
  const existed = new Set(before.festivals.map((f) => f.id))
  const added = new Map<string, Set<string>>()
  for (const { festivalId, personId } of after.attendance) {
    if (!existed.has(festivalId) || known.has(`${festivalId}|${personId}`)) continue
    added.set(festivalId, (added.get(festivalId) ?? new Set()).add(personId))
  }
  return added
}

/** Indexes of `spec.characters` wearing the colour of one of the `added` attendees of `festivalId`. */
export function jumpingCharacters(
  spec: SceneSpec,
  people: Person[],
  attendance: Attendance[],
  festivalId: string,
  added: ReadonlySet<string>,
): number[] {
  // `CharacterSpec.attendee` indexes the festival's attendees in people order (attendeeColors).
  const order = people.filter((p) => attendance.some((a) => a.festivalId === festivalId && a.personId === p.id))
  return spec.characters.flatMap((c, i) => {
    const person = c.attendee === null ? undefined : order[c.attendee]
    return person && added.has(person.id) ? [i] : []
  })
}
