import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from '@/App'
import type { AppData } from '@/domain/types'
import { createAppStore, DATA_KEY, ME_KEY, storageMessages, SYNC_KEY } from '@/storage/store'
import { defaultSyncState } from '@/sync/schema'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const data: AppData = {
  version: 2,
  festivals: [],
  people: [{ id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD }],
  attendance: [],
}

describe('App shell', () => {
  test('header shows the title and the main controls', () => {
    render(<App store={createAppStore()} />)
    const header = screen.getByRole('banner')
    expect(within(header).getByRole('heading', { name: 'Festivals entre amis' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Qui es-tu ?' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: "Aujourd'hui" })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Ajouter un festival' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Personnes' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  test('identity button names the chosen person', () => {
    localStorage.setItem(DATA_KEY, JSON.stringify(data))
    localStorage.setItem(ME_KEY, 'p1')
    render(<App store={createAppStore()} />)
    expect(screen.getByRole('button', { name: /Je suis : Théo/ })).toBeInTheDocument()
  })

  test('storage errors appear in an alert banner that can be closed', async () => {
    localStorage.setItem(DATA_KEY, '{broken')
    render(<App store={createAppStore()} />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(storageMessages.unreadable)
    await userEvent.click(within(alert).getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('read-only mode (FR-013)', () => {
  test('the read-only message cannot be dismissed and a refused delete keeps its dialog open', async () => {
    localStorage.setItem(DATA_KEY, JSON.stringify({ ...data, version: 3 }))
    const store = createAppStore()
    render(<App store={store} />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(storageMessages.newerVersion)
    expect(within(alert).queryByRole('button', { name: 'Fermer' })).not.toBeInTheDocument()
    act(() => store.dismissError())
    expect(screen.getByRole('alert')).toHaveTextContent(storageMessages.newerVersion)

    await userEvent.click(screen.getByRole('button', { name: 'Personnes' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Supprimer' }))
    const confirm = await screen.findByRole('alertdialog')
    await userEvent.click(within(confirm).getByRole('button', { name: 'Supprimer' }))
    // Nothing was deleted: the confirmation stays open and Théo is still listed.
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    // The modal hides the banner from the accessibility tree while it is open.
    expect(screen.getByRole('alert', { hidden: true })).toHaveTextContent(storageMessages.newerVersion)
  })
})

describe('sync gate (feature 004, FR-001, FR-007)', () => {
  const config = { url: 'https://fft-unit.supabase.test', key: 'sb_publishable_unit' }
  // The engine starts with the app: no real network, every call fails like a dropped connection.
  const fetchStub = vi.fn(() => Promise.reject(new TypeError('offline in unit tests')))
  beforeEach(() => vi.stubGlobal('fetch', fetchStub))
  afterEach(() => vi.unstubAllGlobals())

  // Given a configured build and a device without a token, local festivals stored
  // When the app renders
  // Then only the code screen is there: no header, no calendar
  test('a configured build without a token renders only the code screen', () => {
    localStorage.setItem(DATA_KEY, JSON.stringify(data))
    render(<App store={createAppStore(undefined, undefined, { sync: true })} syncConfig={config} />)
    expect(screen.getByTestId('code-screen')).toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByTestId('calendar')).not.toBeInTheDocument()
    expect(fetchStub).not.toHaveBeenCalled()
  })

  // Given a configured build and a device that already holds a token
  // When the app renders
  // Then the calendar shows directly
  test('a device holding a token goes straight to the calendar', () => {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ ...defaultSyncState(), joined: true, token: 'a'.repeat(64) }))
    render(<App store={createAppStore(undefined, undefined, { sync: true })} syncConfig={config} />)
    expect(screen.queryByTestId('code-screen')).not.toBeInTheDocument()
    expect(screen.getByRole('banner')).toBeInTheDocument()
  })

  // Given a build without sync configuration and a stale fft:sync without token
  // When the app renders
  // Then the calendar shows as before, with no code screen
  test('a local-only build ignores fft:sync', () => {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ ...defaultSyncState(), joined: true, notice: 'code-changed' }))
    render(<App store={createAppStore()} />)
    expect(screen.queryByTestId('code-screen')).not.toBeInTheDocument()
    expect(screen.getByRole('banner')).toBeInTheDocument()
  })
})
