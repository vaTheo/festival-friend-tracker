// The media queries the app branches on, and a hook that follows one of them.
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

/** Breakpoint of the side panel and of the phone layout. */
export const WIDE_QUERY = '(min-width: 640px)'
/** Two-tap range selection instead of click-drag. */
export const TOUCH_QUERY = '(pointer: coarse), (max-width: 639px)'
/** Scenes switch to still mode while it matches. */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
/** Any touch or pen input on the device, even next to a mouse: the scene boost's input mode. */
export const ANY_COARSE_QUERY = '(any-pointer: coarse)'
