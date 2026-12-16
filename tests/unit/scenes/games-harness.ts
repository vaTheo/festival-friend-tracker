// Harness of the La récré unit tests (games.test.ts, games-outfits.test.ts): the scenario built as a
// living stage would build it, without the backdrop, plus the casts and changes both files share.
import * as THREE from 'three'
import { SCENE_SKIES } from '@/domain/golden-hour'
import type { TimedClick } from '@/domain/motion'
import type { ItemKey } from '@/domain/outfit'
import { PERSON_COLORS } from '@/domain/palette'
import { castMember, peopleChange, type CastMember, type PeopleChange } from '@/domain/scene-people'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter, G, mesh, stretch, toon } from '@/features/scenes/engine/characters'
import { dress } from '@/features/scenes/engine/dress'
import { flat } from '@/features/scenes/engine/props'
import { STILL_TIME, type Bounds, type Character, type ScenarioContext } from '@/features/scenes/engine/scenario'
import { games } from '@/features/scenes/scenarios/games'

const HEIGHT = { height: 150, freeHeight: 95 }
/** A phone one-day cell is about 90 px at the cast minimum; 170 px was the spike's one day. */
export const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  card: { width: 343, height: 220, freeHeight: 160 },
}
/** Longest loop of the games (soleil + walk + limbo + walk on a wide stage, 12 people) is under 80 s. */
export const LOOP = 80

export function castOf(n: number): CastMember[] {
  return Array.from({ length: n }, (_, i) => castMember({ id: `p${i}`, color: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

export const ids = (cast: readonly CastMember[]) => cast.map((m) => m.personId)

export interface Direct {
  bounds: Bounds
  root: THREE.Group
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

/** Item of the character at `index` (cast order), or null: plain. */
export type Wearing = (index: number) => ItemKey | null

/**
 * The scenario built as a living stage would build it, without the backdrop (fast enough for 60 Hz
 * sampling). With `wearing`, each pose ends with the stage's `dress` pass (007 R9).
 */
export function direct(cast: readonly CastMember[], size: StageSize, change: PeopleChange | null = null, previous: readonly CastMember[] = [], wearing: Wearing | null = null): Direct {
  const background = createBackground(new THREE.Group(), 'river', SCENE_SKIES.games)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const leaving = change ? previous.filter((m) => change.left.includes(m.personId)) : []
  const ctx: ScenarioContext = {
    key: 'games',
    seed: 'fest-1',
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`games:fest-1:${label}`)),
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
      const item = wearing?.(Math.max(0, index))
      const c = createCharacter(person, index, item ? { ...options, outfit: { shirt: person.colour, item, skin: null, hair: null } } : options)
      made.push(c)
      if (leaver) leavers.push(c)
      root.add(c.root)
      return c
    },
  }
  const stage = games.build(ctx)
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
      if (wearing) for (const c of made) dress(c, { time, bounds, water: false })
    },
  }
}

/** Cast of n + 1 where the person at `k` leaves at `at`. */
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

/** Visible objects of the scene's own (not a character's) named `name`. */
export function shown(d: Direct, name: string): THREE.Object3D[] {
  return d.root.children.filter((o) => o.name === name && o.visible)
}
