// Harness of the La baignade unit tests (swim.test.ts, swim-clicks.test.ts, swim-changes.test.ts): the
// scenario built as a living stage would build it, without the backdrop, plus the casts, changes and
// checks the tests share (feet on stage, heads under the bars, no teleport between 60 Hz frames). Each
// frame ends with the engine's outfit pass, as on a living stage (007 R9).
import * as THREE from 'three'
import { STAGE_SKIES } from '@/domain/golden-hour'
import type { ResolvedOutfit } from '@/domain/outfit'
import type { TimedClick } from '@/domain/motion'
import { PERSON_COLORS } from '@/domain/palette'
import { castMember, peopleChange, type CastMember, type PeopleChange } from '@/domain/scene-people'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter, G, mesh, stretch, toon } from '@/features/scenes/engine/characters'
import { dress } from '@/features/scenes/engine/dress'
import { flat } from '@/features/scenes/engine/props'
import { STILL_TIME, type Bounds, type Character, type ScenarioContext } from '@/features/scenes/engine/scenario'
import { swim } from '@/features/scenes/scenarios/swim'
import { overBars } from './outfit-checks'

const HEIGHT = { height: 150, freeHeight: 95 }
export const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  card: { width: 343, height: 220, freeHeight: 160 },
}
export const SIZE_NAMES = Object.keys(SIZES) as (keyof typeof SIZES)[]
/** Longest act loop (two people: 24 s) and a bit. */
export const LOOP = 25

export function castOf(n: number): CastMember[] {
  return Array.from({ length: n }, (_, i) => castMember({ id: `p${i}`, color: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

export interface Direct {
  bounds: Bounds
  /** The scenario's own nodes (characters, leavers, effects), without the backdrop. */
  root: THREE.Group
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

/** Every leaver of a change and of the changes it chains (the living stage passes the latest ones). */
function leftOf(change: PeopleChange | null): string[] {
  return change ? [...change.left, ...leftOf(change.chained)] : []
}

/**
 * The scene on `size`; `outfitOf` dresses a person (by id) whatever its look key says (outfit sweeps).
 */
export function direct(
  cast: readonly CastMember[],
  size: StageSize,
  change: PeopleChange | null = null,
  previous: readonly CastMember[] = [],
  outfitOf?: (personId: string) => ResolvedOutfit | undefined,
): Direct {
  const background = createBackground(new THREE.Group(), 'river', STAGE_SKIES.river, 0.5)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const gone = leftOf(change)
  const leaving = previous.filter((m) => gone.includes(m.personId))
  const ctx: ScenarioContext = {
    key: 'swim',
    seed: 'fest-1',
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`swim:fest-1:${label}`)),
    toon,
    flat,
    G,
    mesh,
    stretch,
    stillTime: STILL_TIME,
    cast,
    leavers: leaving,
    change,
    root,
    makeCharacter(person, options = {}) {
      const leaver = options.leaver === true
      const index = leaver ? (change?.previous.indexOf(person.personId) ?? -1) : cast.findIndex((m) => m.personId === person.personId)
      const outfit = outfitOf?.(person.personId)
      const c = createCharacter(person, index, outfit ? { ...options, outfit } : options)
      made.push(c)
      if (leaver) leavers.push(c)
      root.add(c.root)
      return c
    },
  }
  const stage = swim.build(ctx)
  return {
    bounds,
    root,
    characters: stage.characters,
    leavers,
    pose(time, clicks = []) {
      for (const c of made) c.rest()
      stage.update(
        time,
        clicks.filter((c) => c.time <= time),
      )
      root.updateMatrixWorld(true)
      for (const c of made) dress(c, { time, bounds, water: swim.background.water === true })
    },
  }
}

export const ids = (cast: readonly CastMember[]) => cast.map((m) => m.personId)

/** Cast of n where the person at `k` of n + 1 leaves at `at`. */
export function leaving(n: number, k: number, at: number) {
  const previous = castOf(n + 1)
  const cast = previous.filter((_, i) => i !== k)
  return { previous, cast, change: peopleChange(ids(previous), ids(cast), at) }
}

/** Cast of n where the last person joins at `at`. */
export function joining(n: number, at: number) {
  const cast = castOf(n)
  const previous = cast.slice(0, n - 1)
  return { previous, cast, change: peopleChange(ids(previous), ids(cast), at) }
}

/** Place, facing and tilt (a belly flop or a dive only tilts the body) of every character. */
export function spots(characters: readonly Character[]) {
  return characters.map((c) => ({ x: c.root.position.x, y: c.root.position.y, z: c.root.position.z, yaw: c.root.rotation.y, pitch: c.root.rotation.x, visible: c.root.visible }))
}

/** Seen on the stage: visible and not past a side edge (half a character over it is out of view). */
export function inView(c: Character, b: Bounds): boolean {
  return c.root.visible && Math.abs(c.root.position.x) < b.width / 2 + 0.1
}

/** Problems of the current pose: feet off stage or out of the lake's rows, a head top in the bars band. */
export function problems(d: Direct, time: number, tag: string, feet = true): string[] {
  const found: string[] = []
  const b = d.bounds
  d.characters.forEach((c, i) => {
    if (!c.root.visible) return
    const { x, z } = c.root.position
    if (feet && (x < b.left - 0.05 || x > b.right + 0.05)) found.push(`${tag} t=${time.toFixed(2)} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
    if (feet && (z < b.back - 0.1 || z > 1.5)) found.push(`${tag} t=${time.toFixed(2)} #${i} z ${z.toFixed(2)}`)
    found.push(...overBars(c, b, `${tag} t=${time.toFixed(2)} #${i}`))
  })
  return found
}

/** Step of every visible character (leavers too when asked) between frames 1/60 s apart, over [from, to]. */
export function jumps(d: Direct, from: number, to: number, tag: string, clicks: readonly TimedClick[] = [], withLeavers = false): string[] {
  const found: string[] = []
  const who = withLeavers ? [...d.characters, ...d.leavers] : d.characters
  let last: ReturnType<typeof spots> | null = null
  for (let k = 0; from + k / 60 <= to; k++) {
    const t = from + k / 60
    d.pose(t, clicks)
    const now = spots(who)
    if (last) {
      now.forEach((p, i) => {
        const q = last?.[i]
        const step = q ? Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) : 0
        if (q && p.visible && q.visible && step > 0.2) found.push(`${tag} #${i} t=${t.toFixed(3)} by ${step.toFixed(2)}`)
      })
    }
    last = now
  }
  return found.slice(0, 6)
}
