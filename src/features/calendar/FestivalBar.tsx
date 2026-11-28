import { useLayoutEffect, useRef, useState } from 'react'
import { barColors } from '@/domain/bar-colors'
import type { Person } from '@/domain/types'
import { visibleDotCount } from './dots'

interface FestivalBarProps {
  festivalId: string
  name: string
  /** People coming, in display order. */
  attendees: Person[]
  /** The festival was just added (003 R14 sunrise); rendered by T066. */
  fresh?: boolean
  /** First segment of the festival (FullCalendar `isStart`); only it gets the sunrise. */
  isStart?: boolean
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
 * Golden Hour wristband (003 R19): the festival's own gradient, twice as wide for the hover sweep.
 */
export function FestivalBar({ festivalId, name, attendees }: FestivalBarProps) {
  const [dotsRef, width] = useWidth<HTMLDivElement>()
  const shown = visibleDotCount(width, attendees.length)
  const hidden = attendees.length - shown
  const colors = barColors(festivalId)

  return (
    <div
      data-testid="festival-bar"
      data-festival-id={festivalId}
      data-bar-from={colors.from}
      data-bar-to={colors.to}
      data-bar-text={colors.text}
      title={name}
      // 28 px tall like feature 002's bar with its harness border and padding (14 + 12 + 2 × 1).
      className="w-full min-w-0 cursor-pointer rounded-bar px-2 py-px text-[11px] leading-[14px] shadow-bar max-sm:px-1"
      style={{
        backgroundImage: `linear-gradient(100deg, ${colors.from}, ${colors.to} 50%, ${colors.from})`,
        backgroundSize: '200% 100%',
        color: colors.text,
      }}
    >
      <div className="truncate font-bold sm:text-[13px]">{name}</div>
      <div
        ref={dotsRef}
        data-slot="festival-dots"
        // The colours alone say nothing to a screen reader: name everyone coming.
        role={attendees.length > 0 ? 'img' : undefined}
        aria-label={attendees.length > 0 ? `Viennent : ${attendees.map((p) => p.name).join(', ')}` : undefined}
        aria-hidden={attendees.length > 0 ? undefined : true}
        // Clip extra dots but not the ring of the first and last one.
        className="flex h-3 items-center gap-0.5 overflow-clip [overflow-clip-margin:2px]"
      >
        {attendees.slice(0, shown).map((person) => (
          <span
            key={person.id}
            data-testid="attendee-dot"
            title={person.name}
            // A sand ring keeps every person colour readable on any wristband gradient.
            className="size-2 shrink-0 rounded-full ring-1 ring-sand sm:ring-2"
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
