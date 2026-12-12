// La récré (games), a meadow by a lake (SCENE.md next to this file; spike scenarios/games.ts). Alone:
// bubbles then a ribbon; two: frisbee then rock-paper-scissors; three to five: chat perché on the
// mushrooms; six and more: "1, 2, 3, soleil" then limbo. Every pose is a pure function of (time,
// cast, change, clicks): the game of the group size, wrapped by the people-change walk and the click
// (reactions.ts, clicks.ts), posed on the characters with its props (props.ts); leavers wave and
// walk off with the kit's `goodbye`.
import { clamp, easeInOut, lerp, type TimedClick } from '@/domain/motion'
import type { Accessory } from '@/features/scenes/engine/characters'
import { goodbye } from '@/features/scenes/engine/kit'
import type { Character, Scenario, ScenarioContext, Stage } from '@/features/scenes/engine/scenario'
import { accents, backdrop } from './decor'
import { ambianceSpots, layout } from './layout'
import { createProps, disposeProps, drawProps, type Props } from './props'
import { EXIT_Z, groupFrame, leaveSpec, leaverFrom, makeGroup, type Group, type World } from './reactions'

/** No top hats here: in a crowd they hide the heads behind and the marks above. */
const LOOKS: readonly Accessory[] = ['none', 'bandana', 'crown', 'none']

interface GamesState {
  ctx: ScenarioContext
  group: Group
  characters: Character[]
  leavers: Character[]
  props: Props
}

function lookOf(ctx: ScenarioContext, id: string): Accessory {
  return LOOKS[Math.floor(ctx.rng(`look:${id}`)() * LOOKS.length)]
}

function build(ctx: ScenarioContext): Stage {
  const L = layout(ctx.bounds)
  const characters = ctx.cast.map((person) => ctx.makeCharacter(person, { accessory: lookOf(ctx, person.personId) }))
  // Who left (any person, the last one too): drawn, waving, walking off; never in `characters`.
  const leavers = ctx.leavers.map((person) => ctx.makeCharacter(person, { leaver: true, accessory: lookOf(ctx, person.personId) }))
  const world: World = { L, rng: ctx.rng, plans: new Map() }
  const group = makeGroup(
    world,
    ctx.cast.map((m) => m.personId),
    ctx.change,
  )
  const state: GamesState = { ctx, group, characters, leavers, props: createProps(ctx, characters) }
  return {
    characters,
    update: (time, clicks) => update(state, time, clicks),
    dispose: () => disposeProps(state.props),
  }
}

function update(state: GamesState, time: number, clicks: readonly TimedClick[]) {
  const { group, ctx } = state
  for (const c of state.leavers) {
    const from = leaverFrom(group, c.id, clicks)
    if (!from) {
      c.root.visible = false
      continue
    }
    const u = goodbye(c, from, time, ctx.change, ctx.bounds, leaveSpec(group, from))
    // Off along the open front strip, in front of the trees and tents at the sides.
    if (u > 0) c.root.position.z = lerp(from.z, EXIT_Z, easeInOut(clamp(u * 3)))
  }
  const f = groupFrame(group, time, clicks)
  f.acts.forEach((a, i) => {
    const c = state.characters[i]
    c.place(a.x, a.z).face(a.yaw)
    a.pose?.(c)
    if (a.y) c.root.position.y += a.y
  })
  drawProps(state.props, f, time)
}

export const games: Scenario = {
  key: 'games',
  background: { kind: 'river' },
  backdrop,
  accents,
  build,
  ambianceSpots,
}
