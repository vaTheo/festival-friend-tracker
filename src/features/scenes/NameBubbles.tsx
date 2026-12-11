// Name bubble above a character's head (FR-020, research R11): a React layer at z-20 of the calendar's
// isolate wrapper, so it paints over the bars the z-0 canvas hides under. Decoration only: hidden from
// assistive technology, never focusable, never takes the pointer. The head moves (walks, scrolls), so
// the position is written to the element every frame, not through React state.
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Person } from '@/domain/types'

/** Top of a drawn head in the scroller's coordinates, as the overlay root measures them. */
export interface HeadPoint {
  x: number
  y: number
}

/** The character a bubble belongs to: its stage key and the person. */
export interface BubbleTarget {
  key: string
  personId: string
}

/** A bubble shown by a click or tap leaves after this long if no other press or hover replaces it (touch has no hover to clear it). */
export const CLICK_BUBBLE_MS = 3000

export const sameTarget = (a: BubbleTarget | null, b: BubbleTarget | null) => a?.key === b?.key && a?.personId === b?.personId

interface NameBubblesProps {
  target: BubbleTarget | null
  people: readonly Person[]
  /** Where that character's head is now; null while it is not drawn (left, scrolled under the header). */
  headOf(key: string, personId: string): HeadPoint | null
}

// Gap between the top of the head and the bubble, px.
const GAP = 6

function place(el: HTMLElement, head: HeadPoint | null) {
  if (head) el.style.transform = `translate(${head.x}px, ${head.y}px) translate(-50%, calc(-100% - ${GAP}px))`
  el.style.visibility = head ? 'visible' : 'hidden'
}

export function NameBubbles({ target, people, headOf }: NameBubblesProps) {
  const ref = useRef<HTMLDivElement>(null)
  const name = target ? people.find((p) => p.id === target.personId)?.name : undefined
  const shown = target !== null && name !== undefined

  // Placed before paint (no frame at the corner), then followed until the target goes away.
  useLayoutEffect(() => {
    const el = ref.current
    if (!shown || !el) return
    const { key, personId } = target
    place(el, headOf(key, personId))
  }, [shown, target, headOf])
  useEffect(() => {
    if (!shown) return
    const { key, personId } = target
    let frame = 0
    const follow = () => {
      if (ref.current) place(ref.current, headOf(key, personId))
      frame = requestAnimationFrame(follow)
    }
    frame = requestAnimationFrame(follow)
    return () => cancelAnimationFrame(frame)
  }, [shown, target, headOf])

  if (!shown) return null
  return (
    <div aria-hidden="true" data-testid="scene-name-layer" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <div
        ref={ref}
        data-testid="scene-name-bubble"
        aria-hidden="true"
        style={{ visibility: 'hidden' }}
        className="absolute top-0 left-0 max-w-40 truncate rounded-xl bg-dusk/90 px-2.5 py-1 text-sm font-semibold whitespace-nowrap text-background shadow-sm"
      >
        {name}
      </div>
    </div>
  )
}
