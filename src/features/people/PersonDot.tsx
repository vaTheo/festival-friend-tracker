import type { ComponentProps } from 'react'
import { needsDotEdge } from '@/domain/outfit'
import { cn } from '@/lib/utils'

/** A person's dot; pass `dotColour(person)`. Decorative, the name is always shown or given as a title.
 *  The sand ring separates it from warm surfaces and bars; a colour under 3:1 on white (white, light
 *  colours) also gets an ink border, which prints, so one of the two edges always reads (009 FR-003).
 *  `className` overrides size and ring (tailwind-merge); on the bar's 8 px dot the border leaves a 6 px fill. */
export function PersonDot({ color, className, ...props }: { color: string } & ComponentProps<'span'>) {
  return (
    <span
      aria-hidden="true"
      {...props}
      className={cn('size-3 shrink-0 rounded-full ring-2 ring-sand', needsDotEdge(color) && 'border border-ink', className)}
      style={{ backgroundColor: color }}
    />
  )
}
