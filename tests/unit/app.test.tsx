import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import App from '@/App'
import { loadCalendar } from '@/features/shell/calendar-loader'
import type { AppData } from '@/domain/types'
import { DATA_KEY, ME_KEY, storageMessages, SYNC_KEY } from '@/storage/keys'
import { createAppStore } from '@/storage/store'
import { defaultSyncState } from '@/sync/schema'

/** Stamp of every person and row already stored (`fft:data` version 2). */
const OLD = '2027-05-01T10:00:00.000Z'

const data: AppData = {
  version: 2,
  festivals: [],
  people: [{ id: 'p1', name: 'Théo', color: '#2563EB', updatedAt: OLD }],
  attendance: [],
}

// These tests check the shell around the grid. The real grid mounts ~105 weeks (735 day cells, 0.3–0.7 s a
// render in jsdom) and hit the 5 s test timeout under load (017 research C); every e2e test mounts it.
vi.mock('@/features/calendar/RollingCalendar', () => ({
  RollingCalendar: () => <section data-testid="calendar" aria-label="Calendrier" />,
}))

// App fetches the calendar screen once the gate is open (005); loaded once here as main.tsx does, so each
// render starts with it instead of compiling a large module inside the test's wait window.
beforeAll(async () => {
  await loadCalendar()
})

/** Renders and lets React settle, lazy calendar included: waits for React itself, not for a clock. */
async function renderApp(ui: ReactElement) {
  await act(async () => {
    render(ui)
  })
}

describe('App shell', () => {
  test('header shows the title and the main controls', async () => {
    await renderApp(<App store={createAppStore()} />)
    const header = await screen.findByRole('banner')
    expect(within(header).getByRole('heading', { name: 'Festivals entre copaines' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Qui es-tu ?' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: "Aujourd'hui" })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Ajouter un festival' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Personnes' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  test('identity button names the chosen person', async () => {
    localStorage.setItem(DATA_KEY, JSON.stringify(data))
    localStorage.setItem(ME_KEY, 'p1')
    await renderApp(<App store={createAppStore()} />)
    expect(await screen.findByRole('button', { name: /Je suis : Théo/ })).toBeInTheDocument()
  })

  test('storage errors appear in an alert banner that can be closed', async () => {
    localStorage.setItem(DATA_KEY, '{broken')
    await renderApp(<App store={createAppStore()} />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(storageMessages.unreadable)
    await userEvent.click(within(alert).getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('read-only mode (FR-013)', () => {
  test('the read-only message cannot be dismissed and a refused delete keeps its dialog open', async () => {
    localStorage.setItem(DATA_KEY, JSON.stringify({ ...data, version: 5 }))
    const store = createAppStore()
    await renderApp(<App store={store} />)
    const alert = await screen.findByRole('alert')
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
  test('a configured build without a token renders only the code screen', async () => {
    localStorage.setItem(DATA_KEY, JSON.stringify(data))
    await renderApp(<App store={createAppStore(undefined, undefined, { sync: true })} syncConfig={config} />)
    expect(screen.getByTestId('code-screen')).toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByTestId('calendar')).not.toBeInTheDocument()
    expect(fetchStub).not.toHaveBeenCalled()
  })

  // Given a configured build and a device that already holds a token
  // When the app renders
  // Then the calendar shows directly
  test('a device holding a token goes straight to the calendar', async () => {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ ...defaultSyncState(), joined: true, token: 'a'.repeat(64) }))
    await renderApp(<App store={createAppStore(undefined, undefined, { sync: true })} syncConfig={config} />)
    expect(screen.queryByTestId('code-screen')).not.toBeInTheDocument()
    expect(await screen.findByRole('banner')).toBeInTheDocument()
  })

  // Given a build without sync configuration and a stale fft:sync without token
  // When the app renders
  // Then the calendar shows as before, with no code screen
  test('a local-only build ignores fft:sync', async () => {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ ...defaultSyncState(), joined: true, notice: 'code-changed' }))
    await renderApp(<App store={createAppStore()} />)
    expect(screen.queryByTestId('code-screen')).not.toBeInTheDocument()
    expect(await screen.findByRole('banner')).toBeInTheDocument()
  })
})
