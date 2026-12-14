// La baignade (lake), scene of feature 006 (SCENE.md next to this file; spike scenarios/swim.ts and
// swim/). Alone: toe in, brrr, cannonball, float, shower. Two: a push off the jetty, a splash fight,
// a shoulder ride. Three to five: a queue of silly jumps judged from the water with cards. Six and
// more: synchronised swimming. Click: pushed in (on land), dive and spit (in the water), belly flop
// (in the air). Every pose is a pure function of (time, cast, change, clicks): the act (acts.ts,
// groups.ts), wrapped by the people change (change.ts) and the clicks (reactions.ts), posed by body.ts.
import * as THREE from 'three'
import { SCENE_SKIES, WHITE } from '@/domain/golden-hour'
import type { TimedClick } from '@/domain/motion'
import type { Character, Scenario, ScenarioContext, Stage } from '@/features/scenes/engine/scenario'
import { applyPose } from './body'
import { group, leaverPose, type Group } from './change'
import { accents, backdrop } from './decor'
import { effects, type Effects } from './effects'
import { ambianceSpots, layout } from './layout'
import { poseAt, reactionsAt } from './reactions'

interface SwimState {
  group: Group
  /** Cast index by person id, built once: clicks are mapped every frame. */
  index: ReadonlyMap<string, number>
  characters: Character[]
  leavers: Character[]
  /** The judges' white cards, one per character, in its right hand. */
  cards: THREE.Object3D[]
  fx: Effects
}

function build(ctx: ScenarioContext): Stage {
  const ids = ctx.cast.map((m) => m.personId)
  const index = new Map(ids.map((id, i) => [id, i]))
  const characters = ctx.cast.map((person) => ctx.makeCharacter(person))
  // Who left (any person, the last one too, of this change or of one it chains): never pickable.
  const leavers = ctx.leavers.map((person) => ctx.makeCharacter(person, { leaver: true }))
  // Plain white cards: one geometry, one material, one instanced draw.
  const cards = characters.map((c) => {
    const card = ctx.mesh(ctx.G.box, ctx.toon(WHITE), 0, -0.17, 0.02)
    card.scale.set(0.3, 0.22, 0.02)
    return c.hold(card, 'R')
  })
  const fx = effects(ctx)
  ctx.root.add(...fx.objects)
  const state: SwimState = { group: group(layout(ctx.bounds), ctx.bounds, ids, ctx.change), index, characters, leavers, cards, fx }
  return {
    characters,
    update: (time, clicks) => update(state, time, clicks),
    dispose: () => fx.dispose(),
  }
}

function update(state: SwimState, time: number, clicks: readonly TimedClick[]) {
  const { group: g, characters } = state
  // Leavers first, then the others; a click on someone not in the cast (a leaver) is dropped.
  const gone = state.leavers.map((c) => leaverPose(g, c.id, time))
  gone.forEach((p, k) => applyPose(state.leavers[k], p, time, null))
  const list = reactionsAt(
    g,
    clicks.map((c) => ({ index: state.index.get(c.id) ?? -1, time: c.time })),
    time,
  )
  const poses = characters.map((_, i) => poseAt(g, i, time, list, list.length))
  poses.forEach((p, i) => applyPose(characters[i], p, time, state.cards[i]))
  state.fx.draw(time, [...poses, ...gone])
}

export const swim: Scenario = {
  key: 'swim',
  background: { kind: 'river', water: true, sky: SCENE_SKIES.swim },
  backdrop,
  accents,
  build,
  ambianceSpots,
}
