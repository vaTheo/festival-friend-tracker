// Le camp (camp life by the river), scene of feature 006 (SCENE.md next to this file; spike
// scenarios/camp.ts). Every pose is a pure function of (time, cast, change, clicks): the act of the
// group size (acts.ts), wrapped by the people-change walk and the click reactions (reactions.ts),
// posed on the characters (pose.ts); leavers wave and walk off with the kit's `goodbye`.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CORAL, SAND, SCENE_SKIES, SUN_GLOW, TERRACOTTA_DEEP, WHITE } from '@/domain/golden-hour'
import { easeInOut, lerp, mixSpot } from '@/domain/motion'
// decor first: through scenery it loads characters.ts before the props' materials (see decor.ts).
import { accents, backdrop } from './decor'
import { stretch } from '@/features/scenes/engine/materials'
import { cup } from '@/features/scenes/engine/hand-props'
import { goodbye, swarm, type Swarm } from '@/features/scenes/engine/kit'
import { mark } from '@/features/scenes/engine/marks'
import { WOOD } from '@/features/scenes/engine/props'
import type { Bounds, Character, Click, Scenario, ScenarioContext, Stage } from '@/features/scenes/engine/scenario'
import { ambianceSpots, landmarks, type Marks } from './layout'
import { applyState, edgeHand, HAMMOCK_Y, lieAmount, ownCup } from './pose'
import { BYE_WAVE_S, castPlan, clicksFor, leaverIn, stateAt, type Leaver, type Plan } from './reactions'
import type { Held, MarkKind, St } from './state'

/** Marks of each kind shown at once (one pool per kind, extra requests skipped). */
const MARK_POOL: readonly (readonly [MarkKind, number, string])[] = [
  ['z', 3, WHITE],
  ['!', 4, WHITE],
  ['?', 4, WHITE],
  ['heart', 3, CORAL],
]
const SPARKS = 16
/** Sparks fly this long after the poke (s). */
const SPARKS_S = 1.4

// Hand props of this scene, shared by every build (never disposed, like the kit's HAND).
const STICK = new THREE.CylinderGeometry(0.012, 0.016, 0.55, 6).translate(0, -0.25, 0)
const TORCH = new THREE.ConeGeometry(0.17, 0.8, 12, 1, true).rotateX(-Math.PI / 2 - 0.5).translate(0, -0.12, 0.6)
const POT = potGeometry()
const TORCH_LIGHT = new THREE.MeshBasicMaterial({ color: SUN_GLOW, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide })

/** The teapot held by its handle: the spout points along the hand's local +z. */
function potGeometry(): THREE.BufferGeometry {
  const parts = [
    new THREE.SphereGeometry(0.085, 10, 8).translate(0, -0.13, 0),
    new THREE.SphereGeometry(0.035, 8, 6).translate(0, -0.04, 0),
    new THREE.ConeGeometry(0.022, 0.12, 6).rotateZ(Math.PI / 2).translate(0, -0.13, 0.12),
    new THREE.TorusGeometry(0.05, 0.012, 5, 10).translate(0, -0.08, -0.09),
  ]
  for (const g of parts) g.deleteAttribute('uv')
  const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()))
  if (!merged) throw new Error('pot parts do not merge')
  return merged
}

type HeldSet = Record<Held, THREE.Object3D>

interface CampState {
  bounds: Bounds
  L: Marks
  plan: Plan
  characters: Character[]
  leavers: { c: Character; l: Leaver }[]
  held: HeldSet[]
  pool: Map<MarkKind, THREE.Mesh[]>
  sparks: Swarm
  sparkDirs: { vx: number; vy: number; vz: number; s: number }[]
  stream: THREE.Mesh
}

function named<T extends THREE.Object3D>(object: T, name: string): T {
  object.name = name
  return object
}

function placedMark(ctx: ScenarioContext, kind: MarkKind, colour: string): THREE.Mesh {
  const m = mark(kind, colour)
  ctx.root.add(m)
  return m
}

function holdAll(ctx: ScenarioContext, c: Character): HeldSet {
  const torch = named(new THREE.Mesh(TORCH, TORCH_LIGHT), 'camp-torch')
  torch.position.set(0, 0.06, 0.1)
  c.head.add(torch)
  return {
    cup: c.hold(cup(SAND), 'L'),
    cupR: c.hold(cup(SAND), 'R'),
    pot: c.hold(named(new THREE.Mesh(POT, ctx.toon(TERRACOTTA_DEEP)), 'camp-pot'), 'R'),
    stickL: c.hold(named(new THREE.Mesh(STICK, ctx.toon(WOOD)), 'camp-stick'), 'L'),
    stickR: c.hold(named(new THREE.Mesh(STICK, ctx.toon(WOOD)), 'camp-stick'), 'R'),
    torch,
  }
}

function build(ctx: ScenarioContext): Stage {
  const L = landmarks(ctx.bounds)
  const plan = castPlan(
    L,
    ctx.cast.map((m) => m.personId),
    ctx.change,
  )
  const characters = ctx.cast.map((person) => ctx.makeCharacter(person))
  // Who left (any person, the last one too): drawn, waving, walking off; never in `characters`.
  const leavers = ctx.leavers.flatMap((person) => {
    const l = leaverIn(plan, person.personId)
    return l ? [{ c: ctx.makeCharacter(person, { leaver: true }), l }] : []
  })
  const pool = new Map<MarkKind, THREE.Mesh[]>()
  for (const [kind, count, colour] of MARK_POOL) pool.set(kind, Array.from({ length: count }, () => placedMark(ctx, kind, colour)))
  const sparks = swarm(SPARKS, ctx.flat(WHITE))
  ctx.root.add(sparks.object)
  // Milky chai: pale against the shirts and the tents, so the pour reads at 44 px.
  const stream = named(ctx.mesh(ctx.G.cyl, ctx.flat(SAND)), 'camp-chai')
  ctx.root.add(stream)
  const rng = ctx.rng('sparks')
  const state: CampState = {
    bounds: ctx.bounds,
    L,
    plan,
    characters,
    leavers,
    held: characters.map((c) => holdAll(ctx, c)),
    pool,
    sparks,
    sparkDirs: Array.from({ length: SPARKS }, () => ({ vx: (rng() - 0.5) * 2.2, vy: 1.4 + rng() * 1.2, vz: (rng() - 0.5) * 0.6, s: 0.9 + rng() * 0.8 })),
    stream,
  }
  return {
    characters,
    update: (time, clicks) => update(state, time, clicks),
    dispose() {
      sparks.dispose()
    },
  }
}

/** A leaver's goodbye (kit `goodbye`), with a first beat out of the hammock or up from the cushion. */
function poseLeaver(state: CampState, c: Character, l: Leaver, time: number) {
  goodbye(c, l.from, time, l.change, state.bounds, { waveS: BYE_WAVE_S, totalS: l.totalS })
  const s = time - l.change.at
  if (l.lying && s < 0.6) {
    const k = easeInOut(s / 0.6)
    const p = mixSpot(l.old, l.from, k)
    c.place(p.x, p.z).face(lerp(l.old.yaw, c.root.rotation.y, k))
    lieAmount(c, 1 - k, HAMMOCK_Y)
    c.root.position.y += Math.sin(Math.PI * k) * 0.2
  } else if (l.sitting && s < 0.4) {
    if (s < 0.15) c.sit()
    c.hop(s / 0.4, 0.15)
  }
}

function update(state: CampState, time: number, clicks: readonly Click[]) {
  for (const { c, l } of state.leavers) poseLeaver(state, c, l, time)
  const F = clicksFor(state.plan, clicks)
  const states = state.characters.map((_, i) => stateAt(F, i, time))
  state.characters.forEach((c, i) => {
    const h = state.held[i]
    for (const o of Object.values(h)) o.visible = false
    // Props first: the outfit pass and the item moments read busy hands from the grips.
    const own = ownCup(c, states[i])
    for (const k of states[i].held ?? []) h[k].visible = k !== own?.cup
    h.pot.rotation.x = states[i].potTilt ?? 0
    applyState(c, states[i], time)
    edgeHand(c, state.bounds)
  })
  showMarks(state, states)
  showSparks(state, states)
  showStream(state, states)
}

const v = new THREE.Vector3()
const w = new THREE.Vector3()

/** Comic marks over the heads (drawn over everything), the whole mark kept under the bars. */
function showMarks(state: CampState, states: readonly St[]) {
  for (const list of state.pool.values()) for (const m of list) m.visible = false
  const used = new Map<MarkKind, number>()
  states.forEach((st, i) => {
    for (const req of st.marks ?? []) {
      const list = state.pool.get(req.kind)
      const k = used.get(req.kind) ?? 0
      if (!list || k >= list.length) continue
      used.set(req.kind, k + 1)
      const m = list[k]
      state.characters[i].headWorld(v)
      m.visible = true
      m.scale.setScalar(req.kind === 'z' ? 0.3 + req.lift * 0.25 : 0.4)
      m.position.set(v.x + req.dx, Math.min(v.y + 0.32 + req.lift, state.bounds.ceiling(v.z) - m.scale.y - 0.05), v.z)
    }
  })
}

/** Sparks from the poked fire: one instanced draw, hidden outside the burst. */
function showSparks(state: CampState, states: readonly St[]) {
  const { sparks, L, bounds } = state
  const s = states.find((st) => st.sparks !== undefined)?.sparks ?? -1
  sparks.clear()
  sparks.object.visible = s >= 0 && s < SPARKS_S
  if (!sparks.object.visible) return
  state.sparkDirs.forEach((d, k) => {
    const y = 0.3 + d.vy * s - 1.1 * s * s
    if (y > 0) sparks.set(k, L.fire.x + d.vx * s, Math.min(y, bounds.ceiling(L.fire.z) - 0.2), L.fire.z + d.vz * s, d.s * (1 - s / SPARKS_S) * 1.3)
  })
}

/** The chai stream from the pot (pourer's right hand) to the cup (the other's left hand). */
function showStream(state: CampState, states: readonly St[]) {
  const from = states.findIndex((st) => st.pour === 'from')
  const to = states.findIndex((st) => st.pour === 'to')
  state.stream.visible = from >= 0 && to >= 0
  if (!state.stream.visible) return
  state.characters[from].handWorld('R', v).y -= 0.12
  state.characters[to].handWorld('L', w).y += 0.08
  stretch(state.stream, v, w, 0.035)
}

export const camp: Scenario = {
  key: 'camp',
  background: { kind: 'river', sky: SCENE_SKIES.camp },
  backdrop,
  accents,
  build,
  ambianceSpots,
}
