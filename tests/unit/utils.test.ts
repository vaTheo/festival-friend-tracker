import { expect, test } from 'vitest'
import { cn } from '@/lib/utils'

test('cn merges Tailwind classes, later ones win', () => {
  expect(cn('p-2', 'p-4')).toBe('p-4')
  expect(cn('px-2 text-sm', false && 'hidden', 'px-4')).toBe('text-sm px-4')
})
