// Harness of the Le spin jam unit tests (spin-jam.test.ts, spin-jam-clicks.test.ts,
// spin-jam-changes.test.ts): the scenario built as a living stage would build it, without the
// backdrop, plus the casts, changes and checks the tests share (feet on stage, heads under the bars,
// no teleport between 60 Hz frames).
import * as THREE from 'three'
import { STAGE_SKIES } from '@/domain/golden-hour'
import type { TimedClick } from '@/domain/motion'
import { PERSON_COLORS } from '@/domain/palette'
import { peopleChange, type CastMember, type PeopleChange } from '@/domain/scene-people'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter, G, mesh, stretch, toon } from '@/features/scenes/engine/characters'
import { flat } from '@/features/scenes/engine/props'
import { STILL_TIME, type Bounds, type Character, type ScenarioContext } from '@/features/scenes/engine/scenario'
import { spinJam } from '@/features/scenes/scenarios/spin-jam'

const HEIGHT = { height: 150, freeHeight: 95 }
export const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  // Phone card: "medium" by width class, but too few world units for the full meadow.
  card: { width: 343, height: 220, freeHeight: 160 },
}
export const SIZE_NAMES = Object.keys(SIZES) as (keyof typeof SIZES)[]
/** Head radius over the head centre, accessory included. */
const HEAD_TOP = 0.33
/** Longest act loop sampled (the 15-people pyramid and hoop chain: about 31 s). */
export const LOOP = 32

export function castOf(n: number, colourShift = 0): CastMember[] {
  return Array.from({ length: n }, (_, i) => ({ personId: `p${i}`, colour: PERSON_COLORS[(i + colourShift) % PERSON_COLORS.length], name: `P${i}` }))
}

export interface Direct {
  bounds: Bounds
  root: THREE.Group
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

/** The scenario built as a living stage would build it, without the backdrop (fast enough for 60 Hz sampling). */
export function direct(cast: readonly CastMember[], size: StageSize, change: PeopleChange | null = null, previous: readonly CastMember[] = []): Direct {
  const background = createBackground(new THREE.Group(), 'circus', STAGE_SKIES.circus, 0.5)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const leaving = change ? previous.filter((m) => change.left.includes(m.personId)) : []
  const ctx: ScenarioContext = {
    key: 'spin-jam',
    seed: 'fest-1',
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`spin-jam:fest-1:${label}`)),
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
      const c = createCharacter(person, index, options)
      made.push(c)
      if (leaver) leavers.push(c)
      root.add(c.root)
      return c
    },
  }
  const stage = spinJam.build(ctx)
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
    },
  }
}

export function change(previous: readonly CastMember[], cast: readonly CastMember[], at: number, running: PeopleChange | null = null): PeopleChange {
  const c = peopleChange(
    previous.map((m) => m.personId),
    cast.map((m) => m.personId),
    at,
    running,
  )
  if (!c) throw new Error('no change')
  return c
}

/** Cast of n + 1 where the person at `k` leaves at `at`. */
export function leaving(n: number, k: number, at: number) {
  const previous = castOf(n + 1)
  const cast = previous.filter((_, i) => i !== k)
  return { previous, cast, change: change(previous, cast, at) }
}

/** Cast of n where the last person joins at `at`. */
export function joining(n: number, at: number) {
  const cast = castOf(n)
  const previous = cast.slice(0, n - 1)
  return { previous, cast, change: change(previous, cast, at) }
}

/** A fourth friend joins at `at`, and the second leaves at `at + 0.5` while the walk-in still runs. */
export function chained(at: number) {
  const three = castOf(3)
  const four = castOf(4)
  const join = change(three, four, at)
  const cast = four.filter((m) => m.personId !== 'p1')
  return { join, four, cast, change: change(four, cast, at + 0.5, join) }
}

export function spots(characters: readonly Character[]) {
  return characters.map((c) => ({ x: c.root.position.x, y: c.root.position.y, z: c.root.position.z, yaw: c.root.rotation.y, visible: c.root.visible }))
}

export function instanced(root: THREE.Object3D, name: string): THREE.InstancedMesh {
  const found = root.getObjectByName(name)
  if (!(found instanceof THREE.InstancedMesh)) throw new Error(`no ${name}`)
  return found
}

const head = new THREE.Vector3()

/** Problems of the current pose: feet off stage or off the rows, a head top in the bars band. */
export function problems(d: Direct, time: number, tag: string): string[] {
  const found: string[] = []
  const b = d.bounds
  d.characters.forEach((c, i) => {
    const { x, z } = c.root.position
    if (x < b.left - 0.05 || x > b.right + 0.05) found.push(`${tag} t=${time.toFixed(2)} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
    if (z < b.back - 0.1 || z > b.front + 0.1) found.push(`${tag} t=${time.toFixed(2)} #${i} z ${z.toFixed(2)}`)
    c.headWorld(head)
    if (head.y + HEAD_TOP > b.ceiling(head.z) + 0.02) found.push(`${tag} t=${time.toFixed(2)} #${i} head top ${(head.y + HEAD_TOP).toFixed(2)} over ${b.ceiling(head.z).toFixed(2)}`)
  })
  return found
}

/**
 * Horizontal step of every visible cast member between frames 1/60 s apart, over [from, to]; with
 * `settledFrom`, also the bounds problems of every frame from that time on.
 */
export function jumps(d: Direct, from: number, to: number, tag: string, clicks: readonly TimedClick[] = [], settledFrom = Infinity): string[] {
  const found: string[] = []
  let last: ReturnType<typeof spots> | null = null
  for (let k = 0; from + k / 60 <= to; k++) {
    const t = from + k / 60
    d.pose(t, clicks)
    const now = spots(d.characters)
    if (last) {
      now.forEach((p, i) => {
        const q = last?.[i]
        if (q && p.visible && q.visible && Math.hypot(p.x - q.x, p.z - q.z) > 0.2) found.push(`${tag} #${i} t=${t.toFixed(3)} by ${Math.hypot(p.x - q.x, p.z - q.z).toFixed(2)}`)
      })
    }
    if (t >= settledFrom) found.push(...problems(d, t, tag))
    last = now
  }
  return found
}
