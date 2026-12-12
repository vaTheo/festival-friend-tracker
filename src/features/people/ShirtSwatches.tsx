// The 21 "Haut" swatches under the picker's row (009 FR-015, research R10, contracts/ui.md "Swatches
// under the row"): one radio group in step with the row's arrows. Roving tabindex and arrow keys like
// the ambiance switch, plus Home and End.
import { useRef, type KeyboardEvent } from 'react'
import { choiceName, dotColour, SHIRT_CHOICES } from '@/domain/outfit'
import { cn } from '@/lib/utils'
import { PersonDot } from './PersonDot'

interface ShirtSwatchesProps {
  /** Id of the row's visible "Haut" label, which names the group. */
  labelId: string
  /** The row's shown value: a palette hex, `'bare'`, or a colour outside the palette (none checked). */
  value: string
  onSelect(value: string): void
}

const LAST = SHIRT_CHOICES.length - 1

/** Index reached by a key from `index`, or null for a key the group does not handle. */
function keyTarget(key: string, index: number): number | null {
  if (key === 'Home') return 0
  if (key === 'End') return LAST
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0
  return step === 0 ? null : (index + step + SHIRT_CHOICES.length) % SHIRT_CHOICES.length
}

export function ShirtSwatches({ labelId, value, onSelect }: ShirtSwatchesProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const checked = SHIRT_CHOICES.indexOf(value)
  // "Autre couleur" checks nothing: "Rouge" keeps the group reachable by Tab.
  const tabStop = checked < 0 ? 0 : checked

  const choose = (index: number) => {
    onSelect(SHIRT_CHOICES[index])
    refs.current[index]?.focus()
  }
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const to = keyTarget(event.key, index)
    if (to === null) return
    event.preventDefault()
    choose(to)
  }

  return (
    <div role="radiogroup" aria-labelledby={labelId} data-testid="shirt-swatches" className="flex flex-wrap justify-center">
      {SHIRT_CHOICES.map((choice, index) => (
        <button
          key={choice}
          ref={(el) => {
            refs.current[index] = el
          }}
          type="button"
          role="radio"
          data-testid="shirt-swatch"
          data-value={choice}
          aria-label={choiceName('shirt', choice, choice)}
          aria-checked={index === checked}
          tabIndex={index === tabStop ? 0 : -1}
          onClick={() => choose(index)}
          onKeyDown={(event) => onKeyDown(event, index)}
          className="group grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PersonDot
            color={dotColour({ color: choice, outfit: { shirt: choice, item: 'none' } })}
            className={cn('size-6 transition-transform', index === checked && 'scale-110 ring-ink ring-offset-2 ring-offset-background')}
          />
        </button>
      ))}
    </div>
  )
}
