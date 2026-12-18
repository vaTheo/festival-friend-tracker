// Le spin jam, alone and in pairs (spike scenarios/spin-jam/acts.ts). Alone: a cascade, a ball that
// gets away and is chased, the cascade again, a trip to the prop box, then poi (even loops) or the
// hula hoop (odd loops), each ending in a small mishap. Two: club passing face to face with a sky-high
// last pass, then partner poi in mirror where one drops and the other laughs.
import { clamp, easeInOut, lerp, smoothstep, TAU, type Spot } from '@/domain/motion'
import { camSide, otherSide, type Character } from '@/features/scenes/engine/scenario'
import { actor, cascade, juggleArms, laugh, walker, type Actor, type End, type Frame, type Gear, type Phase } from './act-kit'
import { centre, type Landmarks } from './layout'

/** Seconds of one club pass cycle in the pair, and of one club's flight. */
const PASS_S = 1.2
const FLIGHT_S = 0.75

function soloHome(L: Landmarks, k: number): Spot {
  return { x: centre(L, k) - 0.3, z: 0.3 }
}

function juggle(f: Frame, h: Spot, l: number): void {
  f.actors[0] = actor(h.x, h.z, 0, (c) => juggleArms(c, l), { holds: true })
  cascade(f, 0, l)
}

/** The runaway ball (colour 0) at `a`, or flying from `a` to `b`. */
function ball(f: Frame, a: End, b?: End, u = 0, h = 0): void {
  f.flyers.push({ kind: 'ball', a, b, u, h, spin: 0, colour: 0 })
}

/** A ball goes too far: it bounces off, rolls, gets kicked further, is caught; the juggler walks back. */
function ballChase(f: Frame, L: Landmarks, l: number, k: number): void {
  const h = soloHome(L, k)
  const reach = L.narrow ? 0.55 : 1
  const g1 = h.x + 1.1 * reach
  const g2 = h.x + 1.6 * reach
  const g3 = h.x + 2.0 * reach
  const g4 = h.x + 2.5 * reach
  const z = h.z + 0.15
  if (l < 0.75) ball(f, { i: 0, side: 'R' }, { x: g1, y: 0.09, z }, l / 0.75, 1.1)
  else if (l < 1.1) ball(f, { x: g1, y: 0.09, z }, { x: g2, y: 0.09, z }, (l - 0.75) / 0.35, 0.3)
  else if (l < 2.1) ball(f, { x: lerp(g2, g3 - 0.05, smoothstep(1.1, 1.6, l)), y: 0.09, z })
  else if (l < 2.5) ball(f, { x: g3 - 0.05, y: 0.09, z }, { x: g4, y: 0.09, z }, (l - 2.1) / 0.4, 0.25)
  else if (l < 2.95) ball(f, { x: g4, y: 0.09, z })
  else ball(f, { i: 0, side: 'R' })
  f.flyers.push({ kind: 'ball', a: { i: 0, side: 'L' }, u: 0, h: 0, spin: 0, colour: 1 }, { kind: 'ball', a: { i: 0, side: 'L' }, u: 0, h: 0, spin: 0, colour: 2 })
  let x = h.x
  let yaw = 0
  let pose: Actor['pose']
  if (l < 0.75) {
    pose = (c) => {
      c.reach('R', 1.3).lean(-0.1)
      c.head.rotation.x = -0.4
      c.lookAt(g1, z)
    }
  } else if (l < 1.15) {
    const u = (l - 0.75) / 0.4
    pose = (c) => c.hop(u, 0.3).lookAt(g2, z)
    f.marks.push({ kind: '!', i: 0 })
  } else if (l < 2.0) {
    const u = (l - 1.15) / 0.85
    x = lerp(h.x, g3 - 0.45, easeInOut(u))
    yaw = 1.2
    pose = (c) => c.walk(u * 9, 1.2).lean(0.25)
  } else if (l < 2.3) {
    x = g3 - 0.45
    yaw = 1.0
    pose = (c) => c.lean(0.9).reach('L', 1)
  } else if (l < 2.65) {
    const u = (l - 2.3) / 0.35
    x = lerp(g3 - 0.45, g4 - 0.4, u)
    yaw = 1.2
    pose = (c) => c.hop(u, 0.25).armsOut(0.8)
    f.marks.push({ kind: '?', i: 0 })
  } else if (l < 2.95) {
    x = g4 - 0.4
    yaw = 1.0
    pose = (c) => c.lean(0.9).reach('L', 1)
  } else if (l < 3.95) {
    const u = (l - 2.95) / 1.0
    x = lerp(g4 - 0.4, h.x, easeInOut(u))
    yaw = -1.1
    pose = (c) => c.walk(u * 10, 1)
  } else pose = (c) => c.armsOut(0.45).tilt(0.25)
  f.actors[0] = actor(x, h.z, yaw, pose, { holds: true })
}

/** Fetch: walks to the prop box at the back, digs in, comes back with the poi (even loops) or the hoop. */
function fetchProps(f: Frame, L: Landmarks, l: number, k: number): void {
  const h = soloHome(L, k)
  const at = { x: L.propCrate.x + 0.3, z: L.propCrate.z + 0.4 }
  if (Math.abs(at.x - h.x) > 3.5) return juggle(f, h, l) // Seven days, box far away: keeps juggling.
  const poi = k % 2 === 0
  if (l < 1.0) {
    f.actors[0] = { ...walker(h, at, l / 1.0, l), holds: true }
  } else if (l < 1.7) {
    // Digging, back to the camera, head in the box.
    const dig = Math.sin((l - 1.0) * 14) * 0.25
    f.actors[0] = actor(at.x, at.z, Math.PI * 0.85, (c) => {
      c.lean(0.7).reach('L', 1 + dig).reach('R', 1 - dig)
      c.head.rotation.x = 0.4
    })
    if (l > 1.45) f.marks.push({ kind: '!', i: 0 })
  } else {
    const a = walker(at, h, clamp((l - 1.7) / 1.0), l)
    f.actors[0] = actor(a.x, a.z, a.yaw, (c, g) => carryBack(c, g, a, poi, l), { holds: true })
  }
  if (l < 1.3) for (const [side, b] of [['R', 0], ['L', 1], ['L', 2]] as const) f.flyers.push({ kind: 'ball', a: { i: 0, side }, u: 0, h: 0, spin: 0, colour: b })
}

function carryBack(c: Character, g: Gear, walk: Actor, poi: boolean, l: number): void {
  walk.pose?.(c, g)
  if (poi) {
    g.poi = 0.15 * Math.sin(l * 9)
    g.poiL = -g.poi
  } else g.hoop = { angle: 0, drop: 0 }
}

/** Poi on even loops (they tangle), hula hoop on odd ones (it slips down). */
function spinProps(f: Frame, L: Landmarks, l: number, k: number): void {
  const h = soloHome(L, k)
  if (k % 2 === 0) {
    const tangled = l > 3.7
    const a = TAU * 1.25 * Math.min(l, 3.7)
    f.actors[0] = actor(h.x, h.z, 0, (c, g) => {
      c.armsOut(0.55)
      c.armR.rotation.z += Math.sin(a) * 0.15
      c.armL.rotation.z += Math.sin(a) * 0.15
      c.bounce(l, 1, 0.5)
      if (tangled) c.tilt(0.35).squash(0.08)
      g.poi = tangled ? Math.PI * 0.9 : a
      g.poiL = tangled ? -Math.PI * 0.85 : undefined
      g.trail = tangled ? 0 : 1
      g.solo = !tangled
    }, { holds: true })
    if (tangled) f.marks.push({ kind: '?', i: 0 })
    return
  }
  const drop = smoothstep(3.3, 3.9, l)
  f.actors[0] = actor(h.x, h.z, 0, (c, g) => {
    c.armsUp(0.8 * (1 - drop))
    c.body.rotation.z = Math.sin(l * TAU * 2) * 0.08 * (1 - drop)
    if (drop > 0) c.tilt(0.3).lookAt(h.x, h.z + 1)
    if (l > 4.1) c.hop((l - 4.1) / 0.5, 0.3)
    g.hoop = { angle: l * TAU * 2 * (1 - drop * 0.7), drop }
    g.solo = drop < 0.5
  }, { holds: true })
  if (drop > 0.5) f.marks.push({ kind: '?', i: 0 })
}

export function soloAct(L: Landmarks): Phase[] {
  const spot = (_i: number, k: number) => soloHome(L, k)
  return [
    { lead: 0.8, dur: 4.6, spot, play: (f, l, k) => juggle(f, soloHome(L, k), l) },
    { lead: 0, dur: 4.4, spot, play: (f, l, k) => ballChase(f, L, l, k) },
    { lead: 0, dur: 2.6, spot, play: (f, l, k) => juggle(f, soloHome(L, k), l) },
    { lead: 0, dur: 2.8, spot, play: (f, l, k) => fetchProps(f, L, l, k) },
    { lead: 0, dur: 4.6, spot, play: (f, l, k) => spinProps(f, L, l, k) },
  ]
}

// ---------------------------------------------------------------- two people

/** Yaw of each passer: three quarters towards the partner, the face still shows. */
const PASS_YAW = [(Math.PI / 2) * 0.65, (-Math.PI / 2) * 0.65]

function passSpot(L: Landmarks, i: number, k: number): Spot {
  const gap = L.narrow ? 0.95 : 1.4
  return { x: centre(L, k) + (i === 0 ? -gap : gap), z: 0.25 }
}

function nearSpot(L: Landmarks, i: number, k: number): Spot {
  const gap = L.narrow ? 0.6 : 0.8
  return { x: centre(L, k) + (i === 0 ? -gap : gap), z: 0.3 }
}

/** Two clubs cross on every cycle; on the last one club 0 goes sky high, the catcher spins under it. */
function clubPass(f: Frame, L: Landmarks, l: number, k: number): void {
  const cyc = Math.floor(l / PASS_S)
  const w = l - cyc * PASS_S
  const last = cyc >= 4
  for (const i of [0, 1]) {
    const s = passSpot(L, i, k)
    f.actors[i] = actor(s.x, s.z, PASS_YAW[i], (c) => passer(c, i, l, w, last), { holds: true })
  }
  const sideOf = (i: number) => camSide(PASS_YAW[i])
  if (last) {
    const u = w / 1.0
    if (u < 1) f.flyers.push({ kind: 'club', a: { i: 0, side: sideOf(0) }, b: { i: 1, side: sideOf(1) }, u, h: 1.3, spin: u * TAU * 2, colour: 0 })
    else f.flyers.push({ kind: 'club', a: { i: 1, side: sideOf(1) }, u: 0, h: 0, spin: 0, colour: 0 })
    f.flyers.push({ kind: 'club', a: { i: 1, side: otherSide(sideOf(1)) }, u: 0, h: 0, spin: 0, colour: 1 })
    if (w > 1.0) f.marks.push({ kind: 'heart', i: 1 })
    return
  }
  const from = cyc % 2 === 0 ? 0 : 1
  for (const [club, a, b, h] of [
    [0, from, 1 - from, 1.05],
    [1, 1 - from, from, 0.6],
  ] as const) {
    if (w < FLIGHT_S) f.flyers.push({ kind: 'club', a: { i: a, side: sideOf(a) }, b: { i: b, side: sideOf(b) }, u: w / FLIGHT_S, h, spin: (w / FLIGHT_S) * TAU * (club ? -1 : 1), colour: club })
    else f.flyers.push({ kind: 'club', a: { i: b, side: sideOf(b) }, u: 0, h: 0, spin: 0, colour: club })
  }
}

function passer(c: Character, i: number, l: number, w: number, last: boolean): void {
  const side = camSide(PASS_YAW[i])
  const throwUp = w < 0.18 ? 1.5 : w < 0.6 ? lerp(1.5, 0.7, (w - 0.18) / 0.42) : w < 0.9 ? 0.85 : lerp(0.85, 0.3, (w - 0.9) / 0.3)
  c.reach(side, throwUp)
  c.reach(otherSide(side), 0.4)
  c.bounce(l, 1, 0.5)
  if (!last) return
  if (i === 1) {
    // The catcher spins round under the sky-high club and catches it.
    const u = clamp((w - 0.15) / 0.7)
    c.hop(u, 0.35).face(PASS_YAW[i] + easeInOut(u) * TAU)
    if (w > 0.85) c.armsUp(1)
  } else if (w > 0.4) c.clap(l)
}

/** Partner poi side by side in mirror; one drops (the other one each loop), the other laughs. */
function partnerPoi(f: Frame, L: Landmarks, l: number, k: number): void {
  const dropper = k % 2
  const a = TAU * 1.2 * Math.min(l, 3.2)
  for (const i of [0, 1]) {
    const s = nearSpot(L, i, k)
    const yaw = (i === 0 ? 1 : -1) * 0.35
    const dropped = l > 3.2 && i === dropper
    const stopped = l > 3.4 && i !== dropper
    f.actors[i] = actor(s.x, s.z, yaw, (c, g) => {
      if (dropped) {
        c.squash(0.1).tilt(0.35)
        c.head.rotation.x = 0.35
        c.armsOut(0.2)
        const swing = Math.sin((l - 3.2) * 7) * Math.exp(-(l - 3.2) * 1.5) * 0.8
        g.poi = swing
        g.poiL = -swing
        if (l > 4.8) c.armsOut(0.6).tilt(-0.2)
      } else if (stopped) {
        laugh(c, l)
        c.face(yaw * 2.2)
        g.poi = 0
        g.poiL = 0
      } else {
        c.armsOut(0.55).bounce(l, 1, 0.5)
        c.armR.rotation.z += Math.sin(a) * 0.12
        c.armL.rotation.z -= Math.sin(a) * 0.12
        g.poi = (i === 0 ? 1 : -1) * a
        g.trail = i === 0 ? 1 : -1
        g.solo = true
      }
    }, { holds: true })
  }
  if (l > 3.2 && l < 4.6) f.marks.push({ kind: '?', i: dropper })
  if (l > 3.5 && l < 5.2) f.marks.push({ kind: '!', i: 1 - dropper })
}

export function duoAct(L: Landmarks): Phase[] {
  return [
    { lead: 0.8, dur: 6.0, spot: (i, k) => passSpot(L, i, k), play: (f, l, k) => clubPass(f, L, l, k) },
    { lead: 0.8, dur: 6.0, spot: (i, k) => nearSpot(L, i, k), play: (f, l, k) => partnerPoi(f, L, l, k) },
  ]
}
