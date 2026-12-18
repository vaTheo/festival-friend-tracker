import FullCalendar, {
  type DateClickInfo,
  type DateSelectInfo,
  type DayCellInfo,
  type DayHeaderInfo,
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
import { memo, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import { Button } from '@/components/ui/button'
import { addDays, startOfWeek, toIsoDate } from '@/domain/dates'
import { computeRowHeight } from '@/domain/rows'
import { coveredDays } from '@/domain/stage-layout'
import type { Attendance, Festival, IsoDate, Person } from '@/domain/types'
import { SceneOverlay } from '@/features/scenes/overlay/SceneOverlay'
import { hideStagesOf, markStagesDirty } from '@/features/scenes/overlay/useStages'
import { topWeek, visibleTop } from '@/lib/grid-dom'
import { TOUCH_QUERY, useMediaQuery, WIDE_QUERY } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { AttendeeBoardContext, createAttendeeBoard, useFestivalAttendees } from './attendee-board'
import { FestivalBar, type FestivalBarProps } from './FestivalBar'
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
  /** The festival just added: its first segment rises like a sun (003 R14). */
  freshFestivalId?: string | null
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

// T092: FullCalendar re-runs its option reducer and walks every week on each parent render, even
// with equal props (~240 ms per "Je viens" under SwiftShader). Every prop below is stable: skip it.
const Calendar = memo(FullCalendar)

// T092: the dots come from the attendee board, so a "Je viens" click re-renders this bar alone.
function BoardFestivalBar(props: Omit<FestivalBarProps, 'attendees'>) {
  return <FestivalBar {...props} attendees={useFestivalAttendees(props.festivalId)} />
}

function renderEventContent(info: EventDisplayInfo) {
  return (
    <BoardFestivalBar
      festivalId={info.event.id}
      name={info.event.title}
      fresh={info.event.extendedProps.fresh === true}
      isStart={info.isStart}
    />
  )
}

// Golden Hour calendar surface (003 R4): FullCalendar hashes its class names, so every look goes
// through its hooks. Hooks are module-level or memoised: a new identity re-renders ~105 weeks (ADR-0004).

const isWeekend = (dow: number) => dow === 0 || dow === 6

// Day number chip; `info.text` keeps the month-start label ("1 juillet" / "1 juil.", polish.spec.ts).
// On a staged cell (`scene-cell`) it is a sand pill, so the number stays readable on the sky (R19).
const DAY_CHIP =
  'inline-flex h-[22px] min-w-[26px] items-center justify-center rounded-full px-[7px] text-[12.5px] font-bold whitespace-nowrap tabular-nums text-foreground max-sm:h-[18px] max-sm:min-w-5 max-sm:px-1 max-sm:text-[11px] in-[.scene-cell]:bg-background/90 in-[.scene-cell]:shadow-[0_1px_4px_color-mix(in_srgb,var(--dusk)_20%,transparent)] data-today:bg-sun data-today:shadow-[0_0_0_2px_var(--tangerine),0_0_0_4px_color-mix(in_srgb,var(--sun)_40%,transparent),0_0_14px_var(--sun)]'

// Chips sit top-left as in the mock-up (R19), where a wristband starts.
const DAY_TOP_CLASS = 'justify-start! px-1'

function renderDayTop(info: DayCellInfo) {
  return (
    <span data-today={info.isToday || undefined} className={DAY_CHIP}>
      {info.text}
    </span>
  )
}

// Opaque so the sticky weekday row hides the weeks scrolling under it; the label colour is inherited.
function dayHeaderClass(info: DayHeaderInfo) {
  return cn('bg-background', isWeekend(info.dow) ? 'text-terracotta-deep' : 'text-muted-foreground')
}

// The theme sizes the label on the inner element, so the type scale goes there (important beats its unlayered CSS).
const DAY_HEADER_INNER_CLASS = 'text-[12px]! font-bold! tracking-[.08em] uppercase max-sm:text-[10px]! max-sm:tracking-normal'

// No padding or border, so the wristband gradient reaches the 14 px rounded edges (resizers stay inside);
// `!` because the theme's unlayered CSS beats Tailwind's layered utilities.
const EVENT_CLASS = 'rounded-bar! p-0! border-0! bg-transparent!'
const MORE_LINK_CLASS = 'rounded-full bg-card px-2 font-bold text-foreground ring-1 ring-border'
const POPOVER_CLASS = 'overflow-hidden rounded-card bg-card! shadow-glow'
// The theme paints the view sand; the sand now comes from the section, under the scene canvas (R5).
const VIEW_CLASS = 'bg-transparent!'

// research.md R1 / T018: a FullCalendar day grid over a long range, at natural height,
// inside a scroll container that fills the page; rows are Monday-first weeks whose
// height follows the container (002 research.md R1).

function dayCell(scroller: HTMLElement, date: IsoDate): HTMLElement | null {
  return scroller.querySelector<HTMLElement>(`[role=cell][data-date="${date}"]`)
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
  freshFestivalId = null,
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
  // The row the pending row-fit restore keeps; a scroll to today replaces it, else that restore,
  // a frame later, undoes the scroll (rows at their height cap, production build: 006 T136).
  const kept = useRef<CalendarPosition | null>(null)

  const scrollToToday = useCallback(
    (behavior: ScrollBehavior) => {
      const scroller = scrollerRef.current
      if (!scroller) return
      // The grid can paint a frame after mount; retry briefly.
      let tries = 0
      const attempt = () => {
        if (scrollToWeek(scroller, today, behavior)) kept.current = { date: startOfWeek(today), offset: 0 }
        else if (++tries < 10) requestAnimationFrame(attempt)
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
    if (scrollerRef.current) markStagesDirty(scrollerRef.current)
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
  // A drag or a stretch hides the moving festival's scene; its preview stays fully visible (003 T053).
  const startMove = useCallback(
    (info: EventDragStartInfo) => {
      follow(info.jsEvent.clientY)
      if (scrollerRef.current) hideStagesOf(scrollerRef.current, info.event.id)
    },
    [follow],
  )
  const stopMove = useCallback(() => {
    if (scrollerRef.current) hideStagesOf(scrollerRef.current, null)
  }, [])

  const covered = useMemo(() => coveredDays(festivals), [festivals])
  // Sand cells, blush weekends without festival; the phone's first tapped day keeps `range-start`.
  // Festival days are see-through at every width so the scene behind shows (R8, 006 T129).
  const dayCellClass = useCallback(
    (info: DayCellInfo) => {
      const date = toIsoDate(info.date)
      // `!`: the theme's unlayered today rule would otherwise repaint today's cell.
      if (date === rangeStart) return 'range-start bg-primary/15!'
      if (!covered.has(date)) return isWeekend(info.dow) ? 'bg-blush/20!' : 'bg-background!'
      return 'scene-cell bg-transparent!'
    },
    [rangeStart, covered],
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
      kept.current = lastPosition.current ?? position(scroller)
      const restore = () => kept.current && restorePosition(scroller, kept.current)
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
      // New rows shift the visible ones without a scroll event when the anchor holds them still.
      markStagesDirty(scroller)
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

  // Attendance and people stay out of `events`: a new array re-renders every week (T092).
  const events = useMemo(
    () =>
      festivals.map((f) => ({
        id: f.id,
        title: f.name,
        start: f.startDate,
        end: addDays(f.endDate, 1), // FullCalendar ends are exclusive
        allDay: true,
        // Through the event data, not a new eventContent: options keep their identity (ADR-0004).
        extendedProps: { fresh: f.id === freshFestivalId },
      })),
    [festivals, freshFestivalId],
  )
  const [board] = useState(() => createAttendeeBoard(people, attendance))
  // In the commit that saved the change: the new dot (and its pulse) paints with the card's label.
  useLayoutEffect(() => board.set(people, attendance), [board, people, attendance])

  return (
    <section data-testid="calendar" aria-label="Calendrier" className="relative flex min-h-0 flex-1 flex-col bg-background">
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
      {/* The overlay covers exactly the scroller box (its stage boxes are scroller-relative) and
          stays behind it: bars, chips, header and "+N" paint over the scenes and get the pointer.
          `isolate` keeps the scroller's z-10 local, so FullCalendar's body-level popover stays on top. */}
      <div className="relative isolate flex min-h-0 flex-1 flex-col">
        <SceneOverlay
          scrollerRef={scrollerRef}
          festivals={festivals}
          people={people}
          attendance={attendance}
        />
        <div
          data-calendar-scroller
          ref={scrollerRef}
          onScroll={handleScroll}
          onMouseDown={touch ? undefined : autoScroll.onMouseDown}
          className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <AttendeeBoardContext.Provider value={board}>
            <Calendar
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
              // FestivalBar paints the wristband; FullCalendar's harness stays see-through.
              eventColor="transparent"
              eventClass={EVENT_CLASS}
              eventInnerClass={EVENT_CLASS}
              // Usually one festival per day; overlaps stack, then "+N" (FR-006, edge cases).
              dayMaxEventRows={true}
              eventContent={renderEventContent}
              eventClick={handleEventClick}
              // Drag to move, stretch either edge: mouse only, touch keeps scroll and two-tap (research.md R3).
              editable={!touch}
              eventResizableFromStart
              eventDrop={handleEventChange}
              eventResize={handleEventChange}
              eventDragStart={startMove}
              eventResizeStart={startMove}
              eventDragStop={stopMove}
              eventResizeStop={stopMove}
              selectable={!touch}
              select={handleSelect}
              dateClick={handleDateClick}
              dayCellClass={dayCellClass}
              dayCellTopClass={DAY_TOP_CLASS}
              dayCellTopContent={renderDayTop}
              dayHeaderClass={dayHeaderClass}
              dayHeaderInnerClass={DAY_HEADER_INNER_CLASS}
              moreLinkClass={MORE_LINK_CLASS}
              popoverClass={POPOVER_CLASS}
              viewClass={VIEW_CLASS}
            />
          </AttendeeBoardContext.Provider>
        </div>
      </div>
    </section>
  )
}
