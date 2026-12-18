// Le festival vivant (a day that rotates), scene of feature 006 (SCENE.md next to this file; spike
// scenarios/living-festival.ts). Every pose is a pure function of (time, cast, change, clicks): the
// director's act or settling (director.ts), then click reactions (reactions.ts), posed on the
// characters with their props and marks (pose.ts `Fx`); leavers get up, wave and leave by a stage
// side (the kit's goodbye) or through the village and behind the cliff.
import * as THREE from 'three'
import { CORAL, MANGO, SAND, SCENE_SKIES, SUN, TERRACOTTA, WHITE } from '@/domain/golden-hour'
import { arc, clamp, lerp, seg, TAU, type Spot, type TimedClick } from '@/domain/motion'
import { FAREWELL_S, peopleDiff, type PeopleChange } from '@/domain/scene-people'
import { backpack, club, cup, drum, handProp } from '@/features/scenes/engine/hand-props'
import { goodbye, swarm, type Swarm } from '@/features/scenes/engine/kit'
import { mark, type MarkKind } from '@/features/scenes/engine/marks'
import { WOOD } from '@/features/scenes/engine/props'
import { camSide, type Bounds, type Character, type Scenario, type ScenarioContext, type Stage } from '@/features/scenes/engine/scenario'
import { S } from '@/features/scenes/engine/scenery'
import { CLUB_ACT, PASS_S, PASSES_END } from './acts-small'
import { accents, backdrop } from './decor'
import { backpackSpot, LEAVE_UP_S, LEAVE_WAVE_S, makeDirector, WALK_V, type Director } from './director'
import { ownChai, ownDidgeridoo } from './hands'
import { ambianceSpots, landmarks, pathLength, wayOut, type Marks } from './layout'
import { applyPose, HALF, partly, stand, walkPath, yawAt, type Fx, type Pose } from './pose'
import { activeReaction, reactionPose, reactions, type ClickWorld, type Reaction } from './reactions'

const MARK_KINDS: readonly MarkKind[] = ['!', '?', 'z', 'heart']
const MARK_COLOUR: Record<MarkKind, string> = { '!': SUN, '?': WHITE, z: SAND, heart: CORAL }
/** Marks of each kind shown at once. */
const MARKS_EACH = 3
/** Height of the photo flash quad (world): its top edge sits on the bars line. */
const FLASH_H = 6
/** Camera tilt (rad): the flash faces it. */
const CAMERA_TILT = 0.25
/** A leaver whose way out is longer than this speed allows runs (leans). */
const RUN_OVER_V = 3

interface Leaver {
  c: Character
  start: Pose
  route: Spot[]
}

interface Props {
  cups: Map<Character, THREE.Object3D>
  drums: Map<Character, THREE.Object3D>
  worn: THREE.Object3D
  dropped: THREE.Object3D
  balls: Swarm
  club: THREE.Object3D
  marks: Record<MarkKind, THREE.Mesh[]>
  used: Record<MarkKind, number>
  flash: THREE.Mesh
  flashMaterial: THREE.MeshBasicMaterial
  shown: { flash: boolean; club: boolean }
}

interface LivingState {
  bounds: Bounds
  L: Marks
  ids: string[]
  change: PeopleChange | null
  director: Director
  world: ClickWorld
  characters: Character[]
  leavers: Leaver[]
  props: Props
  fx: Fx
  /** This frame's poses, one per cast index (reused: no allocation per frame). */
  poses: Pose[]
}

const head = new THREE.Vector3()
const hand = new THREE.Vector3()
const hand2 = new THREE.Vector3()

function makeProps(ctx: ScenarioContext, characters: readonly Character[]): Props {
  const { root, bounds } = ctx
  // Cups held and drums at the knees go with the chibis; balls are one instanced swarm. A chai wearer
  // sips its own cup instead of a stall cup, a didgeridoo wearer plays it instead of a drum (007 R16, R17).
  const cups = new Map(characters.filter((c) => !ownChai(c)).map((c) => [c, c.hold(cup(TERRACOTTA), 'L')]))
  const drums = new Map(
    characters.filter((c) => !ownDidgeridoo(c)).map((c) => {
      const d = drum(WOOD)
      d.name = 'drum'
      d.position.set(0, 0.15, 0.26)
      c.root.add(d)
      return [c, d]
    }),
  )
  const worn = backpack(TERRACOTTA)
  worn.name = 'backpack-worn'
  worn.position.set(0, 0.04, -0.13)
  worn.scale.setScalar(1.5)
  characters[0]?.body.add(worn)
  const dropped = handProp('backpack', TERRACOTTA)
  dropped.name = 'backpack-dropped'
  dropped.scale.setScalar(S)
  const balls = swarm(3, ctx.toon(SUN))
  balls.object.name = 'juggling-balls'
  const clubMesh = club(MANGO)
  clubMesh.name = 'club'
  clubMesh.scale.setScalar(S * 1.7)
  const marks = { '!': [], '?': [], z: [], heart: [] } as Record<MarkKind, THREE.Mesh[]>
  for (const kind of MARK_KINDS) {
    for (let k = 0; k < MARKS_EACH; k++) {
      const m = mark(kind, MARK_COLOUR[kind])
      m.scale.setScalar(0.28)
      root.add(m)
      marks[kind].push(m)
    }
  }
  // Writes the nearest depth (depth test "always"; with the test off WebGL writes none): the accents,
  // drawn after the cast, stay under the flash too.
  const flashMaterial = new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.7, depthFunc: THREE.AlwaysDepth, depthWrite: true })
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flashMaterial)
  flash.name = 'photo-flash'
  flash.renderOrder = 20
  // Faces the tilted camera; its top edge sits on the bars line, so the flash never lights the bars zone.
  const topZ = 1.05 - (FLASH_H / 2) * Math.sin(CAMERA_TILT)
  flash.position.set(0, bounds.ceiling(topZ) - (FLASH_H / 2) * Math.cos(CAMERA_TILT), 1.05)
  flash.rotation.x = -CAMERA_TILT
  flash.scale.set(bounds.width + 2, FLASH_H, 1)
  root.add(dropped, balls.object, clubMesh, flash)
  return { cups, drums, worn, dropped, balls, club: clubMesh, marks, used: { '!': 0, '?': 0, z: 0, heart: 0 }, flash, flashMaterial, shown: { flash: false, club: false } }
}

const NO_OP = () => undefined

/** `fx` drawing nothing: a replayed pose's backpack goes to its own pack, never the real one. */
function muted(fx: Fx): Fx {
  return { ...fx, ball: NO_OP, club: NO_OP, mark: NO_OP, markOver: NO_OP, flash: NO_OP, cup: NO_OP, drum: NO_OP, pack: { worn: false, ground: null }, v: new THREE.Vector3(), w: new THREE.Vector3(), mute: null }
}

function makeFx(props: Props, bounds: Bounds): Fx {
  const fx: Fx = {
    ball: (k, at) => props.balls.set(k, at.x, at.y, at.z, S * 1.7),
    club(at, spin) {
      props.shown.club = true
      props.club.position.copy(at)
      props.club.rotation.set(0, 0, spin)
    },
    mark(kind, x, y, z) {
      const m = props.marks[kind][props.used[kind]]
      if (!m) return
      props.used[kind]++
      m.visible = true
      m.position.set(x, Math.min(y, bounds.ceiling(z) - 0.32), z)
    },
    markOver(c, kind, lift = 0) {
      c.headWorld(head)
      fx.mark(kind, head.x, head.y + 0.42 + lift, head.z)
    },
    flash: () => {
      props.shown.flash = true
    },
    cup(c) {
      const m = props.cups.get(c)
      if (m) m.visible = true
    },
    drum(c) {
      const m = props.drums.get(c)
      if (m) m.visible = true
    },
    pack: { worn: false, ground: null },
    v: new THREE.Vector3(),
    w: new THREE.Vector3(),
    mute: null,
  }
  fx.mute = muted(fx)
  return fx
}

function build(ctx: ScenarioContext): Stage {
  const { bounds, change } = ctx
  const L = landmarks(bounds)
  const ids = ctx.cast.map((m) => m.personId)
  const characters = ctx.cast.map((person) => ctx.makeCharacter(person))
  const director = makeDirector(ids, change, L, (label) => ctx.rng(label))
  const diff = peopleDiff(ids, change)
  const world: ClickWorld = { tc: change?.at ?? -Infinity, prevN: change?.previous.length ?? ids.length, isNew: diff.previousIndex.map((p) => p < 0) }
  // Leavers (any person, the last one too): drawn, never picked, NOT in `characters`. Each starts
  // from its place in the OLD group at the change (its own chained change replayed) and leaves by the nearest way.
  const leavers = ctx.leavers.map((person): Leaver => {
    const was = change ? change.previous.indexOf(person.personId) : -1
    const start = director.old && change && was >= 0 ? director.old.base(was, change.at) : stand(L.lawn.x, L.lawn.z, 0)
    return { c: ctx.makeCharacter(person, { leaver: true }), start, route: wayOut(L, start) }
  })
  const props = makeProps(ctx, characters)
  const state: LivingState = { bounds, L, ids, change, director, world, characters, leavers, props, fx: makeFx(props, bounds), poses: [] }
  return {
    characters,
    update: (time, clicks) => update(state, time, clicks),
    dispose() {
      props.balls.dispose()
      props.flashMaterial.dispose()
      props.flash.geometry.dispose()
    },
  }
}

function resetProps(state: LivingState) {
  const { props, fx } = state
  props.balls.clear()
  for (const kind of MARK_KINDS) {
    props.used[kind] = 0
    for (const m of props.marks[kind]) m.visible = false
  }
  for (const m of props.cups.values()) m.visible = false
  for (const m of props.drums.values()) m.visible = false
  props.shown.flash = false
  props.shown.club = false
  fx.pack.worn = false
  fx.pack.ground = null
}

function update(state: LivingState, time: number, clicks: readonly TimedClick[]) {
  const { characters, director, L, props, fx } = state
  const n = characters.length
  resetProps(state)
  // Leavers first (the others may look at them): get up, wave, walk off.
  for (const l of state.leavers) poseLeaver(state, l, time)
  const rs = reactions(clicks, state.ids, time, director, L, state.world)
  const poses = state.poses
  poses.length = n
  for (let i = 0; i < n; i++) {
    const r = activeReaction(rs, i, time)
    poses[i] = r ? reactionPose(i, r, time, director, L) : director.base(i, time)
    applyPose(characters[i], poses[i], fx)
  }
  lookAtPair(state, rs, time)
  // Club passing (2 people): the club flies between the two posed hands.
  if (n === 2 && !activeReaction(rs, 0, time) && !activeReaction(rs, 1, time)) clubPass(state, time)
  props.worn.visible = fx.pack.worn && n === 1
  const drop = director.dropTime
  const ground = fx.pack.ground ?? (n === 1 && !fx.pack.worn && drop !== null && time >= drop ? backpackSpot(L) : null)
  props.dropped.visible = ground !== null
  if (ground) props.dropped.position.set(ground.x, 0.1 * S, ground.z)
  props.club.visible = props.shown.club
  props.flash.visible = props.shown.flash
}

/** The others (not in a reaction) look at a twirling pair, the latest reaction. */
function lookAtPair(state: LivingState, rs: readonly Reaction[], time: number) {
  const pair = rs.at(-1)
  if (pair?.kind !== 'pair' || time >= pair.t + pair.dur) return
  const { characters, poses } = state
  const x = (poses[pair.a].x + poses[pair.b].x) / 2
  const z = (poses[pair.a].z + poses[pair.b].z) / 2
  for (let i = 0; i < characters.length; i++) {
    if (i !== pair.a && i !== pair.b && !activeReaction(rs, i, time)) characters[i].lookAt(x, z)
  }
}

/** A leaver gets up from what it was doing and waves at the group (alone: at the viewer), then leaves. */
function poseLeaver(state: LivingState, l: Leaver, time: number) {
  const { change, L, fx, bounds } = state
  if (!change) return
  const s = time - change.at
  const p0 = l.start
  const towards = state.characters.length > 0 ? L.lawn : { x: p0.x, z: p0.z + 5 }
  const yawW = yawAt(p0.x, p0.z, towards.x, towards.z, 0.45)
  if (s < LEAVE_UP_S) {
    const k = seg(0, LEAVE_UP_S, s)
    const p = partly(p0, 1 - k, true, (c) => c.wave(time, camSide(yawW)))
    applyPose(l.c, { ...p, yaw: lerp(p0.yaw, yawW, k) }, fx)
    return
  }
  const length = pathLength(l.route)
  // Every leaver is gone inside the farewell: it runs when its way out is long.
  const walkS = clamp(length / WALK_V, 1, FAREWELL_S - 0.15 - LEAVE_UP_S - LEAVE_WAVE_S)
  const run = length / walkS > RUN_OVER_V
  if (l.route.length === 2) {
    // Off the side: the kit's goodbye, started after the getting up.
    goodbye(l.c, p0, time, { ...change, at: change.at + LEAVE_UP_S }, bounds, { waveS: LEAVE_WAVE_S, totalS: LEAVE_WAVE_S + walkS, side: l.route[1].x < p0.x ? -1 : 1, towards })
    if (run) l.c.lean(0.25)
    return
  }
  if (s < LEAVE_UP_S + LEAVE_WAVE_S) {
    applyPose(l.c, stand(p0.x, p0.z, yawW, (c) => c.wave(time, camSide(yawW))), fx)
    return
  }
  // Behind the cliff: through the gate, past the pool, hidden by the rock.
  const u = (s - LEAVE_UP_S - LEAVE_WAVE_S) / walkS
  applyPose(
    l.c,
    walkPath(l.route, u, run, (c) => (u < 0.55 ? c.wave(time, camSide(c.root.rotation.y)) : undefined)),
    fx,
  )
  if (u >= 1) l.c.root.visible = false
}

/** The club between the two passers' hands, only during the club act. */
function clubPass(state: LivingState, time: number) {
  const { director, characters, fx } = state
  const ph = director.phase(time)
  if (!ph || ph.name !== CLUB_ACT) return
  const t = ph.tau
  const [A, B] = characters
  if (t < PASSES_END) {
    const m = Math.floor(t / PASS_S)
    const u = t / PASS_S - m
    const from = m % 2 === 0 ? A : B
    const to = m % 2 === 0 ? B : A
    from.handWorld(camSide(from.root.rotation.y), hand)
    to.handWorld(camSide(to.root.rotation.y), hand2)
    if (u < 0.72) fx.club(arc(fx.v, hand, hand2, 0.85, u / 0.72), (m % 2 === 0 ? -1 : 1) * TAU * 1.5 * (u / 0.72))
    else fx.club(hand2, 0)
    return
  }
  if (t < 5.9) {
    // The throw that goes too high: onto A's head.
    B.handWorld(camSide(B.root.rotation.y), hand)
    A.headWorld(hand2).y += 0.4
    const u = seg(PASSES_END, 5.9, t)
    fx.club(arc(fx.v, hand, hand2, 1.1, u), TAU * 2 * u)
    return
  }
  if (t < 7.6) {
    A.headWorld(hand).y += 0.4
    hand2.set(A.root.position.x + 0.35, 0.06, A.root.position.z + 0.1)
    fx.club(arc(fx.v, hand, hand2, 0.3, seg(5.9, 6.3, t)), HALF * seg(5.9, 6.3, t) + 0.2)
    return
  }
  fx.club(A.handWorld(camSide(A.root.rotation.y), hand), Math.PI)
}

export const livingFestival: Scenario = {
  key: 'living-festival',
  background: { kind: 'dancefloor', sky: SCENE_SKIES['living-festival'] },
  backdrop,
  accents,
  build,
  ambianceSpots,
}
