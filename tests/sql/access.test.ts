// T008: the public role reaches nothing but fft_check / fft_pull / fft_push (FR-022–FR-024).
import { readdirSync, readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { freshDatabase, type FreshDatabase } from './db.ts'
import { ANY_IP, CODE, check, join, pull, setCode } from './fft.ts'

// One real column per table, so an update reaches the permission check.
const COLUMNS: Record<string, string> = {
  groups: 'code_hash',
  festivals: 'data',
  people: 'data',
  attendance: 'coming',
  device_tokens: 'last_used_at',
  check_failures: 'failures',
  check_brake: 'failures',
}
const TABLES = Object.keys(COLUMNS)
// regprocedure spelling: no space after commas.
const PUBLIC_FUNCTIONS = ['fft_check(text)', 'fft_pull(text,text)', 'fft_push(text,jsonb)']

let db: FreshDatabase

beforeAll(async () => {
  db = await freshDatabase()
})

afterAll(async () => {
  await db?.drop()
})

beforeEach(async () => {
  await db.client.query(`truncate ${TABLES.map((t) => `public.${t}`).join(', ')} cascade`)
})

async function anonError(sql: string): Promise<string | undefined> {
  return db
    .asAnon(db.client, ANY_IP, (client) => client.query(sql))
    .then(() => undefined)
    .catch((error: { code?: string }) => error.code)
}

describe.each(TABLES)('table %s as anon', (table) => {
  // Given the migrated database with Supabase's default grants
  // When anon selects, inserts, updates or deletes directly
  // Then every statement fails with a permission error (42501)
  test('direct select, insert, update and delete are denied', async () => {
    expect(await anonError(`select * from public.${table}`)).toBe('42501')
    expect(await anonError(`insert into public.${table} default values`)).toBe('42501')
    expect(await anonError(`update public.${table} set ${COLUMNS[table]} = ${COLUMNS[table]}`)).toBe('42501')
    expect(await anonError(`delete from public.${table}`)).toBe('42501')
  })
})

// Given the migrated database
// When the privileges of anon on the fft functions are read
// Then only fft_check, fft_pull and fft_push are executable, never fft_set_code nor a helper
async function functionPrivileges() {
  const { rows } = await db.client.query<{ signature: string; anon: boolean; authenticated: boolean }>(`
    select p.oid::regprocedure::text as signature,
           has_function_privilege('anon', p.oid, 'execute') as anon,
           has_function_privilege('authenticated', p.oid, 'execute') as authenticated
    from pg_proc p where p.pronamespace = 'public'::regnamespace`)
  return rows
}

function anonExecutable(rows: { signature: string; anon: boolean }[]): string[] {
  return rows.filter((r) => r.anon).map((r) => r.signature.replace(/^public\./, '')).sort()
}

test('anon executes exactly the three public functions', async () => {
  const rows = await functionPrivileges()
  expect(anonExecutable(rows)).toEqual([...PUBLIC_FUNCTIONS].sort())
  expect(rows.filter((r) => r.authenticated)).toEqual([])
  expect(rows.map((r) => r.signature)).toContain('fft_set_code(text)')
})

// Given anon
// When it calls fft_set_code
// Then the call is denied
test('anon cannot run fft_set_code', async () => {
  expect(await anonError("select public.fft_set_code('12345678')")).toBe('42501')
})

// Given the owner in the SQL editor
// When the code has 7 characters, then 8
// Then the first raises and the second stores a bcrypt hash that is not the code
test('fft_set_code requires 8 characters and stores a bcrypt hash', async () => {
  await expect(setCode(db, '1234567')).rejects.toThrow(/at least 8 characters/)
  await expect(setCode(db, '   1234567   ')).rejects.toThrow(/at least 8 characters/)
  await setCode(db, '12345678')
  const { rows } = await db.client.query<{ code_hash: string }>('select code_hash from public.groups')
  expect(rows).toHaveLength(1)
  expect(rows[0].code_hash).not.toContain('12345678')
  expect(rows[0].code_hash.startsWith('$2')).toBe(true)
})

// Given a code set with spaces around it
// When a friend types it without the spaces, and with other spaces
// Then both checks succeed
test('spaces around the code are trimmed', async () => {
  await setCode(db, `  ${CODE} `)
  expect((await check(db, ANY_IP, CODE)).status).toBe('ok')
  expect((await check(db, ANY_IP, ` ${CODE}  `)).status).toBe('ok')
})

// Given a device that joined with the first code
// When the owner sets a new code
// Then every token row is deleted, the old token is rejected and the group keeps a single row
test('a new code revokes every device token', async () => {
  const token = await join(db)
  expect((await pull(db, token, null)).status).toBe('ok')
  await setCode(db, 'nouveau-code-2027')
  const { rows } = await db.client.query('select * from public.device_tokens')
  expect(rows).toEqual([])
  expect(await pull(db, token, null)).toEqual({ status: 'rejected' })
  const groups = await db.client.query('select * from public.groups')
  expect(groups.rows).toHaveLength(1)
})

// Given the migrated database
// When the row security flags and policies are read
// Then RLS is on for every table and there is no policy at all
test('RLS is enabled on every table with zero policies', async () => {
  const { rows } = await db.client.query<{ relname: string; relrowsecurity: boolean }>(
    "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'",
  )
  expect(rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort())
  expect(rows.every((r) => r.relrowsecurity)).toBe(true)
  const policies = await db.client.query("select * from pg_policies where schemaname = 'public'")
  expect(policies.rows).toEqual([])
})

// Given a group with a code and a joined device (owner guide, step 2: "relancer le fichier ne casse rien")
// When the owner runs the whole migration file a second time
// Then it succeeds, the code and the device token still work, and anon still has no direct access
// nor any function beyond the three (an overload left by an earlier version of the file is dropped)
test('running the migration a second time keeps the code, the tokens and the access rules', async () => {
  const token = await join(db)
  // fft_locked(timestamptz) shipped before batch 8 moved to (timestamptz, timestamptz); new functions are PUBLIC.
  await db.client.query(`create function public.fft_locked(p_until timestamptz) returns jsonb
    language sql stable set search_path = '' as $$ select '{}'::jsonb $$`)
  const dir = new URL('../../supabase/migrations/', import.meta.url)
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) {
    await db.client.query(readFileSync(new URL(name, dir), 'utf8'))
  }
  expect((await pull(db, token, null)).status).toBe('ok')
  expect((await check(db, ANY_IP, CODE)).status).toBe('ok')
  await expect(db.asAnon(db.client, ANY_IP, (c) => c.query('select * from public.groups'))).rejects.toThrow(/permission denied/)
  const rows = await functionPrivileges()
  expect(anonExecutable(rows)).toEqual([...PUBLIC_FUNCTIONS].sort())
  expect(rows.filter((r) => r.authenticated)).toEqual([])
})
