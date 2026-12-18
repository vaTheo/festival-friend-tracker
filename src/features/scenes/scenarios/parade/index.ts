// La parade (the dragon), scene 7 of feature 006 (SCENE.md next to this file; spike
// scenarios/parade.ts). 1 person: a one-person band whose cymbal crash makes it jump; click: the drum
// rolls away. 2: drummer and baton thrower who misses; click: the catch and the bow, or a huge crash.
// 3-5: a fabric dragon, one pole each, snacking at a stall; 6+: it chases and bites its own tail.
// Click a carrier: it trips and the dragon breaks. Every pose is a pure function of (time, cast,
// change, clicks): group.ts places people, band-pose.ts and dragon-pose.ts pose them.
import * as THREE from 'three'
import { CORAL, SCENE_SKIES, SUN, WHITE } from '@/domain/golden-hour'
import { clamp, lerp, lerpAngle, smoothstep, type Spot, type TimedClick } from '@/domain/motion'
import { changeProgress, FAREWELL_S } from '@/domain/scene-people'
import { club, frisbee } from '@/features/scenes/engine/hand-props'
import { goodbye, STRIDE } from '@/features/scenes/engine/kit'
import { mark } from '@/features/scenes/engine/marks'
import { camSide, type Bounds, type Character, type Scenario, type ScenarioContext, type Side, type Stage } from '@/features/scenes/engine/scenario'
import { mergeStatic } from '@/features/scenes/engine/static-merge'
import { poseDuo, poseSolo } from './band-pose'
import { centreX, family, isBand, noteMark, turnSoft, type Place } from './common'
import { accents, backdrop } from './decor'
import { dragonLoop } from './dragon'
import { dragonHeight, drawDragon, foldOld, poseCarriers } from './dragon-pose'
import { ambianceSpots } from './layout'
import { actClicks, basePlace, clicksBefore, makeGroup, placeAt, WALK_S } from './group'
import { baton, bellyDrum, dragonHead, dragonTail, fabricMesh, rollingDrum } from './props'
import type { BandProps, Dragon, LiveDragon, Marks, ParadeState } from './state'

/**
 * Acts that take a hand, as SCENE.md "Outfit items" lists them (a unit test compares the two, 007
 * R28). Cymbals and a leaver's baton sit in grips, which the outfit pass sees by itself; the baton
 * and the poles are world props, declared with `busyHands` in band-pose.ts and dragon-pose.ts.
 */
export const HAND_ACTS = ['one-person band: both hands (cymbals)', 'drummer: both hands (cymbals)', 'baton thrower: right hand (baton)', 'dragon carrier: pole hand'] as const

/** Seconds a leaver waves (and a carrier hops off its pole) before walking off. */
const GOODBYE_WAVE = 0.6
/** Leaving carriers walk off at least this fast along the front lane (world units per second). */
const FRONT_SPEED = 3.6

function makeMarks(ctx: ScenarioContext, made: THREE.BufferGeometry[]): Marks {
  const note = noteMark(WHITE)
  made.push(note.geometry)
  const marks: Marks = { bang: mark('!', WHITE), bang2: mark('!', WHITE), huh: mark('?', WHITE), huh2: mark('?', WHITE), heart: mark('heart', CORAL), note: note.mesh }
  for (const m of Object.values(marks)) ctx.root.add(m)
  return marks
}

/** The drum and cymbals (and the rolling drum or the baton) of the one-person band or the duo. */
function makeBand(ctx: ScenarioContext, state: Pick<ParadeState, 'g' | 'characters'>, made: THREE.BufferGeometry[]): BandProps {
  const { g, characters } = state
  const drummer = characters[0]
  let roller: THREE.Group | null = null
  let stick: THREE.Group | null = null
  if (g.act === 'solo') {
    const r = rollingDrum(ctx, ctx.root)
    made.push(...r.made)
    roller = r.group
  } else {
    stick = baton(ctx)
    ctx.root.add(stick)
  }
  return {
    drum: bellyDrum(ctx, drummer),
    cymbals: [drummer.hold(frisbee(SUN), 'L'), drummer.hold(frisbee(SUN), 'R')],
    roller,
    stick,
    keepsDrum: g.change !== null && g.prev !== null && isBand(g.prev.act) && g.diff.previousIndex[0] === 0,
  }
}

/** A dragon of `poles` carriers: fabric, head and tail added under `root`; head and tail merged. */
function makeDragon(ctx: ScenarioContext, poles: number, H: number, made: THREE.BufferGeometry[]): Dragon {
  const fabric = fabricMesh(ctx, poles)
  fabric.name = 'dragon-fabric-poles'
  const head = dragonHead(ctx)
  head.name = 'dragon-head'
  const tail = dragonTail(ctx)
  tail.name = 'dragon-tail'
  made.push(...mergeStatic(head), ...mergeStatic(tail))
  ctx.root.add(fabric, head, tail)
  return { fabric, head, tail, H }
}

function makeLiveDragon(ctx: ScenarioContext, n: number, made: THREE.BufferGeometry[]): LiveDragon {
  const loop = dragonLoop(ctx.bounds, n)
  const dragon = makeDragon(ctx, n, dragonHeight(ctx.bounds, loop), made)
  const joints = new THREE.InstancedMesh(ctx.G.ball, ctx.toon(WHITE), n + 1)
  const c = new THREE.Color(SUN)
  for (let i = 0; i <= n; i++) joints.setColorAt(i, c)
  joints.frustumCulled = false
  joints.name = 'dragon-joints'
  ctx.root.add(joints)
  // The fruit the dragon takes from a stall (3-5): one small ball, shown only while it munches.
  const fruit = loop.chase ? null : ctx.mesh(ctx.G.ball, ctx.toon(SUN))
  if (fruit) {
    fruit.name = 'dragon-fruit'
    fruit.visible = false
    ctx.root.add(fruit)
  }
  return { ...dragon, joints, fruit, loop }
}

/** A leaving drummer takes its drum and cymbals along, a leaving baton thrower its baton. */
function equipLeavers(ctx: ScenarioContext, state: ParadeState) {
  const prevAct = state.g.prev?.act
  for (const l of state.leavers) {
    if (prevAct && isBand(prevAct) && l.was === 0) {
      bellyDrum(ctx, l.c)
      l.c.hold(frisbee(SUN), 'L').scale.setScalar(1.5)
      l.c.hold(frisbee(SUN), 'R').scale.setScalar(1.5)
    } else if (prevAct === 'duo' && l.was === 1) l.c.hold(club(SUN), 'R')
  }
}

/** At a change of act the band's drum, cymbals and baton never vanish: they shrink away on whoever has them. */
function oldBandProps(ctx: ScenarioContext, state: ParadeState): { o: THREE.Object3D; s: number }[] {
  const { g } = state
  const prev = g.prev
  if (!g.actChanged || !prev || !isBand(prev.act)) return []
  return state.characters.flatMap((c, i) => {
    const was = g.diff.previousIndex[i]
    if (was === 0 && !(isBand(g.act) && i === 0)) {
      return [
        { o: bellyDrum(ctx, c), s: 1 },
        { o: c.hold(frisbee(SUN), 'L'), s: 1.5 },
        { o: c.hold(frisbee(SUN), 'R'), s: 1.5 },
      ]
    }
    return prev.act === 'duo' && was === 1 ? [{ o: c.hold(club(SUN), 'R'), s: 1 }] : []
  })
}

function build(ctx: ScenarioContext): Stage {
  const b = ctx.bounds
  const ids = ctx.cast.map((m) => m.personId)
  const g = makeGroup(b, ids, ctx.change)
  const n = g.n
  const characters = ctx.cast.map((person) => ctx.makeCharacter(person))
  const previous = ctx.change?.previous ?? []
  // The people who left: drawn while they wave and walk off, outside the pickable list.
  const leavers = ctx.leavers.map((person) => ({ c: ctx.makeCharacter(person, { leaver: true }), was: previous.indexOf(person.personId) }))
  const made: THREE.BufferGeometry[] = []
  const marks = makeMarks(ctx, made)
  const dragonAct = family(g.act) === 'dragon'
  const prev = g.prev
  const droppedDragon = g.actChanged && prev !== null && family(prev.act) === 'dragon' && !dragonAct
  const state: ParadeState = {
    b,
    g,
    characters,
    leavers,
    marks,
    band: n > 0 && isBand(g.act) ? makeBand(ctx, { g, characters }, made) : null,
    dragon: dragonAct ? makeLiveDragon(ctx, n, made) : null,
    oldBand: [],
    dropped: droppedDragon ? makeDragon(ctx, prev.n, dragonHeight(b, dragonLoop(b, prev.n)), made) : null,
  }
  equipLeavers(ctx, state)
  state.oldBand = oldBandProps(ctx, state)
  return {
    characters,
    update: (time, clicks) => update(state, time, clicks),
    dispose() {
      for (const geometry of made) geometry.dispose()
      state.dragon?.fabric.dispose()
      state.dragon?.joints.dispose()
      state.dropped?.fabric.dispose()
    },
  }
}

function update(state: ParadeState, time: number, all: readonly TimedClick[]) {
  const { g } = state
  // Kept clicks carry on only inside the same act family; the old ones give where everyone stood at the change.
  const clicks = actClicks(g, all)
  for (const m of Object.values(state.marks)) m.visible = false
  poseLeavers(state, time, all)
  foldOld(state, time, all)
  if (g.n === 0) return
  if (state.band && g.act === 'solo') poseSolo(state, state.band, time, clicks, all)
  else if (state.band) poseDuo(state, state.band, time, clicks, all)
  const pose = state.dragon ? poseCarriers(state, state.dragon, time, clicks, all) : null
  overlays(state, time)
  if (state.dragon && pose) drawDragon(state, state.dragon, time, clicks, all, pose)
}

/**
 * A dragon carrier's goodbye: it lets go of its pole with a hop, waves at the group, then steps out to
 * the front lane and walks off along it (never through the dragon). Fast enough to be gone inside a farewell.
 * Not kit.goodbye: it walks off along its own row, straight through the dragon's poles and fabric.
 */
function frontExit(c: Character, from: Place, time: number, at: number, b: Bounds): void {
  const s = time - at
  const mid = centreX(b)
  const side = from.x < mid ? -1 : 1
  const zF = Math.min(0.92, b.near - 0.3)
  const a: Spot = { x: from.x + side * 0.45, z: zF }
  const exit: Spot = { x: side * (b.width / 2 + 0.6), z: zF }
  const d1 = Math.hypot(a.x - from.x, a.z - from.z)
  const d2 = Math.abs(exit.x - a.x)
  // Off stage inside the farewell (the stage stops drawing leavers at FAREWELL_S): it jogs when far.
  const speed = Math.max(FRONT_SPEED, (d1 + d2) / (FAREWELL_S - 0.15 - GOODBYE_WAVE))
  const toFriends = turnSoft(mid - from.x, 2, 0.5)
  if (s < GOODBYE_WAVE) {
    // A little hop as it lets go of its pole: the one leaving stands out from the carriers.
    c.place(from.x, from.z).face(lerpAngle(from.face, toFriends, smoothstep(0, 0.25, s)))
    c.hop(s / GOODBYE_WAVE, 0.22).wave(time, camSide(c.root.rotation.y))
    return
  }
  const d = (s - GOODBYE_WAVE) * speed
  const [p, q, u] = d < d1 ? [from, a, d / d1] : [a, exit, clamp((d - d1) / d2)]
  c.place(lerp(p.x, q.x, u), lerp(p.z, q.z, u)).walk(d * STRIDE, 1)
  // Facing the way (eased between the two legs), turned from the friends over the first steps.
  const way = lerpAngle(turnSoft(a.x - from.x, a.z - from.z, 0.4), turnSoft(exit.x - a.x, 0, 0.3), smoothstep(d1 - 0.3, d1 + 0.3, d))
  c.face(lerpAngle(toFriends, way, smoothstep(0, 0.3, d)))
  if (d < d1 + d2 * 0.6) c.wave(time, camSide(c.root.rotation.y))
  c.root.visible = d < d1 + d2
}

/** Leavers first (the others may look at them): wave, then walk off. */
function poseLeavers(state: ParadeState, time: number, all: readonly TimedClick[]) {
  const { b, g } = state
  const { change, prev } = g
  if (!change || !prev) return
  const old = clicksBefore(g, all)
  for (const l of state.leavers) {
    const from = placeAt(prev, l.was, change.at, old)
    if (family(prev.act) === 'dragon') frontExit(l.c, from, time, change.at, b)
    else {
      // The last one waves to the viewer; otherwise to the friend who stays.
      const to = g.n === 0 ? { x: from.x, z: from.z + 4 } : basePlace(b, g.n, 0, change.at + WALK_S)
      goodbye(l.c, from, time, change, b, { waveS: GOODBYE_WAVE, towards: to })
    }
  }
}

/** The duo thrower never waves with its baton hand (the baton would jump with the arm). */
const waveSide = (state: ParadeState, i: number, side: Side): Side => (state.g.act === 'duo' && i === 1 ? 'L' : side)

/** Everyone turns to a newcomer (band: and waves) and to the one leaving (free hands wave back). */
function overlays(state: ParadeState, time: number) {
  const { b, g, characters } = state
  const cx = centreX(b)
  const waveArms = isBand(g.act)
  if (g.diff.newcomers.length > 0) {
    const k = g.diff.newcomers[0]
    const u = changeProgress(g.change, time, g.walkFor[k])
    // Turning to the newcomer is blended in and out (a yaw snap would move hands and props).
    const wj = smoothstep(0, 0.1, u) * (1 - smoothstep(0.7, 0.9, u))
    const nc = characters[k].root.position
    if (wj > 0) {
      characters.forEach((c, i) => {
        if (i === k) {
          if (waveArms) c.wave(time, waveSide(state, i, nc.x < cx ? 'L' : 'R'))
          return
        }
        c.lookAt(nc.x, nc.z)
        if (!waveArms) return
        const a = Math.atan2(nc.x - c.root.position.x, nc.z - c.root.position.z) * 0.6
        c.face(lerpAngle(c.root.rotation.y, a, wj))
        if (wj > 0.3) c.wave(time + i, waveSide(state, i, camSide(c.root.rotation.y)))
      })
    }
  }
  if (!g.change || state.leavers.length === 0) return
  const tau = time - g.change.at
  const gone = state.leavers[0].c
  if (!gone.root.visible || tau > 2.4) return
  // The others look at the one leaving; with free hands they wave back.
  const side: Side = gone.root.position.x >= cx ? 'L' : 'R'
  characters.forEach((o, i) => {
    o.lookAt(gone.root.position.x, gone.root.position.z)
    if (waveArms && tau > 0.2 && tau < 2.2) o.wave(time + i, waveSide(state, i, side))
  })
}

export const parade: Scenario = {
  key: 'parade',
  background: { kind: 'circus', sky: SCENE_SKIES.parade },
  backdrop,
  accents,
  build,
  ambianceSpots,
}
