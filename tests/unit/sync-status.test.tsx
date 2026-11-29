import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { SyncStatus } from '@/features/sync/SyncStatus'

// T040: the header sync indicator (004 contracts/ui.md "Sync indicator", FR-019, FR-021).

const indicator = () => screen.getByTestId('sync-status')

describe('SyncStatus', () => {
  // Given a device in sync
  // When the header renders
  // Then only an icon shows, with the hidden name "Synchronisé"
  test('synced: icon only, hidden text "Synchronisé"', () => {
    render(<SyncStatus status="synced" pending={0} />)
    expect(indicator()).toHaveAttribute('role', 'status')
    expect(indicator()).toHaveAttribute('data-sync-state', 'synced')
    expect(indicator()).toHaveAttribute('data-pending', '0')
    expect(indicator()).toHaveTextContent(/^Synchronisé$/)
    expect(screen.getByText('Synchronisé')).toHaveClass('sr-only')
    expect(indicator().querySelector('svg.lucide-cloud-check')).toHaveAttribute('aria-hidden', 'true')
  })

  // Given changes waiting while online
  // When the header renders
  // Then the turning icon shows (only when motion is allowed) with the hidden name "Synchronisation…"
  test('syncing: hidden text "Synchronisation…" and a spinning icon with motion allowed', () => {
    render(<SyncStatus status="syncing" pending={2} />)
    expect(indicator()).toHaveAttribute('data-sync-state', 'syncing')
    expect(indicator()).toHaveAttribute('data-pending', '2')
    expect(screen.getByText('Synchronisation…')).toHaveClass('sr-only')
    const icon = indicator().querySelector('svg.lucide-refresh-cw')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(icon).toHaveClass('motion-safe:animate-spin')
    expect(icon).not.toHaveClass('animate-spin')
  })

  // Given the last cycle was offline
  // When the queue holds 0, 1 or 3 changes
  // Then the visible text is "Hors ligne", with the singular or plural count when changes wait
  test.each([
    [0, 'Hors ligne'],
    [1, 'Hors ligne · 1 modification en attente'],
    [3, 'Hors ligne · 3 modifications en attente'],
  ])('offline with %i waiting: visible "%s"', (pending, text) => {
    render(<SyncStatus status="offline" pending={pending} />)
    expect(indicator()).toHaveAttribute('data-sync-state', 'offline')
    expect(indicator()).toHaveAttribute('data-pending', String(pending))
    expect(indicator()).toHaveTextContent(new RegExp(`^${text}$`))
    expect(screen.getByText(text)).not.toHaveClass('sr-only')
    expect(indicator().querySelector('svg.lucide-cloud-off')).toHaveAttribute('aria-hidden', 'true')
  })
})
