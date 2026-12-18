import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Person } from '../../../src/domain/types'
import { NameBubbles, type HeadPoint } from '../../../src/features/scenes/overlay/NameBubbles'

// 006 T121 (FR-020, FR-022): the bubble names the person, follows the head frame by frame and never
// takes the pointer, the focus or a place in the accessibility tree.

const lea: Person = { id: 'p-lea', name: 'Léa', color: '#e6007e', updatedAt: '2027-01-01T00:00:00Z' }
const sam: Person = { id: 'p-sam', name: 'Sam', color: '#00aa00', updatedAt: '2027-01-01T00:00:00Z' }
const bubble = () => screen.queryByTestId('scene-name-bubble')

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('NameBubbles', () => {
  it('shows the person name, hidden from assistive technology, without taking the pointer', () => {
    render(<NameBubbles target={{ key: 'f:0', personId: lea.id }} people={[lea, sam]} headOf={() => ({ x: 40, y: 90 })} />)
    expect(bubble()).toHaveTextContent('Léa')
    expect(bubble()).toHaveAttribute('aria-hidden', 'true')
    expect(bubble()?.parentElement?.className).toMatch(/pointer-events-none/)
    expect(bubble()?.parentElement?.className).toMatch(/z-20/)
    // A plain div is outside the tab order; no tabindex keeps it so.
    expect(bubble()).not.toHaveAttribute('tabindex')
  })

  it('renders nothing without a target or for an unknown person', () => {
    const headOf = () => ({ x: 1, y: 1 })
    const { rerender } = render(<NameBubbles target={null} people={[lea]} headOf={headOf} />)
    expect(bubble()).toBeNull()
    rerender(<NameBubbles target={{ key: 'f:0', personId: 'ghost' }} people={[lea]} headOf={headOf} />)
    expect(bubble()).toBeNull()
  })

  it('is placed above the head at once and follows it each frame', () => {
    let head: HeadPoint | null = { x: 40, y: 90 }
    render(<NameBubbles target={{ key: 'f:0', personId: lea.id }} people={[lea]} headOf={() => head} />)
    expect(bubble()?.style.transform).toContain('40px, 90px')
    head = { x: 55, y: 70 }
    act(() => void vi.advanceTimersByTime(40))
    expect(bubble()?.style.transform).toContain('55px, 70px')
  })

  it('hides while the head is not drawn and shows again when it is', () => {
    let head: HeadPoint | null = null
    render(<NameBubbles target={{ key: 'f:0', personId: lea.id }} people={[lea]} headOf={() => head} />)
    expect(bubble()?.style.visibility).toBe('hidden')
    head = { x: 10, y: 20 }
    act(() => void vi.advanceTimersByTime(40))
    expect(bubble()?.style.visibility).toBe('visible')
  })

  it('stops following once unmounted or retargeted away', () => {
    const headOf = vi.fn((): HeadPoint => ({ x: 1, y: 2 }))
    const { rerender, unmount } = render(<NameBubbles target={{ key: 'f:0', personId: lea.id }} people={[lea]} headOf={headOf} />)
    rerender(<NameBubbles target={null} people={[lea]} headOf={headOf} />)
    const calls = headOf.mock.calls.length
    act(() => void vi.advanceTimersByTime(100))
    expect(headOf.mock.calls.length).toBe(calls)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('switches to the next person when the target changes', () => {
    const headOf = () => ({ x: 1, y: 2 })
    const { rerender } = render(<NameBubbles target={{ key: 'f:0', personId: lea.id }} people={[lea, sam]} headOf={headOf} />)
    rerender(<NameBubbles target={{ key: 'f:0', personId: sam.id }} people={[lea, sam]} headOf={headOf} />)
    expect(screen.getAllByTestId('scene-name-bubble')).toHaveLength(1)
    expect(bubble()).toHaveTextContent('Sam')
  })
})
