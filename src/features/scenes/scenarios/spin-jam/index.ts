// Le spin jam (circus and flow arts), scene of feature 006 (SCENE.md next to this file; spike
// scenarios/spin-jam.ts). Every pose is a pure function of (time, cast, change, clicks): the act of
// the group size (acts.ts), wrapped by the people-change walk (change.ts) and the latest click's
// reaction (reactions.ts), its props drawn from the frame (gear.ts); leavers wave and walk off with
// the kit's `goodbye`, coming down first if they were up in the pyramid or a lift.
import * as THREE from 'three'
import { CORAL, SCENE_SKIES, SUN, WHITE } from '@/domain/golden-hour'
import type { Spot, TimedClick } from '@/domain/motion'
import type { PeopleChange } from '@/domain/scene-people'
import { goodbye } from '@/features/scenes/engine/kit'
import { mark } from '@/features/scenes/engine/marks'
import type { Bounds, Character, Scenario, ScenarioContext, Stage } from '@/features/scenes/engine/scenario'
import { clearGear, emptyFrame, type Gear, type MarkKind } from './act-kit'
import { frameAt, liftOf, motionOf, poseActor, settle, SETTLE_S, type Lift, type Motion } from './change'
import { accents, backdrop } from './decor'
import { applyGear, drawFlyers, joinSolo, makeProps, markHands, type Props } from './gear'
import { ambianceSpots } from './layout'
import { easeWarp, poseReaction, resolve, type Cast, type Posed } from './reactions'

/**
 * Acts that set a worn hand item aside (007 FR-011, FR-020), in the order of the "Outfit items"
 * section of SCENE.md, which a unit test compares with this list.
 */
export const TWO_HAND_ACTS = ['juggling', 'club passing', 'prop box', 'poi', 'head rub', 'laughing', 'clapping', 'acro', 'pyramid', 'hoop chain', 'throw and catch', 'fumble', 'cartwheel'] as const

interface Leaver {
  c: Character
  from: Spot
  lift: Lift
}

interface JamState {
  bounds: Bounds
  cast: Cast | null
  leavers: Leaver[]
  lifts: Lift[]
  props: Props | null
  marks: Record<Exclude<MarkKind, 'z'>, THREE.Mesh>
  change: PeopleChange | null
  changeAt: number
  /** Reused every frame: its gears are emptied, never reallocated. */
  posed: Posed
}

const head = new THREE.Vector3()

function build(ctx: ScenarioContext): Stage {
  const { bounds, change } = ctx
  const ids = ctx.cast.map((m) => m.personId)
  const M: Motion | null = ids.length > 0 ? motionOf(ids, change, bounds) : null
  // The old group at the change (the last leaver too): where each leaver waves from.
  const old = M ? M.oldFrame : change && change.previous.length > 0 ? frameAt(motionOf(change.previous, change.chained, bounds), change.at, 0) : null
  const leavers = ctx.leavers.map((person): Leaver => {
    const c = ctx.makeCharacter(person, { leaver: true })
    const a = old?.actors[change?.previous.indexOf(person.personId) ?? -1]
    return { c, from: a ? { x: a.x, z: a.z } : { x: 0, z: 0.3 }, lift: liftOf(c, a) }
  })
  const characters = ctx.cast.map((person) => ctx.makeCharacter(person))
  const marks = { '!': mark('!', SUN), '?': mark('?', WHITE), heart: mark('heart', CORAL) }
  for (const m of Object.values(marks)) {
    m.scale.setScalar(0.3)
    m.visible = false
    ctx.root.add(m)
  }
  const props = M ? makeProps(ctx.root, characters, bounds.characterScale) : null
  const state: JamState = {
    bounds,
    cast: M ? { M, ids, characters, bounds } : null,
    leavers,
    // Where each one stood in height (pyramid, lift) at the change: they come down, never pop.
    lifts: characters.map((c, i) => liftOf(c, M?.oldFrame?.actors[M.diff.previousIndex[i]])),
    props,
    marks,
    change,
    changeAt: change?.at ?? -Infinity,
    posed: { f: emptyFrame(), flyers: [], marks: [], gears: characters.map((): Gear => ({ poi: null, hoop: null })) },
  }
  return {
    characters,
    update: (time, clicks) => update(state, time, clicks),
    dispose: () => props?.dispose(),
  }
}

function update(state: JamState, time: number, clicks: readonly TimedClick[]): void {
  const { bounds, cast: C, props, changeAt } = state
  // Leavers first: the others may look at them.
  for (const l of state.leavers) {
    goodbye(l.c, l.from, time, state.change, bounds)
    settle(l.c, l.lift, time - changeAt)
  }
  for (const m of Object.values(state.marks)) m.visible = false
  if (!C || !props) return
  const { offset, reactions, warp } = resolve(C, time, clicks)
  const f = frameAt(C.M, time, offset)
  if (warp) easeWarp(C.M, f, warp, time, offset)
  const since = time - changeAt
  // The frame is fresh each call: its flyers and marks are the posed ones, no copy needed.
  const P = state.posed
  P.f = f
  P.flyers = f.flyers
  P.marks = f.marks
  for (const g of P.gears) clearGear(g)
  C.characters.forEach((c, i) => {
    poseActor(c, f.actors[i], P.gears[i])
    if (since < SETTLE_S) settle(c, state.lifts[i], since)
  })
  for (const r of reactions) poseReaction(C, P, r, time)
  C.characters.forEach((c, i) => applyGear(c, P.gears[i], props.held[i]))
  markHands(C.characters, P.flyers)
  C.characters.forEach((c, i) => joinSolo(c, P.gears[i], props.held[i], time))
  drawFlyers(props, C.characters, bounds, P.flyers)
  props.chainHoop.visible = f.hoop !== null
  if (f.hoop) props.chainHoop.position.set(f.hoop.x, f.hoop.y, f.hoop.z)
  // A structure click: its "!" goes over the whole structure (over a head it lands on the faces above).
  const high = reactions.find((r) => r.kind === 'warp')?.i ?? -1
  for (const mk of P.marks) {
    if (mk.kind === 'z') continue
    const m = state.marks[mk.kind]
    C.characters[mk.i].headWorld(head)
    const top = bounds.ceiling(head.z) - 0.36
    m.visible = true
    m.position.set(head.x + 0.18, mk.i === high ? top : Math.min(head.y + 0.42, top), head.z)
  }
}

export const spinJam: Scenario = {
  key: 'spin-jam',
  background: { kind: 'circus', sky: SCENE_SKIES['spin-jam'] },
  backdrop,
  accents,
  build,
  ambianceSpots,
}
