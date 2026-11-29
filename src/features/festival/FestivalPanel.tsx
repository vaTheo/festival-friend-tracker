import type { ReactNode } from 'react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useMediaQuery, WIDE_QUERY } from '@/lib/use-media-query'

interface FestivalPanelProps {
  open: boolean
  onOpenChange(open: boolean): void
  /** Panel heading: the festival name, or the form title. */
  title: string
  /** Shown next to the title, e.g. "Modifier" on a festival card (002 FR-009b). */
  action?: ReactNode
  /** Element to focus again when the panel closes (the bar or button that opened it). */
  returnFocus?: { current: HTMLElement | null }
  children: ReactNode
}

/**
 * One panel for reading and editing festivals (research.md R5): slides from
 * the right at 640 px and wider, from the bottom below. The body scrolls.
 * Golden Hour (003): sand surface so the white sections of the card and form read as cards.
 */
export function FestivalPanel({ open, onOpenChange, title, action, returnFocus, children }: FestivalPanelProps) {
  const wide = useMediaQuery(WIDE_QUERY)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={wide ? 'right' : 'bottom'}
        aria-describedby={undefined}
        // Without a Radix trigger, focus would fall back to the page body.
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus?.current?.focus({ preventScroll: true })
        }}
        className={
          wide
            ? 'w-full gap-0 bg-background sm:max-w-md'
            : // Leave the calendar visible above the panel.
              'max-h-[85svh] gap-0 rounded-t-card bg-background'
        }
      >
        <SheetHeader className="flex-row items-start gap-2 pr-12">
          <SheetTitle className="min-w-0 flex-1 font-display text-2xl leading-tight font-normal break-words text-foreground">{title}</SheetTitle>
          {action}
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
