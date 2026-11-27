import { useEffect, useRef, type MouseEvent, type RefObject } from 'react'

/** Distance (px) from the scroller's top or bottom edge where scrolling starts. */
const EDGE = 40
/** Fastest scroll, in px per frame, at the edge and beyond. */
const MAX_SPEED = 16

/**
 * FullCalendar's drag auto-scroll does not reach our outer scroll container,
 * so a mouse range selection could not go past the visible weeks. While the
 * button is held after pressing on a day, scroll the container when the
 * pointer nears its top or bottom edge. FullCalendar watches scroll events
 * during a drag, so the selection follows.
 */
export function useDragAutoScroll(scrollerRef: RefObject<HTMLElement | null>, topInset: (el: HTMLElement) => number) {
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  return (event: MouseEvent) => {
    const scroller = scrollerRef.current
    const target = event.target as HTMLElement
    if (!scroller || event.button !== 0 || !target.closest('[role=cell]') || target.closest('.fc-event')) return

    stop.current?.()
    const startY = event.clientY
    let y = startY
    // A plain click near an edge must not scroll: wait for a real drag.
    let dragging = false
    let frame = 0
    const onMove = (e: globalThis.MouseEvent) => {
      y = e.clientY
      dragging ||= Math.abs(y - startY) > 5
    }
    const tick = () => {
      const top = topInset(scroller)
      const bottom = scroller.getBoundingClientRect().bottom
      const speed =
        y < top + EDGE
          ? -Math.min(MAX_SPEED, ((top + EDGE - y) / EDGE) * MAX_SPEED)
          : y > bottom - EDGE
            ? Math.min(MAX_SPEED, ((y - bottom + EDGE) / EDGE) * MAX_SPEED)
            : 0
      if (dragging && speed) scroller.scrollTop += Math.round(speed)
      frame = requestAnimationFrame(tick)
    }
    const end = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', end)
      stop.current = null
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', end)
    frame = requestAnimationFrame(tick)
    stop.current = end
  }
}
