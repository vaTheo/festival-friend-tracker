import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** A person's colour dot; decorative, the name is always shown or given as a title.
 *  The sand ring keeps any person colour distinct from warm surfaces and bars. */
export function PersonDot({ color, className, ...props }: { color: string } & ComponentProps<'span'>) {
  return (
    <span
      aria-hidden="true"
      {...props}
      className={cn('size-3 shrink-0 rounded-full ring-2 ring-sand', className)}
      style={{ backgroundColor: color }}
    />
  )
}
