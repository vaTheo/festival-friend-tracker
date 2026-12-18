// Golden Hour calendar surface (003 R4): FullCalendar hashes its class names, so every look goes
// through its hooks. Hooks are module-level or memoised: a new identity re-renders ~105 weeks (ADR-0004).
import type { DayCellInfo, DayHeaderInfo, EventDisplayInfo } from '@fullcalendar/react'
import { cn } from '@/lib/utils'
import { useFestivalAttendees } from './attendee-board'
import { FestivalBar, type FestivalBarProps } from './FestivalBar'

// T092: the dots come from the attendee board, so a "Je viens" click re-renders this bar alone.
function BoardFestivalBar(props: Omit<FestivalBarProps, 'attendees'>) {
  return <FestivalBar {...props} attendees={useFestivalAttendees(props.festivalId)} />
}

export function renderEventContent(info: EventDisplayInfo) {
  return (
    <BoardFestivalBar
      festivalId={info.event.id}
      name={info.event.title}
      fresh={info.event.extendedProps.fresh === true}
      isStart={info.isStart}
    />
  )
}

export const isWeekend = (dow: number) => dow === 0 || dow === 6

// Day number chip; `info.text` keeps the month-start label ("1 juillet" / "1 juil.", polish.spec.ts).
// On a staged cell (`scene-cell`) it is a sand pill, so the number stays readable on the sky (R19).
const DAY_CHIP =
  'inline-flex h-[22px] min-w-[26px] items-center justify-center rounded-full px-[7px] text-[12.5px] font-bold whitespace-nowrap tabular-nums text-foreground max-sm:h-[18px] max-sm:min-w-5 max-sm:px-1 max-sm:text-[11px] in-[.scene-cell]:bg-background/90 in-[.scene-cell]:shadow-[0_1px_4px_color-mix(in_srgb,var(--dusk)_20%,transparent)] data-today:bg-sun data-today:shadow-[0_0_0_2px_var(--tangerine),0_0_0_4px_color-mix(in_srgb,var(--sun)_40%,transparent),0_0_14px_var(--sun)]'

// Chips sit top-left as in the mock-up (R19), where a wristband starts.
export const DAY_TOP_CLASS = 'justify-start! px-1'

export function renderDayTop(info: DayCellInfo) {
  return (
    <span data-today={info.isToday || undefined} className={DAY_CHIP}>
      {info.text}
    </span>
  )
}

// Opaque so the sticky weekday row hides the weeks scrolling under it; the label colour is inherited.
export function dayHeaderClass(info: DayHeaderInfo) {
  return cn('bg-background', isWeekend(info.dow) ? 'text-terracotta-deep' : 'text-muted-foreground')
}

// The theme sizes the label on the inner element, so the type scale goes there (important beats its unlayered CSS).
export const DAY_HEADER_INNER_CLASS = 'text-[12px]! font-bold! tracking-[.08em] uppercase max-sm:text-[10px]! max-sm:tracking-normal'

// No padding or border, so the wristband gradient reaches the 14 px rounded edges (resizers stay inside);
// `!` because the theme's unlayered CSS beats Tailwind's layered utilities.
export const EVENT_CLASS = 'rounded-bar! p-0! border-0! bg-transparent!'
export const MORE_LINK_CLASS = 'rounded-full bg-card px-2 font-bold text-foreground ring-1 ring-border'
export const POPOVER_CLASS = 'overflow-hidden rounded-card bg-card! shadow-glow'
// The theme paints the view sand; the sand now comes from the section, under the scene canvas (R5).
export const VIEW_CLASS = 'bg-transparent!'
