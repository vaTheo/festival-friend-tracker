import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { Checkbox } from '@/components/ui/checkbox'

// The fill classes use shadcn's `data-checked:` variant, which matches `data-state="checked"`
// (shadcn/tailwind.css); Radix must keep rendering that attribute for a ticked box to fill.
describe('Checkbox', () => {
  test('a ticked box carries the attribute its fill classes target', () => {
    render(<Checkbox aria-label="Léa" defaultChecked />)
    const box = screen.getByRole('checkbox', { name: 'Léa' })
    expect(box).toHaveAttribute('aria-checked', 'true')
    expect(box).toHaveAttribute('data-state', 'checked')
    expect(box.className).toContain('data-checked:bg-primary')
  })

  test('an unticked box is not checked', () => {
    render(<Checkbox aria-label="Sam" />)
    const box = screen.getByRole('checkbox', { name: 'Sam' })
    expect(box).toHaveAttribute('aria-checked', 'false')
    expect(box).toHaveAttribute('data-state', 'unchecked')
  })
})
