// Header decoration (003 FR-003, FR-020, R19): abstract string-art webs only, never devotional imagery.

// Chord from point i to point i + skip on a circle of n points: the classic string-art web.
function web(n: number, skip: number, radius: number): string {
  let d = ''
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const b = ((i + skip) / n) * Math.PI * 2
    d += `M${(Math.cos(a) * radius).toFixed(1)} ${(Math.sin(a) * radius).toFixed(1)}`
    d += `L${(Math.cos(b) * radius).toFixed(1)} ${(Math.sin(b) * radius).toFixed(1)}`
  }
  return d
}

// Built once at module load, so a header re-render never recomputes the geometry.
const OUTER_WEB = web(24, 9, 95)
const INNER_WEB = web(12, 4, 55)

// The global reduced-motion block in index.css cuts both turns to one 0.01ms spin, ending where it began.
const BASE = 'pointer-events-none absolute top-1/2 fill-none stroke-[0.7] max-[700px]:hidden'
const LARGE = `${BASE} left-[250px] -mt-[130px] size-[260px] opacity-42 animate-[spin_var(--dur-mandala)_linear_infinite]`
const SMALL = `${BASE} right-[330px] -mt-[90px] size-[180px] opacity-25 animate-[spin_calc(var(--dur-mandala)*0.75)_linear_infinite_reverse]`

/** The string-art web alone (viewBox -100 -100 200 200), shared with the page loader (T082). */
export function MandalaWeb() {
  return (
    <>
      <path className="stroke-sun" d={OUTER_WEB} />
      <path className="stroke-tangerine" d={INNER_WEB} />
      <circle className="stroke-sun" r={95} />
      <circle className="stroke-magenta" r={55} />
      <circle className="stroke-sun" r={18} />
    </>
  )
}

/** Two counter-turning webs, absolutely placed: the parent header must be `relative overflow-hidden`. */
export function Mandala() {
  return (
    <>
      <svg data-testid="header-mandala" aria-hidden="true" viewBox="-100 -100 200 200" className={LARGE}>
        <MandalaWeb />
      </svg>
      <svg aria-hidden="true" viewBox="-100 -100 200 200" className={SMALL}>
        <MandalaWeb />
      </svg>
    </>
  )
}
