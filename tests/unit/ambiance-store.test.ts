import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { ambianceOf, currentDay, resetAmbianceOverrides, setAmbianceOverride, subscribeAmbiance, useAmbiance } from '@/features/scenes/overlay/ambiance-store'

// 006 T124 (FR-026): viewer overrides live in memory only; `override ?? ambianceFor(festival, today)`.

const fest = { id: 'f1', startDate: '2027-06-18', endDate: '2027-06-21' }

afterEach(() => resetAmbianceOverrides())

describe('ambiance store', () => {
  test('without an override the dates decide', () => {
    expect(ambianceOf(fest, '2027-06-10')).toBe('before')
    expect(ambianceOf(fest, '2027-06-19')).toBe('during')
    expect(ambianceOf(fest, '2027-06-30')).toBe('after')
  })

  test('an override wins over the dates, for its festival only', () => {
    setAmbianceOverride('f1', 'after')
    expect(ambianceOf(fest, '2027-06-10')).toBe('after')
    expect(ambianceOf({ ...fest, id: 'f2' }, '2027-06-10')).toBe('before')
  })

  test('null removes the override', () => {
    setAmbianceOverride('f1', 'after')
    setAmbianceOverride('f1', null)
    expect(ambianceOf(fest, '2027-06-10')).toBe('before')
  })

  test('listeners hear a real change only, and stop when unsubscribed', () => {
    const listener = vi.fn()
    const stop = subscribeAmbiance(listener)
    setAmbianceOverride('f1', 'after')
    setAmbianceOverride('f1', 'after')
    setAmbianceOverride('f1', null)
    setAmbianceOverride('f1', null)
    expect(listener).toHaveBeenCalledTimes(2)
    stop()
    setAmbianceOverride('f1', 'during')
    expect(listener).toHaveBeenCalledTimes(2)
  })

  test('writes nothing to localStorage or sessionStorage', () => {
    const set = vi.spyOn(Storage.prototype, 'setItem')
    setAmbianceOverride('f1', 'after')
    expect(set).not.toHaveBeenCalled()
    set.mockRestore()
    expect(localStorage.length + sessionStorage.length).toBe(0)
  })

  test('useAmbiance re-renders on a change of its own festival', () => {
    vi.useFakeTimers({ now: new Date(2027, 5, 10, 12), toFake: ['Date'] })
    const { result } = renderHook(() => useAmbiance(fest))
    expect(result.current).toBe('before')
    act(() => setAmbianceOverride('f1', 'after'))
    expect(result.current).toBe('after')
    act(() => resetAmbianceOverrides())
    expect(result.current).toBe('before')
    vi.useRealTimers()
  })
})

// T125 review: the card and the calendar read today from one source and wake on one midnight timer,
// so they never disagree after midnight, and an open card turns "before" into "during" by itself.
describe('ambiance store, midnight', () => {
  afterEach(() => vi.useRealTimers())

  test('useAmbiance turns at midnight with nothing else happening', () => {
    vi.useFakeTimers({ now: new Date(2027, 5, 17, 23, 59), toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    const { result } = renderHook(() => useAmbiance(fest))
    expect(result.current).toBe('before')
    act(() => {
      vi.advanceTimersByTime(2 * 60_000)
    })
    expect(result.current).toBe('during')
  })

  test('listeners hear midnight, and the timer stops with the last one', () => {
    vi.useFakeTimers({ now: new Date(2027, 5, 17, 23, 59), toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    const listener = vi.fn()
    const stop = subscribeAmbiance(listener)
    expect(currentDay()).toBe('2027-06-17')
    vi.advanceTimersByTime(2 * 60_000)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(currentDay()).toBe('2027-06-18')
    vi.advanceTimersByTime(24 * 3_600_000)
    expect(listener).toHaveBeenCalledTimes(2)
    stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})
