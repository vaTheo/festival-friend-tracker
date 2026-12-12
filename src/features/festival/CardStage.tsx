// Card stage (003 Story 5, 006 FR-033, R18, contracts/ui.md "Festival card"): a 220 px sunset box at
// the top of the festival card. With WebGL, on every width (T129), the page's second scene engine, kept
// warm between cards (card-engine.ts), draws the festival's living stage there, with its whole cast,
// once the card has painted; without WebGL the gradient stays. A click or tap on one of its characters
// plays its reaction and names it, as on the calendar (FR-019, FR-020, R10: larger card pick radius).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { castMember, outfitsMarker, type CastMember } from '@/domain/scene-people'
import { effectiveScene } from '@/domain/scene-pick'
import type { Festival, Person } from '@/domain/types'
import { afterPaint } from '@/features/scenes/after-paint'
import type { SceneHit } from '@/features/scenes/engine/scene-engine'
import { useAmbiance } from '@/features/scenes/ambiance-store'
import { CLICK_BUBBLE_MS, NameBubbles, sameTarget, type BubbleTarget } from '@/features/scenes/NameBubbles'
import { REDUCED_MOTION_QUERY, useMediaQuery } from '@/lib/use-media-query'
import { acquireWarmEngine, type CardLease } from './card-engine'

type EngineModule = typeof import('@/features/scenes/engine/scene-engine')

interface CardStageProps {
  festival: Festival
  /** The people coming, in display order: the card's cast. */
  attendees: Person[]
}

// The box height (inline style) and the camera's stage bottom: one value for both.
const STAGE_HEIGHT = 220
// Camera fit height (R19 scaling rule): the ground under the dates pill (56 px), so the characters stand below it.
const FREE_HEIGHT = 164
// data-model "Stage": the card stage is one more stage, a week wide, segment -1.
const CARD_DAYS = 7
const CARD_SEGMENT = -1

/** Resolves once the sheet around `el` has finished its open animation (instant under reduced motion). */
function afterOpenAnimation(el: HTMLElement): Promise<void> {
  const sheet = el.closest<HTMLElement>('[data-slot="sheet-content"]')
  const running = typeof sheet?.getAnimations === 'function' ? sheet.getAnimations() : []
  return Promise.all(running.map((animation) => animation.finished.catch(() => undefined))).then(() => undefined)
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

/** The character under the pointer of `event`, in the stage box's coordinates; null when none. */
function hitAt(lease: CardLease | null, event: PointerEvent<HTMLElement>): SceneHit | null {
  const box = event.currentTarget.getBoundingClientRect()
  return lease?.pick(event.clientX - box.left, event.clientY - box.top) ?? null
}

const targetOf = (hit: SceneHit | null): BubbleTarget | null => hit && { key: hit.key, personId: hit.personId }

export function CardStage({ festival, attendees }: CardStageProps) {
  const still = useMediaQuery(REDUCED_MOTION_QUERY)
  const boxRef = useRef<HTMLDivElement>(null)
  const [lease, setLease] = useState<CardLease | null>(null)
  // Read at creation only: a change is applied with `setMode`, without a new context.
  const stillRef = useRef(still)
  const [engineModule, setEngineModule] = useState<EngineModule | null>(null)
  const [unsupported, setUnsupported] = useState(false)
  const [drawn, setDrawn] = useState(false)
  const [width, setWidth] = useState(0)
  // The card's one stage: its click reaction (`data-reaction`), and the hovered and clicked names.
  const [reaction, setReaction] = useState<string | null>(null)
  const [hover, setHover] = useState<BubbleTarget | null>(null)
  const [clicked, setClicked] = useState<BubbleTarget | null>(null)
  const clickTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(clickTimer.current), [])
  // The parent passes a new array on every render: key the cast on its people (look included, so a
  // saved outfit redraws them, 007 R18), not the array.
  const members = attendees.map(castMember)
  const castKey = JSON.stringify(members)
  const cast = useMemo(
    (): CastMember[] => members,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the people, not the array identity
    [castKey],
  )
  const { id, startDate } = festival
  const ambiance = useAmbiance(festival)
  const scene = effectiveScene(festival)

  // FR-032: the card content paints first; the engine waits for the open animation, then one frame.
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

  // Second WebGL context of the page (calendar + card, never more): borrowed while the card is open.
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!engineModule || !box) return
    let leased: CardLease
    try {
      leased = acquireWarmEngine(engineModule, stillRef.current ? 'still' : 'running', {
        onState: (_state, ready) => setDrawn(ready),
        onStatus: (statuses) => setReaction([...statuses.values()][0]?.reaction ?? null),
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
      setReaction(null)
    }
  }, [engineModule])

  useLayoutEffect(() => {
    stillRef.current = still
    lease?.setMode(still ? 'still' : 'running')
  }, [still, lease])

  // The canvas is the engine's, outside React: its opacity follows the first complete draw here.
  useLayoutEffect(() => {
    lease?.canvas.classList.toggle('opacity-100', drawn)
  }, [lease, drawn])

  // The sheet width follows the window: the stage box follows the canvas.
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box || !engineModule) return
    setWidth(box.clientWidth)
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [engineModule])

  // The lease and width of the last setStages: a new cast under both is a "Je viens" toggle.
  const placed = useRef<{ lease: CardLease; width: number } | null>(null)
  useLayoutEffect(() => {
    if (!lease || width === 0) return
    const box = { left: 0, top: 0, right: width, bottom: STAGE_HEIGHT, festivalId: id, segment: CARD_SEGMENT, days: CARD_DAYS, firstDate: startDate }
    const stages = [{ box, freeHeight: FREE_HEIGHT, scene, cast, castHere: true, ambiance }]
    const toggled = placed.current?.lease === lease && placed.current.width === width
    placed.current = { lease, width }
    // T083: the toggled label paints first; the walk-in or farewell starts in the next task.
    if (toggled) return afterPaint(() => lease.setStages(stages))
    lease.setStages(stages)
  }, [lease, width, cast, ambiance, id, startDate, scene])

  const ready = engineModule !== null && !unsupported ? drawn : unsupported
  const headOf = useCallback((key: string, personId: string) => lease?.head(key, personId) ?? null, [lease])
  // The next press replaces the name, or clears it when it is not on a character (as on the calendar).
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return
    const hit = hitAt(lease, event)
    clearTimeout(clickTimer.current)
    setClicked(targetOf(hit))
    if (!hit || !lease) return
    lease.click(hit)
    clickTimer.current = setTimeout(() => setClicked(null), CLICK_BUBBLE_MS)
  }
  // Touch has no hover.
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return
    const next = targetOf(hitAt(lease, event))
    setHover((before) => (sameTarget(before, next) ? before : next))
  }

  return (
    <div
      ref={boxRef}
      data-testid="card-stage"
      aria-hidden="true"
      data-scenes-ready={String(ready)}
      data-scene={scene}
      data-ambiance={ambiance}
      data-characters={cast.length}
      data-outfits={outfitsMarker(cast)}
      data-reaction={reaction ?? undefined}
      style={{ height: STAGE_HEIGHT }}
      className="relative overflow-hidden rounded-2xl bg-(image:--sunset-gradient)"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHover(null)}
    >
      <NameBubbles target={hover ?? clicked} people={attendees} headOf={headOf} />
    </div>
  )
}
