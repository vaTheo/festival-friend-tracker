// Auto-scroll of the outer scroller while a festival bar is dragged near its top or bottom edge.
import { useCallback, useEffect, useMemo, useRef, type MouseEvent, type RefObject } from 'react'

/** Distance (px) from the scroller's top or bottom edge where scrolling starts. */
const EDGE = 40
/** Fastest scroll, in px per frame, at the edge and beyond. */
const MAX_SPEED = 16

/**
 * FullCalendar's drag auto-scroll does not reach our outer scroll container,
 * so a mouse drag could not go past the visible weeks. While the button is
 * held after pressing on a day (range selection) or while a bar is dragged or
 * stretched, scroll the container when the pointer nears its top
 * or bottom edge. FullCalendar watches scroll events during a drag, so the
 * selection or drop target follows.
 */
export function useDragAutoScroll(scrollerRef: RefObject<HTMLElement | null>, topInset: (el: HTMLElement) => number) {
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  /** Scrolls near the edges until the button is released; `dragging` false waits for a real move first. */
  // Stable callbacks: FullCalendar re-renders every day cell when an option's identity changes.
  const follow = useCallback((startY: number, dragging = true) => {
    const scroller = scrollerRef.current
    if (!scroller) return
    stop.current?.()
    let y = startY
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
  }, [scrollerRef, topInset])

  return useMemo(() => ({
    /** Range selection: a plain click near an edge must not scroll, so wait for a real drag. */
    onMouseDown: (event: MouseEvent) => {
      const target = event.target as HTMLElement
      // FullCalendar 7 renders each bar as role=button (its classes are hashed; checked in f2-edit-drag);
      // bars scroll through `follow` once FullCalendar starts their drag.
      if (event.button !== 0 || !target.closest('[role=cell]') || target.closest('[role=button]')) return
      follow(event.clientY, false)
    },
    /** A bar drag or stretch: FullCalendar has already told it from a click. */
    follow,
  }), [follow])
}
