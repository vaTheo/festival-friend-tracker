// Card stage (003 Story 5, FR-032, R15, contracts/ui-delta "Festival card stage"): a 160 px sunset box
// at the top of the festival card. On desktop with WebGL a second, short-lived scene engine draws the
// festival's larger stage there once the card has painted; phone or no WebGL keep the gradient.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { sceneSpec } from '@/domain/scene-spec'
import type { Festival } from '@/domain/types'
import type { SceneEngine } from '@/features/scenes/engine/scene-engine'
import { detailOf, type DetailLevel } from '@/features/scenes/governor'
import { REDUCED_MOTION_QUERY, SCENES_QUERY, useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'

type EngineModule = typeof import('@/features/scenes/engine/scene-engine')

interface CardStageProps {
  festival: Festival
  /** Exact `Person.color` of the people coming, in display order. */
  attendeeColors: string[]
}

// The box height (inline style) and the camera's stage bottom: one value for both.
const STAGE_HEIGHT = 160
// Camera fit height (R19 scaling rule): the ground under the dates pill, so the characters stand
// below it and the kind's card cap (16 dancers, 8 acts, 9 campers) fits across the sheet width
// instead of 3 oversized ones.
const FREE_HEIGHT = 104
// data-model "SceneInput": the card stage is a whole week wide (count rule up to the kind's card cap).
const CARD_DAYS = 7
const CARD_SEGMENT = -1

/** Resolves once the sheet around `el` has finished its open animation (instant under reduced motion). */
function afterOpenAnimation(el: HTMLElement): Promise<void> {
  const sheet = el.closest<HTMLElement>('[data-slot="sheet-content"]')
  const running = typeof sheet?.getAnimations === 'function' ? sheet.getAnimations() : []
  return Promise.all(running.map((animation) => animation.finished.catch(() => undefined))).then(() => undefined)
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

export function CardStage({ festival, attendeeColors }: CardStageProps) {
  const scenesOn = useMediaQuery(SCENES_QUERY)
  const still = useMediaQuery(REDUCED_MOTION_QUERY)
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engine = useRef<SceneEngine | null>(null)
  // Read at creation only: a change is applied with `setMode`, without a new context.
  const stillRef = useRef(still)
  const [engineModule, setEngineModule] = useState<EngineModule | null>(null)
  const [unsupported, setUnsupported] = useState(false)
  const [drawn, setDrawn] = useState(false)
  const [detail, setDetail] = useState<DetailLevel>(0)
  const [width, setWidth] = useState(0)
  const { maxCharacters } = detailOf(detail)
  // The parent passes a new array on every render: key the spec on the colours, not the array.
  const colorKey = attendeeColors.join(' ')
  const { id, camping, musicStyle, startDate } = festival
  const spec = useMemo(
    () =>
      sceneSpec({
        festivalId: id,
        camping,
        musicStyle,
        attendeeColors: colorKey ? colorKey.split(' ') : [],
        segment: CARD_SEGMENT,
        days: CARD_DAYS,
        maxCharacters,
      }),
    [id, camping, musicStyle, colorKey, maxCharacters],
  )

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

  // Second WebGL context of the page (calendar + card, never more): it lives as long as the card.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!scenesOn || !engineModule || !canvas) return
    try {
      engine.current = engineModule.createSceneEngine(canvas, {
        mode: stillRef.current ? 'still' : 'running',
        onState: (_state, ready) => setDrawn(ready),
        onDetail: setDetail,
        prewarm: false,
      })
    } catch {
      setUnsupported(true)
      return
    }
    return () => {
      engine.current?.dispose()
      engine.current = null
      setDrawn(false)
      setDetail(0)
    }
  }, [scenesOn, engineModule])

  useLayoutEffect(() => {
    stillRef.current = still
    engine.current?.setMode(still ? 'still' : 'running')
  }, [still])

  // The sheet width follows the window: the stage box follows the canvas.
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box || !engineModule) return
    setWidth(box.clientWidth)
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [engineModule])

  useLayoutEffect(() => {
    if (!engine.current || width === 0) return
    const box = { left: 0, top: 0, right: width, bottom: STAGE_HEIGHT, festivalId: id, segment: CARD_SEGMENT, days: CARD_DAYS, firstDate: startDate }
    engine.current.setStages([{ box, freeHeight: FREE_HEIGHT, spec }], 0)
  }, [engineModule, width, spec, id, startDate])

  const withCanvas = scenesOn && engineModule !== null && !unsupported
  const ready = withCanvas ? drawn : !scenesOn || unsupported

  return (
    <div
      ref={boxRef}
      data-testid="card-stage"
      aria-hidden="true"
      data-scenes-ready={String(ready)}
      style={{ height: STAGE_HEIGHT }}
      className="relative overflow-hidden rounded-2xl bg-(image:--sunset-gradient)"
    >
      {withCanvas && (
        <canvas
          ref={canvasRef}
          role="presentation"
          className={cn(
            'absolute inset-0 size-full opacity-0 transition-opacity duration-(--dur-glow)',
            drawn && 'opacity-100',
          )}
        />
      )}
    </div>
  )
}
