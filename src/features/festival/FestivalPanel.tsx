import type { ReactNode } from 'react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useMediaQuery, WIDE_QUERY } from '@/lib/use-media-query'

interface FestivalPanelProps {
  open: boolean
  onOpenChange(open: boolean): void
  /** Panel heading: the festival name, or the form title. */
  title: string
  children: ReactNode
}

/**
 * One panel for reading and editing festivals (research.md R5): slides from
 * the right at 640 px and wider, from the bottom below. The body scrolls.
 */
export function FestivalPanel({ open, onOpenChange, title, children }: FestivalPanelProps) {
  const wide = useMediaQuery(WIDE_QUERY)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={wide ? 'right' : 'bottom'}
        aria-describedby={undefined}
        className={
          wide
            ? 'w-full gap-0 sm:max-w-md'
            : // Leave the calendar visible above the panel.
              'max-h-[85svh] gap-0 rounded-t-xl'
        }
      >
        <SheetHeader className="pr-12">
          <SheetTitle className="text-lg font-semibold break-words">{title}</SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
