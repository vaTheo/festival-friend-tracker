import { useLayoutEffect, useRef, useState } from 'react'
import type { Person } from '@/domain/types'
import { visibleDotCount } from './dots'

interface FestivalBarProps {
  festivalId: string
  name: string
  /** People coming, in display order. */
  attendees: Person[]
}

/** Width of an element, kept up to date when it resizes. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    // Measure on the next frame: updating inside the observer callback can
    // trigger "ResizeObserver loop" errors while the calendar re-lays out.
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setWidth(el.clientWidth))
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])
  return [ref, width] as const
}

/**
 * Content of one bar segment (research.md R3): the name on line 1, and one
 * dot per person coming on line 2, as many as fit plus "+N". Times never show here.
 */
export function FestivalBar({ festivalId, name, attendees }: FestivalBarProps) {
  const [dotsRef, width] = useWidth<HTMLDivElement>()
  const shown = visibleDotCount(width, attendees.length)
  const hidden = attendees.length - shown

  return (
    <div
      data-testid="festival-bar"
      data-festival-id={festivalId}
      title={name}
      className="w-full min-w-0 cursor-pointer px-1 text-[11px] leading-[14px]"
    >
      <div className="truncate font-medium">{name}</div>
      <div
        ref={dotsRef}
        data-slot="festival-dots"
        // The colours alone say nothing to a screen reader: name everyone coming.
        role={attendees.length > 0 ? 'img' : undefined}
        aria-label={attendees.length > 0 ? `Viennent : ${attendees.map((p) => p.name).join(', ')}` : undefined}
        aria-hidden={attendees.length > 0 ? undefined : true}
        className="flex h-2.5 items-center gap-0.5 overflow-hidden"
      >
        {attendees.slice(0, shown).map((person) => (
          <span
            key={person.id}
            data-testid="attendee-dot"
            title={person.name}
            className="size-2 shrink-0 rounded-full ring-1 ring-white"
            style={{ backgroundColor: person.color }}
          />
        ))}
        {hidden > 0 && (
          <span data-testid="attendee-more" className="shrink-0 text-[9px] leading-[10px] font-semibold">
            +{hidden}
          </span>
        )}
      </div>
    </div>
  )
}
