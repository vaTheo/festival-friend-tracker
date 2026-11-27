import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

// jsdom has no layout and no Element.scrollTo; the calendar calls it on mount.
Element.prototype.scrollTo ??= function scrollTo() {}
