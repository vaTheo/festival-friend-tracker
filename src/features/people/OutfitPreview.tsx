// The outfit picker's preview (007 FR-004, FR-005, FR-018, research R22-R23, 009 R11, contracts/ui.md
// "Preview"): the shown look worn by one character on the warm scene engine's `portrait` stage, borrowed like a card
// stage and driven like a hovered one (30 fps). Without WebGL, the same box shows the choices in words.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { choiceName, dotColour, isItemKey, ITEM_DESCRIPTIONS, SHIRT_BARE, SHIRT_WORN } from '@/domain/outfit'
import { castMember, type CastMember } from '@/domain/scene-people'
import type { Person } from '@/domain/types'
import { afterOpenAnimation, nextFrame } from '@/features/scenes/overlay/after-open'
import { acquireWarmEngine, type CardLease } from '@/features/scenes/overlay/card-engine'
import type { SceneStage } from '@/features/scenes/overlay/useStages'
import { REDUCED_MOTION_QUERY, useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'
import { PersonDot } from './PersonDot'

type EngineModule = typeof import('@/features/scenes/engine/scene-engine')

// data-model "Stage": the preview is one more stage of the warm engine, segment -1 like the card's.
const PREVIEW_ID = 'outfit-preview'
const PREVIEW_SEGMENT = -1
const PREVIEW_DAYS = 7
const PREVIEW_DATE = '2027-01-01'

/** What the picker shows: the "Haut" row value (palette hex, another colour or `'bare'`) and its colour. */
export interface ShownLook {
  shirt: string
  colour: string
  item: string
  /** The shown tone (012): the chosen one, else the person's seeded one; always a hex. */
  skin: string
  /** The shown hair colour (019): the chosen one, else the person's seeded one; always a hex. */
  hair: string
}

interface OutfitPreviewProps {
  person: Person
  /** The picker's shown look: the character wears `colour`, or is topless for `'bare'`. */
  look: ShownLook
  className?: string
}

/** "Bonnet de lutin : un bonnet pointu…", or nothing for "Rien" and an unknown item. */
const describe = (item: string): string | null => (isItemKey(item) ? `${choiceName('item', item)} : ${ITEM_DESCRIPTIONS[item]}` : null)

function stageOf(member: CastMember, width: number, height: number): SceneStage {
  const box = { left: 0, top: 0, right: width, bottom: height, festivalId: PREVIEW_ID, segment: PREVIEW_SEGMENT, days: PREVIEW_DAYS, firstDate: PREVIEW_DATE }
  return { box, freeHeight: height, scene: 'portrait', cast: [member], castHere: true, ambiance: 'during' }
}

export function OutfitPreview({ person, look: shown, className }: OutfitPreviewProps) {
  const still = useMediaQuery(REDUCED_MOTION_QUERY)
  const stillRef = useRef(still)
  const boxRef = useRef<HTMLDivElement>(null)
  const [engineModule, setEngineModule] = useState<EngineModule | null>(null)
  const [unsupported, setUnsupported] = useState(false)
  const [lease, setLease] = useState<CardLease | null>(null)
  const [drawn, setDrawn] = useState(false)
  const [size, setSize] = useState({ width: 0, height: 0 })

  // One cast array per look: a new array is a new cast for the engine (a rebuild through setCast).
  const outfit = { shirt: shown.shirt === SHIRT_BARE ? SHIRT_BARE : SHIRT_WORN, item: shown.item, skin: shown.skin, hair: shown.hair }
  const look = castMember({ ...person, color: shown.colour, outfit })
  const lookKey = JSON.stringify(look)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the member's values, not its identity
  const member = useMemo(() => look, [lookKey])

  // The dialog paints first; the engine waits for its open animation, then one frame (006 FR-032).
  useEffect(() => {
    const box = boxRef.current
    if (!box || engineModule || unsupported) return
    let live = true
    afterOpenAnimation(box)
      .then(nextFrame)
      .then(() => (live ? import('@/features/scenes/engine/scene-engine') : null))
      .then((mod) => live && mod && setEngineModule(mod))
      .catch(() => live && setUnsupported(true))
    return () => {
      live = false
    }
  }, [engineModule, unsupported])

  // The page's second WebGL context, shared with the card stage (never visible together).
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!engineModule || !box) return
    let leased: CardLease
    try {
      leased = acquireWarmEngine(engineModule, stillRef.current ? 'still' : 'running', {
        onState: (_state, ready) => setDrawn(ready),
        hovered: true,
      })
    } catch {
      setUnsupported(true)
      return
    }
    box.append(leased.canvas)
    setLease(leased)
    return () => {
      leased.release()
      setLease(null)
      setDrawn(false)
    }
  }, [engineModule])

  useLayoutEffect(() => {
    stillRef.current = still
    lease?.setMode(still ? 'still' : 'running')
  }, [still, lease])

  useLayoutEffect(() => {
    lease?.canvas.classList.toggle('opacity-100', drawn)
  }, [lease, drawn])

  // The box follows the dialog (two columns, or the free height of a phone screen).
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box || !lease) return
    const measure = () => setSize({ width: box.clientWidth, height: box.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [lease])

  // Drawn in the same frame as the change (FR-005: within 100 ms).
  useLayoutEffect(() => {
    if (!lease || size.width === 0 || size.height === 0) return
    lease.setStages([stageOf(member, size.width, size.height)])
  }, [lease, member, size])

  const ready = unsupported || (engineModule !== null && drawn)
  const description = describe(shown.item)

  return (
    <div
      ref={boxRef}
      data-testid="outfit-preview"
      aria-hidden="true"
      data-preview={unsupported ? 'text' : 'webgl'}
      data-scenes-ready={String(ready)}
      data-outfit={`${shown.shirt}|${shown.item}`}
      className={cn('relative overflow-hidden rounded-2xl bg-(image:--sunset-gradient)', className)}
    >
      {unsupported && (
        <div className="absolute inset-0 grid place-items-center p-3">
          <div className="grid max-w-full gap-1.5 rounded-2xl bg-card/90 px-4 py-3 text-center text-sm text-card-foreground shadow-glow">
            <p className="flex items-center justify-center gap-2 font-display text-base">
              <PersonDot color={dotColour({ color: shown.colour, outfit })} className="size-4" />
              {person.name}
            </p>
            <p className="font-medium">{`Haut : ${choiceName('shirt', shown.shirt, shown.colour)} · Accessoire : ${choiceName('item', shown.item)}`}</p>
            {description && <p className="text-muted-foreground">{description}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
