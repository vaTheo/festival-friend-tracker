import FullCalendar, {
  type DateClickInfo,
  type DateSelectInfo,
  type DayCellInfo,
  type EventChangeInfo,
  type EventClickInfo,
  type EventDisplayInfo,
  type EventDragStartInfo,
} from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import interactionPlugin from '@fullcalendar/react/interaction'
import frLocale from '@fullcalendar/react/locales/fr'
import classicTheme from '@fullcalendar/react/themes/classic'
import '@fullcalendar/react/skeleton.css'
import '@fullcalendar/react/themes/classic/theme.css'
import '@fullcalendar/react/themes/classic/palette.css'
import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import { Button } from '@/components/ui/button'
import { addDays, startOfWeek, toIsoDate } from '@/domain/dates'
import { computeRowHeight } from '@/domain/rows'
import type { Attendance, Festival, IsoDate, Person } from '@/domain/types'
import { TOUCH_QUERY, useMediaQuery, WIDE_QUERY } from '@/lib/use-media-query'
import { FestivalBar } from './FestivalBar'
import { MonthLabel } from './MonthLabel'
import { useDragAutoScroll } from './useDragAutoScroll'
import { initialRange, monthLabel, widenRange, type CalendarRange } from './range'

export interface RollingCalendarHandle {
  /** Scrolls so the week of today is the top row. */
  scrollToToday(): void
  /** Top week row and its offset, to restore later even if rows changed height meanwhile. */
  getPosition(): CalendarPosition | null
  setPosition(position: CalendarPosition | null): void
  /** Forgets a pending phone two-tap range start (another panel opened). */
  cancelRangeSelection(): void
}

/** Monday of the top visible week row and its distance (px) below the weekday header. */
export interface CalendarPosition {
  date: IsoDate
  offset: number
}

interface RollingCalendarProps {
  festivals: Festival[]
  /** People and attendance, for the dots on each bar. */
  people: Person[]
  attendance: Attendance[]
  /** A range of days was selected (both days included). */
  onSelectRange?(startDate: IsoDate, endDate: IsoDate): void
  onFestivalClick?(festivalId: string): void
  /** A bar was dragged or stretched (desktop); false refuses the new dates and the bar goes back. */
  onMoveFestival?(festivalId: string, startDate: IsoDate, endDate: IsoDate): boolean
  ref?: Ref<RollingCalendarHandle>
}

/** Widen the range when the view is this close (in px, about 3 rows) to either end. */
const EDGE_PX = 300

const PLUGINS = [dayGridPlugin, interactionPlugin, classicTheme]

function renderEventContent(info: EventDisplayInfo) {
  return (
    <FestivalBar festivalId={info.event.id} name={info.event.title} attendees={info.event.extendedProps.attendees as Person[]} />
  )
}

// research.md R1 / T018: a FullCalendar day grid over a long range, at natural height,
// inside a scroll container that fills the page; rows are Monday-first weeks whose
// height follows the container (002 research.md R1).

/** Top of the visible days: below the sticky weekday header. */
function visibleTop(scroller: HTMLElement): number {
  const header = scroller.querySelector('[role=columnheader]')
  return Math.max(scroller.getBoundingClientRect().top, header?.getBoundingClientRect().bottom ?? 0)
}

function dayCell(scroller: HTMLElement, date: IsoDate): HTMLElement | null {
  return scroller.querySelector<HTMLElement>(`[role=cell][data-date="${date}"]`)
}

/** Monday of the first week row whose bottom is below the visible top. */
function topWeek(scroller: HTMLElement): IsoDate | null {
  const cells = scroller.querySelectorAll<HTMLElement>('[role=cell][data-date]')
  const weeks = Math.floor(cells.length / 7)
  if (weeks === 0) return null
  const top = visibleTop(scroller) + 1
  let lo = 0
  let hi = weeks - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (cells[mid * 7].getBoundingClientRect().bottom > top) hi = mid
    else lo = mid + 1
  }
  return cells[lo * 7].dataset.date ?? null
}

/** Scrolls so the week of `date` is the top row. Returns false when that row is not rendered yet. */
function scrollToWeek(scroller: HTMLElement, date: IsoDate, behavior: ScrollBehavior): boolean {
  const cell = dayCell(scroller, startOfWeek(date))
  if (!cell) return false
  const delta = cell.getBoundingClientRect().top - visibleTop(scroller)
  scroller.scrollTo({ top: scroller.scrollTop + delta, behavior })
  return true
}

function position(scroller: HTMLElement): CalendarPosition | null {
  const date = topWeek(scroller)
  const cell = date && dayCell(scroller, date)
  return cell ? { date, offset: cell.getBoundingClientRect().top - visibleTop(scroller) } : null
}

/** Puts the saved week row back at its offset; no-op when that row is not rendered. */
function restorePosition(scroller: HTMLElement, saved: CalendarPosition) {
  const cell = dayCell(scroller, saved.date)
  if (cell) scroller.scrollTop += cell.getBoundingClientRect().top - visibleTop(scroller) - saved.offset
}

export function RollingCalendar({
  festivals,
  people,
  attendance,
  onSelectRange,
  onFestivalClick,
  onMoveFestival,
  ref,
}: RollingCalendarProps) {
  const [today] = useState(() => toIsoDate(new Date()))
  const [range, setRange] = useState<CalendarRange>(() => initialRange(today))
  const [label, setLabel] = useState(() => monthLabel(startOfWeek(today)))
  const scrollerRef = useRef<HTMLDivElement>(null)
  // Week row kept in place while weeks are added above it.
  const anchor = useRef<CalendarPosition | null>(null)
  const widening = useRef(false)
  // Where the last scroll left the view: a layout change alone (font swap) is not a move to keep.
  const lastPosition = useRef<CalendarPosition | null>(null)

  const scrollToToday = useCallback(
    (behavior: ScrollBehavior) => {
      const scroller = scrollerRef.current
      if (!scroller) return
      // The grid can paint a frame after mount; retry briefly.
      let tries = 0
      const attempt = () => {
        if (!scrollToWeek(scroller, today, behavior) && ++tries < 10) requestAnimationFrame(attempt)
      }
      attempt()
    },
    [today],
  )

  useImperativeHandle(
    ref,
    () => ({
      scrollToToday: () => scrollToToday('smooth'),
      getPosition: () => (scrollerRef.current ? position(scrollerRef.current) : null),
      setPosition: (saved) => {
        if (scrollerRef.current && saved) restorePosition(scrollerRef.current, saved)
      },
      cancelRangeSelection: () => setRangeStart(null),
    }),
    [scrollToToday],
  )

  // Range selection (research.md R4): click-drag with a mouse; on touch or
  // narrow screens, tap the first day then the last day.
  const touch = useMediaQuery(TOUCH_QUERY)
  const [rangeStart, setRangeStart] = useState<IsoDate | null>(null)
  // "1 septembre" does not fit a phone-width cell; "1 sept." does.
  const wide = useMediaQuery(WIDE_QUERY)

  const autoScroll = useDragAutoScroll(scrollerRef, visibleTop)

  // FullCalendar re-renders all ~105 weeks whenever an option changes identity (a drop,
  // the month label on scroll), so every option below stays stable; the latest parent
  // callbacks are read through this ref.
  const parent = useRef({ onSelectRange, onFestivalClick, onMoveFestival })
  useLayoutEffect(() => {
    parent.current = { onSelectRange, onFestivalClick, onMoveFestival }
  })

  // Story 3 (002): a drop or a stretch saves at once, or the bar goes back.
  const handleEventChange = useCallback(({ event, revert }: EventChangeInfo) => {
    const end = event.endStr ? addDays(event.endStr, -1) : event.startStr // FullCalendar ends are exclusive
    if (!parent.current.onMoveFestival?.(event.id, event.startStr, end)) revert()
  }, [])

  const handleDateClick = useCallback(
    (info: DateClickInfo) => {
      if (!touch) return
      const date = info.dateStr
      if (rangeStart === null) {
        setRangeStart(date)
        return
      }
      setRangeStart(null)
      const [start, end] = date < rangeStart ? [date, rangeStart] : [rangeStart, date]
      parent.current.onSelectRange?.(start, end)
    },
    [touch, rangeStart],
  )

  const handleEventClick = useCallback((info: EventClickInfo) => {
    info.jsEvent.preventDefault()
    parent.current.onFestivalClick?.(info.event.id)
  }, [])

  const handleSelect = useCallback((info: DateSelectInfo) => {
    info.view.calendar.unselect()
    parent.current.onSelectRange?.(info.startStr, addDays(info.endStr, -1)) // FullCalendar ends are exclusive
  }, [])

  const { follow } = autoScroll
  const followDrag = useCallback((info: EventDragStartInfo) => follow(info.jsEvent.clientY), [follow])

  // Phone: mark the first tapped day until the last one is chosen.
  const dayCellClass = useCallback(
    (info: DayCellInfo) => (toIsoDate(info.date) === rangeStart ? 'range-start bg-primary/15' : ''),
    [rangeStart],
  )

  const monthStartFormat = useMemo(() => ({ day: 'numeric', month: wide ? 'long' : 'short' }) as const, [wide])

  // Rows fill the scroller (about 5 weeks); on resize the top week stays in place.
  // Declared before the scroll to today so that scroll lands on rows at their final height.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || typeof ResizeObserver === 'undefined') return
    const wideList = typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_QUERY) : null
    let frame = 0
    const apply = () => {
      const available = scroller.clientHeight - (visibleTop(scroller) - scroller.getBoundingClientRect().top)
      const height = `${computeRowHeight(available, !(wideList?.matches ?? true))}px`
      if (scroller.style.getPropertyValue('--row-height') === height) return
      const saved = lastPosition.current ?? position(scroller)
      const restore = () => saved && restorePosition(scroller, saved)
      scroller.style.setProperty('--row-height', height)
      restore()
      // FullCalendar re-lays out its rows a frame later.
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(restore)
    }
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(scroller)
    // The weekday header can grow alone (web font loaded after first layout): rows must refit then too.
    const header = scroller.querySelector('[role=columnheader]')
    if (header) observer.observe(header, { box: 'border-box' })
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])

  useLayoutEffect(() => scrollToToday('instant'), [scrollToToday])

  // After weeks were added above, put the anchored row back where it was.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    const saved = anchor.current
    if (!scroller) return
    const restore = () => saved && restorePosition(scroller, saved)
    restore()
    const frame = requestAnimationFrame(() => {
      restore()
      anchor.current = null
      widening.current = false
    })
    return () => cancelAnimationFrame(frame)
  }, [range])

  const handleScroll = () => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const week = topWeek(scroller)
    lastPosition.current = position(scroller)
    if (week) setLabel(monthLabel(week))
    if (widening.current || !week) return

    if (scroller.scrollTop < EDGE_PX) {
      anchor.current = position(scroller)
      widening.current = true
      setRange((r) => widenRange(r, 'start'))
    } else if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < EDGE_PX) {
      widening.current = true
      setRange((r) => widenRange(r, 'end'))
    }
  }

  const events = useMemo(() => {
    const attendeesOf = (festivalId: string) =>
      people.filter((p) => attendance.some((a) => a.festivalId === festivalId && a.personId === p.id))
    return festivals.map((f) => ({
      id: f.id,
      title: f.name,
      start: f.startDate,
      end: addDays(f.endDate, 1), // FullCalendar ends are exclusive
      allDay: true,
      extendedProps: { attendees: attendeesOf(f.id) },
    }))
  }, [festivals, people, attendance])

  return (
    <section data-testid="calendar" aria-label="Calendrier" className="relative flex min-h-0 flex-1 flex-col">
      <MonthLabel label={label} />
      {rangeStart && (
        // Over the month label, so the grid does not move between the two taps.
        <div
          role="status"
          className="absolute inset-x-0 top-0 z-20 flex h-10 items-center justify-between gap-2 rounded-md border bg-muted px-3 text-sm"
        >
          <span>Choisis le dernier jour</span>
          <Button variant="ghost" size="sm" onClick={() => setRangeStart(null)}>
            Annuler
          </Button>
        </div>
      )}
      <div
        data-calendar-scroller
        ref={scrollerRef}
        onScroll={handleScroll}
        onMouseDown={touch ? undefined : autoScroll.onMouseDown}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <FullCalendar
          plugins={PLUGINS}
          locale={frLocale}
          initialView="dayGrid"
          visibleRange={range}
          headerToolbar={false}
          firstDay={1}
          monthStartFormat={monthStartFormat}
          height="auto"
          // Row min-height is width / aspectRatio / 6; neutralise it and set rows by class.
          aspectRatio={100}
          dayRowClass="min-h-(--row-height)"
          events={events}
          // Plain neutral bars so every person's dot stays readable (final colours: design PR).
          eventColor="#e5e7eb"
          eventContrastColor="#111827"
          // Usually one festival per day; overlaps stack, then "+N" (FR-006, edge cases).
          dayMaxEventRows={true}
          eventContent={renderEventContent}
          eventClick={handleEventClick}
          // Drag to move, stretch either edge: mouse only, touch keeps scroll and two-tap (research.md R3).
          editable={!touch}
          eventResizableFromStart
          eventDrop={handleEventChange}
          eventResize={handleEventChange}
          eventDragStart={followDrag}
          eventResizeStart={followDrag}
          selectable={!touch}
          select={handleSelect}
          dateClick={handleDateClick}
          dayCellClass={dayCellClass}
        />
      </div>
    </section>
  )
}
