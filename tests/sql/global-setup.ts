// Starts the throwaway fft-sql-test container (postgres:17, 127.0.0.1:54329) and stops it after the run.
// Never port 5432 nor any other container: only the exact name fft-sql-test is ever removed.
import { execFileSync } from 'node:child_process'
import net from 'node:net'

export const CONTAINER = 'fft-sql-test'
export const PORT = 54329
const READY_ATTEMPTS = 60
const READY_DELAY_MS = 500

function docker(...args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function portTaken(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
  })
}

function isReady(): boolean {
  try {
    docker('exec', CONTAINER, 'pg_isready', '-U', 'postgres', '-h', '127.0.0.1')
    return true
  } catch {
    return false
  }
}

function psql(sql: string): void {
  docker('exec', CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', sql)
}

export async function setup(): Promise<void> {
  // A stale container from an interrupted run holds the port; remove it before checking.
  if (docker('ps', '-aq', '--filter', `name=^${CONTAINER}$`)) docker('rm', '-f', CONTAINER)
  if (await portTaken(PORT)) {
    throw new Error(
      `Port ${PORT} is already in use on 127.0.0.1. The SQL tests need it for the throwaway ${CONTAINER} ` +
        'container; stop whatever listens there and run npm run test:sql again.',
    )
  }
  docker('run', '-d', '--rm', '--name', CONTAINER, '-p', `127.0.0.1:${PORT}:5432`, '-e', 'POSTGRES_PASSWORD=fft', 'postgres:17')
  let attempts = 0
  // The image restarts the server once after init; -h 127.0.0.1 only answers after that restart.
  while (!isReady()) {
    attempts += 1
    if (attempts >= READY_ATTEMPTS) {
      docker('stop', CONTAINER)
      throw new Error(`${CONTAINER} not ready after ${READY_ATTEMPTS} attempts`)
    }
    await new Promise((resolve) => setTimeout(resolve, READY_DELAY_MS))
  }
  // Supabase's API roles, nologin as there; the migrations grant to them.
  try {
    psql(`do $$ begin
      if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
      if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    end $$`)
  } catch (error) {
    // Vitest skips teardown when setup throws; never leave the container behind.
    docker('stop', CONTAINER)
    throw error
  }
}

export function teardown(): void {
  docker('stop', CONTAINER)
}
