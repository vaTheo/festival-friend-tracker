// Harness of the La récré unit tests (games.test.ts, games-outfits.test.ts): the scenario built as a
// living stage would build it, without the backdrop (sizes, casts and changes: scene-harness.ts).
import * as THREE from 'three'
import { SCENE_SKIES } from '@/domain/golden-hour'
import type { ItemKey } from '@/domain/outfit'
import type { CastMember, PeopleChange } from '@/domain/scene-people'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds } from '@/features/scenes/engine/bounds'
import { createCharacter } from '@/features/scenes/engine/characters'
import { G, mesh, stretch, toon } from '@/features/scenes/engine/materials'
import { dress } from '@/features/scenes/engine/dress'
import { flat } from '@/features/scenes/engine/prop-materials'
import { STILL_TIME, type Character, type ScenarioContext } from '@/features/scenes/engine/scenario'
import { games } from '@/features/scenes/scenarios/games'
import type { Direct } from './scene-harness'

/** Longest loop of the games (soleil + walk + limbo + walk on a wide stage, 12 people) is under 80 s. */
export const LOOP = 80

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

/** Visible objects of the scene's own (not a character's) named `name`. */
export function shown(d: Direct, name: string): THREE.Object3D[] {
  return d.root.children.filter((o) => o.name === name && o.visible)
}
