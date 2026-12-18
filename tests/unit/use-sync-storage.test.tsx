import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { CodeScreen } from '@/features/sync/CodeScreen'
import { useSync } from '@/features/sync/use-sync'
import { storageMessages, type AppStore } from '@/storage/keys'
import { createAppStore } from '@/storage/store'
import type { SyncConfig } from '@/sync/types'
import { FakeSupabase } from '../support/fake-supabase'
import { callsOf, fakeTransport, type FakeTransport } from '../support/fake-transport'
import { FakeStorage } from './fake-storage'

// Feature 004 storage error end to end (batch 6 carry-over): the real engine behind useSync, on the
// fake server, refuses a right code it cannot store, and the code screen shows the 001 storage text.

const server = vi.hoisted(() => ({ transport: null as FakeTransport | null }))

vi.mock('@/sync/transport', () => ({
  createRpcTransport: () => server.transport,
}))

const config: SyncConfig = { url: 'https://fft-unit.supabase.test', key: 'sb_publishable_unit' }
let fake: FakeSupabase

beforeEach(() => {
  fake = new FakeSupabase()
  fake.changeCode('soleil-de-juin')
  server.transport = fakeTransport(fake)
})

/** App.tsx's gate, without the calendar. */
function Gate({ store }: { store: AppStore }) {
  const sync = useSync(store, config)
  if (!sync.needsCode) return <p>calendrier</p>
  return <CodeScreen onSubmit={sync.submit} pending={sync.pending} error={sync.error} notice={sync.notice} />
}

// Given a configured build whose browser storage refuses writes after the page loaded
// When the friend types the right code
// Then the server says ok, the token cannot be stored, and the code screen shows the storage text
test('a right code that cannot be stored shows the storage text on the code screen', async () => {
  const storage = new FakeStorage()
  const store = createAppStore(storage, undefined, { sync: true })
  render(<Gate store={store} />)
  storage.failWrites = true

  await userEvent.type(screen.getByLabelText('Code du groupe'), 'soleil-de-juin')
  await userEvent.click(screen.getByRole('button', { name: 'Entrer' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(storageMessages.unavailable)
  expect(callsOf(server.transport!, 'fft_check')).toHaveLength(1)
  expect(screen.getByLabelText('Code du groupe')).toHaveValue('soleil-de-juin')
  expect(screen.getByRole('button', { name: 'Entrer' })).toBeEnabled()
  expect(screen.queryByText('calendrier')).not.toBeInTheDocument()
  expect(store.getState().sync?.token ?? null).toBeNull()
})

// Given the same build once storage works again
// When the friend submits the code a second time
// Then the token is stored and the calendar replaces the code screen
test('the same code goes through once storage works again', async () => {
  const storage = new FakeStorage()
  const store = createAppStore(storage, undefined, { sync: true })
  render(<Gate store={store} />)
  storage.failWrites = true
  await userEvent.type(screen.getByLabelText('Code du groupe'), 'soleil-de-juin')
  await userEvent.click(screen.getByRole('button', { name: 'Entrer' }))
  await screen.findByRole('alert')

  storage.failWrites = false
  await userEvent.click(screen.getByRole('button', { name: 'Entrer' }))
  expect(await screen.findByText('calendrier')).toBeInTheDocument()
  expect(store.getState().sync?.token).toMatch(/^[0-9a-f]{64}$/)
})
