// Le cercle (dancefloor), scene 1 of feature 006 (SCENE.md next to this file; spike
// scenarios/dance-circle.ts). Every pose is a pure function of (time, cast, change, clicks): the act
// of the group size (acts.ts), wrapped by the people-change walk and the click solo (reactions.ts),
// posed on the characters (pose.ts); leavers wave and walk off with the kit's `goodbye`.
import * as THREE from 'three'
import { INK, SCENE_SKIES, SUN } from '@/domain/golden-hour'
import { TAU, type TimedClick } from '@/domain/motion'
import type { PeopleChange } from '@/domain/scene-people'
import { goodbye, GOODBYE_WAVE_S, swarm, type Swarm } from '@/features/scenes/engine/kit'
import { mark } from '@/features/scenes/engine/marks'
import { starGeometry } from '@/features/scenes/engine/props'
import type { Bounds, Character, Scenario, ScenarioContext, Stage } from '@/features/scenes/engine/scenario'
import { plan, type Actor, type Plan } from './acts'
import { accents, backdrop } from './decor'
import { ambianceSpots, landmarks, toward } from './layout'
import { aimArm, applyPose } from './pose'
import { changePlan, indexClicks, scene, type ChangePlan } from './reactions'

/** Step used to measure speed by finite difference (pure: two evaluations of the same function). */
const DT = 0.08
/** Most sparks shown at once (one instanced draw). */
const SPARKS = 40
/** Sparks per burst. */
const BURST = 5

interface DanceState {
  bounds: Bounds
  plan: Plan
  ids: string[]
  change: PeopleChange | null
  characters: Character[]
  leavers: Character[]
  phases: number[]
  question: THREE.Mesh
  bang: THREE.Mesh
  sparks: Swarm
  sparkGeometry: THREE.BufferGeometry
  /** The change walk for the clicks made before the change (`key`): recomputed only when they differ. */
  cached: { key: string; plan: ChangePlan } | null
}

const tmp = new THREE.Vector3()
const head = new THREE.Vector3()

function build(ctx: ScenarioContext): Stage {
  const L = landmarks(ctx.bounds)
  const characters = ctx.cast.map((person) => ctx.makeCharacter(person))
  // Who left (any person, the last one too): drawn, waving, walking off; never in `characters`.
  const leavers = ctx.leavers.map((person) => ctx.makeCharacter(person, { leaver: true }))
  // Dark ink reads against the pink dusk sky (sand and sun marks vanished in it at 44 px).
  const question = mark('?', INK)
  const bang = mark('!', INK)
  for (const m of [question, bang]) {
    m.scale.setScalar(0.34)
    ctx.root.add(m)
  }
  const sparkGeometry = starGeometry(0.09, 0.035)
  const sparks = swarm(SPARKS, ctx.flat(SUN), sparkGeometry)
  ctx.root.add(sparks.object)
  const state: DanceState = {
    bounds: ctx.bounds,
    plan: plan(L, ctx.cast.length),
    ids: ctx.cast.map((m) => m.personId),
    change: ctx.change,
    characters,
    leavers,
    // Per person, not per place: a friend keeps its beat when someone joins.
    phases: ctx.cast.map((m) => ctx.rng(`phase:${m.personId}`)() * 2),
    question,
    bang,
    sparks,
    sparkGeometry,
    cached: null,
  }
  return {
    characters,
    update: (time, clicks) => update(state, time, clicks),
    dispose() {
      sparks.dispose()
      sparkGeometry.dispose()
    },
  }
}

/** The running change walk; the old scene at the change only depends on the clicks made before it. */
function changeOf(state: DanceState, clicks: readonly TimedClick[]): ChangePlan | null {
  const { change } = state
  if (!change) return null
  const key = clicks
    .filter((c) => c.time < change.at)
    .map((c) => `${c.id}@${c.time}`)
    .join(',')
  if (state.cached?.key !== key) state.cached = { key, plan: changePlan(state.plan, change, state.ids, clicks) }
  return state.cached.plan
}

function update(state: DanceState, time: number, clicks: readonly TimedClick[]) {
  const { bounds, characters } = state
  const C = changeOf(state, clicks)
  if (C && state.change) {
    const towards = { x: state.plan.L.cx, z: state.plan.L.cz }
    for (const c of state.leavers) {
      const l = C.leavers.find((leaver) => leaver.id === c.id)
      if (l) goodbye(c, l.from, time, state.change, bounds, { waveS: GOODBYE_WAVE_S, totalS: l.total, side: l.side, towards })
    }
  }
  const indexed = indexClicks(clicks, state.ids)
  const now = scene(state.plan, C, time, indexed, indexed.length, 0)
  const before = scene(state.plan, C, time - DT, indexed, indexed.length, 0)
  characters.forEach((c, i) => {
    c.armL.scale.set(1, 1, 1)
    c.armR.scale.set(1, 1, 1)
    const dx = now[i].x - before[i].x
    const dz = now[i].z - before[i].z
    applyPose(c, now[i], time, Math.hypot(dx, dz) / DT, toward(Math.atan2(dx, dz), 0.25), state.phases[i], bounds)
  })
  characters.forEach((c, i) => {
    for (const h of now[i].hands ?? []) aimArm(c, h.side, h.at, h.max, tmp)
  })
  marksAndSparks(state, now, time)
}

/** Comic marks over the head (one of each at most) and the spark bursts. */
function marksAndSparks(state: DanceState, now: readonly Actor[], time: number) {
  const { bounds, question, bang, sparks } = state
  question.visible = false
  bang.visible = false
  sparks.clear()
  let spark = 0
  state.characters.forEach((c, i) => {
    const a = now[i]
    const m = a.mark === '?' ? question : a.mark === '!' ? bang : null
    if (m && !m.visible) {
      c.headWorld(head)
      m.visible = true
      m.position.set(head.x, Math.min(head.y + 0.42, bounds.ceiling(head.z) - 0.36), head.z + 0.3)
    }
    if (!a.burst) return
    for (let k = 0; k < BURST && spark < SPARKS; k++) {
      const ang = (TAU * k) / BURST + time * 2
      const r = 0.22 + 0.12 * Math.sin(time * 9 + k)
      const y = Math.min(a.burst.y + Math.sin(ang) * r * 0.8, bounds.ceiling(a.burst.z) - 0.1)
      sparks.set(spark++, a.burst.x + Math.cos(ang) * r, y, a.burst.z + 0.2, 1)
    }
  })
}

export const danceCircle: Scenario = {
  key: 'dance-circle',
  background: { kind: 'dancefloor', sky: SCENE_SKIES['dance-circle'] },
  backdrop,
  accents,
  build,
  ambianceSpots,
}
