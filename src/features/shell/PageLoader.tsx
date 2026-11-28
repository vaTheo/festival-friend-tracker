// Festive full-page loader (003 T082, owner decision 2026-11-28): a sun rising over the mandala
// covers the first load until the desktop scenes are ready, 5 s at most. It never takes the pointer,
// and never shows on phone, under reduced motion or without WebGL (contracts/ui-delta.md).
import { useCallback, useEffect, useId, useState, type TransitionEvent } from 'react'
import { REDUCED_MOTION_QUERY, SCENES_QUERY, useMediaQuery } from '@/lib/use-media-query'
import { MandalaWeb } from './Mandala'
import { onScenesReady } from './page-ready'

export type LoaderPhase = 'shown' | 'leaving' | 'gone'

/** Past this page age the calendar shows anyway, scenes ready or not (owner: "~5 s"). */
const LOADER_MAX_MS = 5000
/** The fade lasts --dur-glow (700 ms); this bound removes the loader if `transitionend` never comes. */
const FADE_BOUND_MS = 1000
const RAYS = Array.from({ length: 12 }, (_, i) => (i * 360) / 12)

function wanted(): boolean {
  if (typeof window.matchMedia !== 'function' || typeof window.WebGL2RenderingContext === 'undefined') return false
  return (
    window.matchMedia(SCENES_QUERY).matches &&
    !window.matchMedia(REDUCED_MOTION_QUERY).matches &&
    performance.now() < LOADER_MAX_MS
  )
}

/** The loader's phase and the callback ending its fade. */
export function usePageLoader(): [LoaderPhase, () => void] {
  const scenesOn = useMediaQuery(SCENES_QUERY)
  const still = useMediaQuery(REDUCED_MOTION_QUERY)
  const [phase, setPhase] = useState<LoaderPhase>(() => (wanted() ? 'shown' : 'gone'))
  // A live switch to reduced motion or a phone width drops it at once, fade included.
  if (phase !== 'gone' && (!scenesOn || still)) setPhase('gone')
  const gone = useCallback(() => setPhase('gone'), [])

  useEffect(() => {
    if (phase !== 'shown') return
    const leave = () => setPhase((now) => (now === 'shown' ? 'leaving' : now))
    const unsubscribe = onScenesReady((immediate) => (immediate ? setPhase('gone') : leave()))
    const bound = window.setTimeout(leave, Math.max(0, LOADER_MAX_MS - performance.now()))
    // Someone already clicking or typing wants the calendar: step aside, the event goes through.
    window.addEventListener('pointerdown', leave)
    window.addEventListener('keydown', leave)
    return () => {
      unsubscribe()
      window.clearTimeout(bound)
      window.removeEventListener('pointerdown', leave)
      window.removeEventListener('keydown', leave)
    }
  }, [phase])

  useEffect(() => {
    if (phase !== 'leaving') return
    const bound = window.setTimeout(gone, FADE_BOUND_MS)
    return () => window.clearTimeout(bound)
  }, [phase, gone])

  return [phase, gone]
}

interface PageLoaderProps {
  leaving: boolean
  onGone: () => void
}

export function PageLoader({ leaving, onGone }: PageLoaderProps) {
  const sky = useId()
  const ended = (event: TransitionEvent<HTMLDivElement>) => {
    if (leaving && event.target === event.currentTarget) onGone()
  }
  return (
    <div
      data-testid="page-loader"
      role="status"
      data-state={leaving ? 'leaving' : 'shown'}
      onTransitionEnd={ended}
      // pointer-events-none from the first frame: a click meant for the calendar always reaches it.
      className="pointer-events-none fixed inset-0 z-60 grid place-content-center justify-items-center gap-4 overflow-hidden bg-dusk bg-[radial-gradient(ellipse_at_50%_45%,color-mix(in_srgb,var(--magenta)_55%,transparent)_0%,color-mix(in_srgb,var(--berry)_25%,transparent)_38%,transparent_68%)] px-4 transition-opacity duration-(--dur-glow) ease-out data-[state=leaving]:opacity-0"
    >
      <svg aria-hidden="true" viewBox="-120 -110 240 166" className="max-h-[58dvh] w-[clamp(320px,38vw,640px)]">
        <defs>
          <clipPath id={sky}>
            <rect x={-120} y={-110} width={240} height={134} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${sky})`}>
          <g className="origin-center fill-none stroke-[0.7] opacity-70 [transform-box:fill-box] animate-[spin_calc(var(--dur-mandala)/12)_linear_infinite_reverse]">
            <MandalaWeb />
          </g>
          <g className="animate-loader-sunrise">
            <circle r={46} className="fill-sun opacity-40 blur-md" />
            <g className="origin-center stroke-sun stroke-[3] [stroke-linecap:round] [transform-box:fill-box] animate-[spin_calc(var(--dur-mandala)/10)_linear_infinite]">
              {RAYS.map((angle) => (
                <line key={angle} y1={-38} y2={-52} transform={`rotate(${angle})`} />
              ))}
            </g>
            <circle r={30} className="fill-sun" />
          </g>
        </g>
        <line x1={-120} x2={120} y1={24} y2={24} className="stroke-tangerine stroke-2" />
        {/* The sun's reflection on the water, shorter as it gets closer. */}
        <line x1={-60} x2={60} y1={34} y2={34} className="stroke-sun stroke-[3] opacity-60 [stroke-linecap:round]" />
        <line x1={-36} x2={36} y1={43} y2={43} className="stroke-coral stroke-[3] opacity-55 [stroke-linecap:round]" />
        <line x1={-16} x2={16} y1={51} y2={51} className="stroke-magenta stroke-[3] opacity-70 [stroke-linecap:round]" />
      </svg>
      <p className="text-center font-display text-[clamp(28px,2.6vw,44px)] leading-tight text-sand [text-shadow:0_2px_0_var(--magenta),0_0_18px_color-mix(in_srgb,var(--tangerine)_33%,transparent)]">
        Le festival se prépare…
      </p>
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 bg-(image:--sunset-gradient)" />
    </div>
  )
}
