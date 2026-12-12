import { describe, expect, test } from 'vitest'
import { ambianceFor } from '@/domain/ambiance'

const fest = { startDate: '2027-06-18', endDate: '2027-06-21' }
const oneDay = { startDate: '2027-06-18', endDate: '2027-06-18' }

describe('ambianceFor', () => {
  test('day before the start is before', () => {
    expect(ambianceFor(fest, '2027-06-17')).toBe('before')
  })
  test('first day is during', () => {
    expect(ambianceFor(fest, '2027-06-18')).toBe('during')
  })
  test('last day is still during', () => {
    expect(ambianceFor(fest, '2027-06-21')).toBe('during')
  })
  test('day after the end is after', () => {
    expect(ambianceFor(fest, '2027-06-22')).toBe('after')
  })
  test('one-day festival: before, during, after', () => {
    expect(ambianceFor(oneDay, '2027-06-17')).toBe('before')
    expect(ambianceFor(oneDay, '2027-06-18')).toBe('during')
    expect(ambianceFor(oneDay, '2027-06-19')).toBe('after')
  })
  test('far dates and month/year boundaries compare as calendar dates', () => {
    expect(ambianceFor({ startDate: '2027-01-01', endDate: '2027-01-02' }, '2026-12-31')).toBe('before')
    expect(ambianceFor({ startDate: '2026-12-30', endDate: '2027-01-01' }, '2027-01-02')).toBe('after')
  })
})
