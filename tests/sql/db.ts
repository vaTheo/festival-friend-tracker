// Per-file databases on the fft-sql-test container: bootstrap + every migration, in name order.
import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { PORT } from './global-setup.ts'

const ROOT = path.resolve(import.meta.dirname, '../..')
const MIGRATIONS = path.join(ROOT, 'supabase/migrations')
const CONNECTION = { host: '127.0.0.1', port: PORT, user: 'postgres', password: 'fft' }

export type AsAnon = <T>(client: pg.Client, ip: string, fn: (client: pg.Client) => Promise<T>) => Promise<T>

export interface FreshDatabase {
  client: pg.Client
  asAnon: AsAnon
  drop: () => Promise<void>
}

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => path.join(MIGRATIONS, name))
}

async function asAnon<T>(client: pg.Client, ip: string, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  await client.query('set role anon')
  try {
    // PostgREST exposes the request headers to SQL this way; the lockout reads the client IP from it.
    await client.query("select set_config('request.headers', $1, false)", [JSON.stringify({ 'x-forwarded-for': ip })])
    return await fn(client)
  } finally {
    await client.query('reset role')
  }
}

async function dropDatabase(client: pg.Client, name: string): Promise<void> {
  await client.end()
  const admin = new pg.Client({ ...CONNECTION, database: 'postgres' })
  await admin.connect()
  await admin.query(`drop database if exists ${name} with (force)`)
  await admin.end()
}

export async function freshDatabase(): Promise<FreshDatabase> {
  const name = `fft_${Date.now()}_${randomBytes(4).toString('hex')}`
  const admin = new pg.Client({ ...CONNECTION, database: 'postgres' })
  await admin.connect()
  await admin.query(`create database ${name}`)
  await admin.end()

  const client = new pg.Client({ ...CONNECTION, database: name })
  await client.connect()
  for (const file of [path.join(import.meta.dirname, 'bootstrap.sql'), ...migrationFiles()]) {
    await client.query(readFileSync(file, 'utf8'))
  }

  return { client, asAnon, drop: () => dropDatabase(client, name) }
}
