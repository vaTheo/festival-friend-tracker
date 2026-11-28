import { useCallback, useSyncExternalStore } from 'react'

/** True while the CSS media query matches; false where `matchMedia` is missing (tests). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () =>
    typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false,
  )
}

/** Breakpoint of the side panel (research.md R5) and of the phone layout. */
export const WIDE_QUERY = '(min-width: 640px)'
/** Two-tap range selection instead of click-drag (research.md R4). */
export const TOUCH_QUERY = '(pointer: coarse), (max-width: 639px)'
/** Animated festival scenes run only from here up: ≥ 100 px day cells (research.md R7). */
export const SCENES_QUERY = '(min-width: 768px)'
/** Scenes switch to still mode while it matches (research.md R11). */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
/** Hover-only effects stay off on touch screens (research.md R14). */
export const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)'
