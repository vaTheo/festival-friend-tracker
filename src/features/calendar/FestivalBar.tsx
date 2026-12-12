import { useLayoutEffect, useRef, useState, type AnimationEvent, type CSSProperties } from 'react'
import { barColors } from '@/domain/bar-colors'
import { dotColour } from '@/domain/outfit'
import type { Person } from '@/domain/types'
import { PersonDot } from '@/features/people/PersonDot'
import { cn } from '@/lib/utils'
import { visibleDotCount } from './dots'

export interface FestivalBarProps {
  festivalId: string
  name: string
  /** People coming, in display order. */
  attendees: readonly Person[]
  /** The festival was just added (003 R14 sunrise). */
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

// Sunrise rays fan out above the start edge (rotate 180deg points up); three, as in contracts/ui-delta.md.
const RAY_ANGLES = [140, 180, 220]
const NO_PULSE: ReadonlySet<string> = new Set()

/**
 * Ids of attendees added since the previous render, kept until their pulse ends (003 R14). The
 * first render records the list without pulsing, so nothing pulses on load or reload.
 */
function usePulsing(attendees: readonly Person[]) {
  const ids = attendees.map((p) => p.id).join(' ')
  const previous = useRef<string | null>(null)
  const [pulsing, setPulsing] = useState(NO_PULSE)
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = ids
    if (before === null || before === ids) return
    const known = new Set(before.split(' '))
    const added = ids.split(' ').filter((id) => id && !known.has(id))
    if (added.length > 0) setPulsing((current) => new Set([...current, ...added]))
  }, [ids])
  const done = (id: string) =>
    setPulsing((current) => {
      const next = new Set(current)
      next.delete(id)
      return next
    })
  return [pulsing, done] as const
}

/**
 * Content of one bar segment (research.md R3): the name on line 1, and one
 * dot per person coming on line 2, as many as fit plus "+N". Times never show here.
 * Golden Hour wristband (003 R19): the festival's own gradient, twice as wide for the hover sweep.
 */
export function FestivalBar({ festivalId, name, attendees, fresh = false, isStart = false }: FestivalBarProps) {
  const [dotsRef, width] = useWidth<HTMLDivElement>()
  const [pulsing, pulseDone] = usePulsing(attendees)
  // Only the first segment rises: a continuation row would replay it mid-festival.
  const sunrise = fresh && isStart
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
      data-fresh={sunrise || undefined}
      title={name}
      // 28 px tall like feature 002's bar with its harness border and padding (14 + 12 + 2 × 1).
      className={cn(
        'relative w-full min-w-0 cursor-pointer rounded-bar px-2 py-px text-[11px] leading-[14px] shadow-bar hover-sweep max-sm:px-1',
        sunrise && 'animate-sunrise',
      )}
      style={{
        backgroundImage: `linear-gradient(100deg, ${colors.from}, ${colors.to} 50%, ${colors.from})`,
        backgroundSize: '200% 100%',
        color: colors.text,
      }}
    >
      {sunrise &&
        RAY_ANGLES.map((angle) => (
          <span
            key={angle}
            aria-hidden="true"
            // Origin at the sunrise centre (14 px, mid-height); each ray shoots out along its angle.
            className="pointer-events-none absolute top-1/2 left-3.5 h-2.5 w-[3px] origin-top -translate-x-1/2 rounded-full bg-sun animate-sun-ray"
            style={{ '--ray-angle': `${angle}deg` } as CSSProperties}
          />
        ))}
      <div className="truncate font-bold sm:text-[13px]">{name}</div>
      <div
        ref={dotsRef}
        data-slot="festival-dots"
        // The colours alone say nothing to a screen reader: name everyone coming.
        role={attendees.length > 0 ? 'img' : undefined}
        aria-label={attendees.length > 0 ? `Viennent : ${attendees.map((p) => p.name).join(', ')}` : undefined}
        aria-hidden={attendees.length > 0 ? undefined : true}
        // Clip extra dots but not the ring of the first and last one; a pulse's 2.8× ring needs ~12 px.
        className={cn(
          'flex h-3 items-center gap-0.5 overflow-clip',
          pulsing.size > 0 ? '[overflow-clip-margin:12px]' : '[overflow-clip-margin:2px]',
        )}
      >
        {attendees.slice(0, shown).map((person) => {
          const pulse = pulsing.has(person.id)
          return (
            <PersonDot
              key={person.id}
              color={dotColour(person)}
              data-testid="attendee-dot"
              data-pulse={pulse || undefined}
              title={person.name}
              // Smaller than the default dot, with the same sand ring (thinner on phones).
              className={cn('size-2 ring-1 sm:ring-2', pulse && 'animate-dot-pulse')}
              onAnimationEnd={pulse ? (event: AnimationEvent) => event.animationName === 'dot-pulse' && pulseDone(person.id) : undefined}
            />
          )
        })}
        {hidden > 0 && (
          <span data-testid="attendee-more" className="shrink-0 text-[9px] leading-[10px] font-semibold">
            +{hidden}
          </span>
        )}
      </div>
    </div>
  )
}
