import { cn } from '@/lib/utils'

/** A person's colour dot; decorative, the name is always shown or given as a title. */
export function PersonDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('size-3 shrink-0 rounded-full', className)}
      style={{ backgroundColor: color }}
    />
  )
}
