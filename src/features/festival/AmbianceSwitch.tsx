// "Avant" / "Pendant" / "Après" under the card stage (006 FR-025, contracts/ui.md): a radio group that
// switches this festival's scenes, card and calendar, until the page reloads (FR-026). Roving tabindex
// and arrow keys like a native radio group.
import { useRef, type KeyboardEvent } from 'react'
import type { Ambiance } from '@/domain/ambiance'
import type { Festival } from '@/domain/types'
import { setAmbianceOverride, useAmbiance } from '@/features/scenes/overlay/ambiance-store'
import { cn } from '@/lib/utils'

const CHOICES: readonly { value: Ambiance; label: string }[] = [
  { value: 'before', label: 'Avant' },
  { value: 'during', label: 'Pendant' },
  { value: 'after', label: 'Après' },
]

export function AmbianceSwitch({ festival }: { festival: Pick<Festival, 'id' | 'startDate' | 'endDate'> }) {
  const current = useAmbiance(festival)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const choose = (index: number) => {
    const next = CHOICES[(index + CHOICES.length) % CHOICES.length]
    setAmbianceOverride(festival.id, next.value)
    refs.current[CHOICES.indexOf(next)]?.focus()
  }
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    choose(index + step)
  }

  return (
    <div
      role="radiogroup"
      aria-label="Ambiance"
      data-testid="ambiance-switch"
      className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
    >
      {CHOICES.map(({ value, label }, index) => {
        const selected = value === current
        return (
          <button
            key={value}
            ref={(el) => {
              refs.current[index] = el
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => choose(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'press-scale h-9 rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              selected ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
