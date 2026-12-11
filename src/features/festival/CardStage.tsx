// Card stage (003 Story 5, FR-032, R15, contracts/ui-delta "Festival card stage"): a 160 px sunset box
// at the top of the festival card. On desktop with WebGL the page's second scene engine, kept warm
// between cards (card-engine.ts), draws the festival's living stage there, with its whole cast, once
// the card has painted; phone or no WebGL keep the gradient.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ambianceFor } from '@/domain/ambiance'
import { toIsoDate } from '@/domain/dates'
import type { CastMember } from '@/domain/scene-people'
import { effectiveScene } from '@/domain/scene-pick'
import type { Festival, Person } from '@/domain/types'
import { afterPaint } from '@/features/scenes/after-paint'
import { REDUCED_MOTION_QUERY, SCENES_QUERY, useMediaQuery } from '@/lib/use-media-query'
import { acquireCardEngine, type CardLease } from './card-engine'

type EngineModule = typeof import('@/features/scenes/engine/scene-engine')

interface CardStageProps {
  festival: Festival
  /** The people coming, in display order: the card's cast. */
  attendees: Person[]
}

// The box height (inline style) and the camera's stage bottom: one value for both.
const STAGE_HEIGHT = 160
// Camera fit height (R19 scaling rule): the ground under the dates pill, so the characters stand below it.
const FREE_HEIGHT = 104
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

export function CardStage({ festival, attendees }: CardStageProps) {
  const scenesOn = useMediaQuery(SCENES_QUERY)
  const still = useMediaQuery(REDUCED_MOTION_QUERY)
  const boxRef = useRef<HTMLDivElement>(null)
  const [lease, setLease] = useState<CardLease | null>(null)
  // Read at creation only: a change is applied with `setMode`, without a new context.
  const stillRef = useRef(still)
  const [engineModule, setEngineModule] = useState<EngineModule | null>(null)
  const [unsupported, setUnsupported] = useState(false)
  const [drawn, setDrawn] = useState(false)
  const [width, setWidth] = useState(0)
  // The parent passes a new array on every render: key the cast on its people, not the array.
  const castKey = JSON.stringify(attendees.map((p) => [p.id, p.color, p.name]))
  const cast = useMemo(
    (): CastMember[] => attendees.map((p) => ({ personId: p.id, colour: p.color, name: p.name })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the people, not the array identity
    [castKey],
  )
  const { id, startDate, endDate } = festival
  const ambiance = ambianceFor({ startDate, endDate }, toIsoDate(new Date()))
  const scene = effectiveScene(festival)

  // FR-032: the card content paints first; the engine waits for the open animation, then one frame.
  useEffect(() => {
    const box = boxRef.current
    if (!scenesOn || !box || engineModule || unsupported) return
    let live = true
    afterOpenAnimation(box)
      .then(nextFrame)
      .then(() => (live ? import('@/features/scenes/engine/scene-engine') : null))
      .then((mod) => live && mod && setEngineModule(mod))
      .catch(() => live && setUnsupported(true))
    return () => {
      live = false
    }
  }, [scenesOn, engineModule, unsupported])

  // Second WebGL context of the page (calendar + card, never more): borrowed while the card is open.
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!scenesOn || !engineModule || !box) return
    let leased: CardLease
    try {
      leased = acquireCardEngine(engineModule, stillRef.current ? 'still' : 'running', {
        onState: (_state, ready) => setDrawn(ready),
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
  }, [scenesOn, engineModule])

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

  const withCanvas = scenesOn && engineModule !== null && !unsupported
  const ready = withCanvas ? drawn : !scenesOn || unsupported

  return (
    <div
      ref={boxRef}
      data-testid="card-stage"
      aria-hidden="true"
      data-scenes-ready={String(ready)}
      data-scene={scene}
      style={{ height: STAGE_HEIGHT }}
      className="relative overflow-hidden rounded-2xl bg-(image:--sunset-gradient)"
    />
  )
}
