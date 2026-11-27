import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test } from 'vitest'
import App from '@/App'
import type { AppData } from '@/domain/types'
import { createAppStore, DATA_KEY, ME_KEY, storageMessages } from '@/storage/store'

const data: AppData = {
  version: 1,
  festivals: [],
  people: [{ id: 'p1', name: 'Théo', color: '#2563EB' }],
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
