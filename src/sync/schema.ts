// Zod schemas for what sync reads back: the stored `fft:sync` state and the server's answers
// (004 data-model, contracts/supabase-api.md). Pulled `data` is only checked to be an object
// here; `mergePulled` validates it with the stored festival and person schemas.
import { z } from 'zod'
import { withoutAbsentOutfit } from '@/domain/schema'
import type { Outfit } from '@/domain/types'
import type {
  AttendanceKey,
  Change,
  CheckResult,
  FestivalData,
  FestivalKey,
  PersonKey,
  PulledAttendance,
  PulledFestival,
  PulledPerson,
  PullPayload,
  PushResult,
  SyncState,
} from './types'

const iso = z.iso.datetime()
const isObject = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value)
const festivalData = z.custom<FestivalData>(isObject)
// The outfit is only checked to be an object here: `mergePulled` cleans it with the person schema, and a junk
// outfit must never reject a person row (007 contracts/storage.md).
const personData = z
  .object({ name: z.string(), color: z.string(), outfit: z.custom<Outfit>(isObject).optional().catch(undefined) })
  .transform(withoutAbsentOutfit)
const keyWith = <K extends string>(prefix: string) => z.custom<K>((v) => typeof v === 'string' && v.startsWith(prefix))

export const pulledFestivalSchema: z.ZodType<PulledFestival> = z.object({
  id: z.string().min(1),
  updatedAt: iso,
  deleted: z.boolean(),
  data: festivalData.nullable(),
})

export const pulledPersonSchema: z.ZodType<PulledPerson> = z.object({
  id: z.string().min(1),
  updatedAt: iso,
  deleted: z.boolean(),
  data: personData.nullable(),
})

export const pulledAttendanceSchema: z.ZodType<PulledAttendance> = z.object({
  festivalId: z.string().min(1),
  personId: z.string().min(1),
  updatedAt: iso,
  coming: z.boolean(),
  deleted: z.boolean(),
})

export const checkResultSchema: z.ZodType<CheckResult> = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), token: z.string().min(1) }),
  z.object({ status: z.literal('wrong') }),
  z.object({ status: z.literal('locked'), retryAfterS: z.number().nonnegative() }),
])

const rejected = z.object({ status: z.literal('rejected') })

export const pullPayloadSchema: z.ZodType<PullPayload> = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ok'),
    cursor: z.string().nullable(),
    festivals: z.array(pulledFestivalSchema),
    people: z.array(pulledPersonSchema),
    attendance: z.array(pulledAttendanceSchema),
  }),
  rejected,
])

export const pushResultSchema: z.ZodType<PushResult> = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ok'),
    results: z.array(
      z.object({
        key: z.string(),
        accepted: z.boolean(),
        // Festival and person rows share one shape; the result key tells them apart.
        current: z.union([pulledAttendanceSchema, pulledFestivalSchema, pulledPersonSchema]).optional(),
      }),
    ),
  }),
  rejected,
])

const itemChange = { id: z.string().min(1), updatedAt: iso }

export const changeSchema: z.ZodType<Change> = z.union([
  z.object({ kind: z.literal('festival'), key: keyWith<FestivalKey>('festival:'), ...itemChange, deleted: z.literal(false), data: festivalData }),
  z.object({ kind: z.literal('festival'), key: keyWith<FestivalKey>('festival:'), ...itemChange, deleted: z.literal(true) }),
  z.object({ kind: z.literal('person'), key: keyWith<PersonKey>('person:'), ...itemChange, deleted: z.literal(false), data: personData }),
  z.object({ kind: z.literal('person'), key: keyWith<PersonKey>('person:'), ...itemChange, deleted: z.literal(true) }),
  z.object({
    kind: z.literal('attendance'),
    key: keyWith<AttendanceKey>('attendance:'),
    festivalId: z.string().min(1),
    personId: z.string().min(1),
    updatedAt: iso,
    coming: z.boolean(),
  }),
])

/** `fft:sync`; unknown fields are dropped. */
export const syncStateSchema: z.ZodType<SyncState> = z.object({
  version: z.literal(1),
  joined: z.boolean(),
  token: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
  notice: z.literal('code-changed').nullable(),
  cursor: z.string().nullable(),
  queue: z.array(changeSchema),
  lastOutcome: z.enum(['ok', 'offline', 'rejected']).nullable(),
  lastSyncAt: iso.nullable(),
})

export function defaultSyncState(): SyncState {
  return { version: 1, joined: false, token: null, notice: null, cursor: null, queue: [], lastOutcome: null, lastSyncAt: null }
}
