// One row of colour swatches as a radio group (009 FR-015, 012): roving tabindex, arrow keys with
// wrap-around like the ambiance switch, plus Home and End. Shared by the "Haut" and "Peau" swatches.
import { useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'
import { PersonDot } from './PersonDot'

interface SwatchGroupProps {
  /** Id of the visible label that names the group. */
  labelId: string
  groupTestId: string
  swatchTestId: string
  choices: readonly string[]
  /** The shown value; one outside `choices` checks nothing. */
  value: string
  nameOf(choice: string, index: number): string
  colourOf(choice: string): string
  onSelect(value: string): void
  className?: string
}

/** Index reached by a key from `index` among `count`, or null for a key the group does not handle. */
function keyTarget(key: string, index: number, count: number): number | null {
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0
  return step === 0 ? null : (index + step + count) % count
}

export function SwatchGroup({ labelId, groupTestId, swatchTestId, choices, value, nameOf, colourOf, onSelect, className }: SwatchGroupProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const checked = choices.indexOf(value)
  // A value outside the choices checks nothing: the first swatch keeps the group reachable by Tab.
  const tabStop = checked < 0 ? 0 : checked

  const choose = (index: number) => {
    onSelect(choices[index])
    refs.current[index]?.focus()
  }
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const to = keyTarget(event.key, index, choices.length)
    if (to === null) return
    event.preventDefault()
    choose(to)
  }

  return (
    <div role="radiogroup" aria-labelledby={labelId} data-testid={groupTestId} className={cn('flex flex-wrap justify-center', className)}>
      {choices.map((choice, index) => (
        <button
          key={choice}
          ref={(el) => {
            refs.current[index] = el
          }}
          type="button"
          role="radio"
          data-testid={swatchTestId}
          data-value={choice}
          aria-label={nameOf(choice, index)}
          aria-checked={index === checked}
          tabIndex={index === tabStop ? 0 : -1}
          onClick={() => choose(index)}
          onKeyDown={(event) => onKeyDown(event, index)}
          className="group grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PersonDot
            color={colourOf(choice)}
            className={cn('size-6 transition-transform', index === checked && 'scale-110 ring-ink ring-offset-2 ring-offset-background')}
          />
        </button>
      ))}
    </div>
  )
}
