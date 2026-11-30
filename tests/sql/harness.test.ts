// Smoke test of the SQL harness: the throwaway Postgres runs and looks like Supabase's base.
import { afterAll, beforeAll, expect, test } from 'vitest'
import { freshDatabase, type FreshDatabase } from './db.ts'

let db: FreshDatabase

beforeAll(async () => {
  db = await freshDatabase()
})

afterAll(async () => {
  await db?.drop()
})

test('connects to the throwaway database', async () => {
  const { rows } = await db.client.query<{ v: string }>('select current_setting($1) as v', ['server_version_num'])
  expect(Number(rows[0].v)).toBeGreaterThanOrEqual(170000)
})

test('role anon exists', async () => {
  const { rows } = await db.client.query('select 1 from pg_roles where rolname = $1', ['anon'])
  expect(rows).toHaveLength(1)
})

test('schema extensions exists', async () => {
  const { rows } = await db.client.query('select 1 from pg_namespace where nspname = $1', ['extensions'])
  expect(rows).toHaveLength(1)
})

test('asAnon runs as anon with the request headers, then resets the role', async () => {
  const seen = await db.asAnon(db.client, '203.0.113.7', async (client) => {
    const { rows } = await client.query<{ role: string; ip: string }>(
      "select current_user as role, current_setting('request.headers', true)::json->>'x-forwarded-for' as ip",
    )
    return rows[0]
  })
  expect(seen).toEqual({ role: 'anon', ip: '203.0.113.7' })
  const { rows } = await db.client.query<{ role: string }>('select current_user as role')
  expect(rows[0].role).toBe('postgres')
})
