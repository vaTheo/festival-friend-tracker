import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { AmbianceSwitch } from '@/features/festival/AmbianceSwitch'
import { ambianceOf, resetAmbianceOverrides } from '@/features/scenes/overlay/ambiance-store'

// 006 T124 (FR-025): a radiogroup "Ambiance" of three buttons showing the current ambiance as selected.

const fest = { id: 'f1', startDate: '2027-06-18', endDate: '2027-06-21' }

const radios = () => screen.getAllByRole('radio')
const checked = () => radios().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent)

beforeEach(() => vi.useFakeTimers({ now: new Date(2027, 5, 19, 12), toFake: ['Date'] }))
afterEach(() => {
  resetAmbianceOverrides()
  vi.useRealTimers()
})

describe('AmbianceSwitch', () => {
  test('three radios in a labelled group, the date\'s ambiance selected', () => {
    render(<AmbianceSwitch festival={fest} />)
    expect(screen.getByRole('radiogroup', { name: 'Ambiance' })).toHaveAttribute('data-testid', 'ambiance-switch')
    expect(radios().map((r) => r.textContent)).toEqual(['Avant', 'Pendant', 'Après'])
    expect(checked()).toEqual(['Pendant'])
  })

  test('pressing a radio selects it and overrides the festival\'s ambiance', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<AmbianceSwitch festival={fest} />)
    await user.click(screen.getByRole('radio', { name: 'Après' }))
    expect(checked()).toEqual(['Après'])
    expect(ambianceOf(fest, '2027-06-19')).toBe('after')
    await user.click(screen.getByRole('radio', { name: 'Avant' }))
    expect(checked()).toEqual(['Avant'])
  })

  test('only the selected radio is a tab stop; the arrows wrap around and select', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<AmbianceSwitch festival={fest} />)
    expect(radios().map((r) => r.tabIndex)).toEqual([-1, 0, -1])
    screen.getByRole('radio', { name: 'Pendant' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(checked()).toEqual(['Après'])
    expect(screen.getByRole('radio', { name: 'Après' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(checked()).toEqual(['Avant'])
    await user.keyboard('{ArrowLeft}')
    expect(checked()).toEqual(['Après'])
  })

  test('two festivals keep their own choice', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(
      <>
        <AmbianceSwitch festival={fest} />
        <AmbianceSwitch festival={{ ...fest, id: 'f2' }} />
      </>,
    )
    await user.click(screen.getAllByRole('radio', { name: 'Après' })[0])
    expect(screen.getAllByRole('radiogroup').map((g) => g.querySelector('[aria-checked="true"]')?.textContent)).toEqual(['Après', 'Pendant'])
  })
})
