// Le spin jam, three to five (spike scenarios/spin-jam/acts.ts): a ring of club passing where the
// fifth beat bonks someone on the head (it sits down dazed, the others laugh), then acro-yoga: a base
// lies down and lifts a flyer into the "bird" while a spotter spots then claps; a fourth walks the
// slackline (juggles at the side on one day), a fifth juggles at the side; all bow. Roles swap each loop.
import { angleTo, clamp, lerp, smoothstep, TAU, type Spot } from '@/domain/motion'
import type { Character, Side } from '@/features/scenes/engine/scenario'
import { actor, camSide, laugh, lying, other, sideJuggler, type Frame, type Phase } from './act-kit'
import { centre, type Landmarks } from './layout'

/** One beat of the club ring (s), and one club's flight. */
const RING_BEAT_S = 1.0
const RING_FLIGHT_S = 0.7
/** Height the base's raised feet reach (the flyer lies on them). */
const FEET_Y = 1.05

interface Group {
  L: Landmarks
  n: number
  rx: number
  /** Ring angle offset: every ring spot has its own column (n = 4 would stack two). */
  delta: number
}

function ringSpot(G: Group, i: number, k: number): Spot {
  const th = Math.PI + (TAU * i) / G.n + G.delta
  return { x: centre(G.L, k) + Math.sin(th) * G.rx, z: 0.15 + Math.cos(th) * 0.55 }
}

/** Base, flyer and spotter of loop k (the first three swap roles each loop). */
const roles = (k: number) => [0, 1, 2].map((j) => (j + k) % 3)
const baseX = (L: Landmarks, k: number) => centre(L, k) + (L.narrow ? 0.45 : 0.3)
const BASE_Z = 0.45
/** The slackline is used when it is near the group (seven days: only at the right station). */
const slackOf = (L: Landmarks, k: number) => (L.slack && Math.abs(L.slack.x0 - centre(L, k)) < 6 ? L.slack : null)

function acroSpot(G: Group, i: number, k: number): Spot {
  const { L } = G
  const [base, flyer] = roles(k)
  const bx = baseX(L, k)
  if (i === base) return { x: bx, z: BASE_Z }
  if (i === flyer) return { x: bx + 0.85, z: BASE_Z }
  if (i < 3) return { x: bx + 1.55, z: BASE_Z + 0.25 }
  const slack = slackOf(L, k)
  if (i === 3 && slack) return { x: slack.x0 - 0.25, z: slack.z + 0.12 }
  const side = i === 3 ? 1 : -1
  return { x: centre(L, k) + side * (L.narrow ? 1.55 : 2.4), z: L.narrow ? -0.45 : -0.2 }
}

/** The slackliner ends the acro phase where it jumped off, in front of the line's far end. */
function acroEnd(G: Group, i: number, k: number): Spot {
  const slack = i === 3 ? slackOf(G.L, k) : null
  return slack ? { x: slack.x1 - 0.5, z: slack.z + 0.45 } : acroSpot(G, i, k)
}

/** Club passing round the ring: every beat each throws to the next; the fifth throw bonks `k % n`. */
function clubRing(G: Group, f: Frame, l: number, k: number): void {
  const { n } = G
  const m = Math.floor(l / RING_BEAT_S)
  const w = l - m * RING_BEAT_S
  const victim = k % n
  const cx = centre(G.L, k)
  const spots = Array.from({ length: n }, (_, i) => ringSpot(G, i, k))
  const yaws = spots.map((s) => angleTo(s.x, s.z, cx, 0.15) * 0.55)
  for (let i = 0; i < n; i++) {
    const side = camSide(yaws[i])
    const bonked = i === victim && l > 4.7
    const laughing = i !== victim && l > 4.85 && l < 6.4
    f.actors[i] = actor(spots[i].x, spots[i].z, yaws[i], (c) => (bonked ? bonk(c, l, side) : laughing ? laugh(c, l + i * 0.2) : ringJuggler(c, l, i, m, w, side)), { holds: true })
  }
  for (let i = 0; i < n; i++) {
    const to = (i + 1) % n
    const fs = camSide(yaws[i])
    const ts = camSide(yaws[to])
    const u = w / RING_FLIGHT_S
    if (m < 4) {
      if (w < RING_FLIGHT_S) f.flyers.push({ kind: 'club', a: { i, side: fs }, b: { i: to, side: ts }, u, h: 0.6, spin: u * TAU, colour: i })
      else f.flyers.push({ kind: 'club', a: { i: to, side: ts }, u: 0, h: 0, spin: 0, colour: i })
    } else if (m === 4 && w < RING_FLIGHT_S) {
      f.flyers.push({ kind: 'club', a: { i, side: fs }, b: to === victim ? { head: to } : { i: to, side: ts }, u, h: 0.6, spin: u * TAU, colour: i })
    } else if (to === victim) {
      // Off the head, high, onto the ground beside it.
      const g = { x: spots[to].x + 0.8, y: 0.1, z: spots[to].z + 0.3 }
      const b = (l - 4.7) / 0.65
      if (l < 5.35) f.flyers.push({ kind: 'club', a: { head: to }, b: g, u: b, h: 0.9, spin: b * TAU * 1.5, colour: i })
      else f.flyers.push({ kind: 'club', a: g, u: 0, h: 0, spin: 0, colour: i })
    } else f.flyers.push({ kind: 'club', a: { i: to, side: ts }, u: 0, h: 0, spin: 0, colour: i })
  }
  if (l > 4.7 && l < 5.3) f.marks.push({ kind: '!', i: victim })
  else if (l >= 5.3 && l < 6.2) f.marks.push({ kind: '?', i: victim })
}

function ringJuggler(c: Character, l: number, i: number, m: number, w: number, side: Side): void {
  const throwing = m <= 4 && w < 0.2
  c.reach(side, throwing ? 1.5 : w > 0.55 && m < 4 ? 0.9 : 0.6)
  c.reach(other(side), 0.35)
  c.bounce(l + i * 0.1, 1, 0.4)
}

/** Bonked: squashed, then sits down dazed with the head rolling, then stands and rubs its head (that hand busy). */
function bonk(c: Character, l: number, side: Side): void {
  const u = clamp((l - 4.7) / 0.3)
  if (l < 5.0) c.squash(0.3 * (1 - u) + 0.05).tilt(0.4)
  else if (l < 6.2) {
    c.sit().armsOut(0.35)
    c.head.rotation.z = Math.sin(l * 8) * 0.4
    c.head.rotation.x = 0.15
  } else c.armsUp(0.95, side).busyHands(side).tilt(0.3)
}

/** The closing bow of the acro phase (from 7.6 s), a small lean forward. */
const acroBow = (c: Character, l: number) => c.lean(0.7 * Math.sin(Math.PI * clamp((l - 7.6) / 0.8)))

/** Acro-yoga: the base lies down and lifts the flyer ("bird"), the spotter spots then applauds. */
function acro(G: Group, f: Frame, l: number, k: number, start: number): void {
  const { L, n } = G
  const [base, flyer, spot] = roles(k)
  const B = acroSpot(G, base, k)
  const fx = baseX(L, k) - 0.31
  const hold = l > 1.5 && l < 6.1
  f.actors[base] = actor(B.x, B.z, (Math.PI / 2) * 0.92, (c) => acroBase(c, l, hold), { struct: l < 6.1 })
  // The flyer steps in, is lifted to the horizontal, flies, comes down.
  const lift = smoothstep(1.5, 2.5, l) * (1 - smoothstep(5.1, 6.1, l))
  const step = smoothstep(1.0, 1.5, l) * (1 - smoothstep(6.1, 6.8, l))
  const flyX = lerp(lerp(B.x + 0.85, fx + 0.45, step), fx + 0.5, lift)
  const flyY = lift * (FEET_Y + 0.2) + Math.sin(Math.PI * lift) * 0.15
  const wobble = hold ? Math.sin(l * 4.3) * 0.05 : 0
  f.actors[flyer] = actor(flyX + wobble, B.z, (-Math.PI / 2) * 0.92, (c) => acroFlyer(c, l, lift, step, flyY), { struct: l > 1.0 && l < 6.1 })
  const S0 = acroSpot(G, spot, k)
  const spotX = lerp(S0.x, fx + 1.15, smoothstep(1.3, 2.0, l) * (1 - smoothstep(5.8, 6.6, l)))
  f.actors[spot] = actor(spotX + wobble * 0.8, S0.z, l > 1.3 && l < 6.6 ? -0.9 : 0, (c) => {
    if (l > 1.4 && l < 3.6) c.reach('L', 0.75).reach('R', 0.75).lean(0.3).squash(0.08)
    else if (l >= 3.6 && l < 6.0) c.clap(l).bounce(l, 1.4, 1)
    else if (l > 7.6) acroBow(c, l)
    else c.bounce(l, 1, 0.5)
  })
  if (l > 3.6 && l < 6.0) f.marks.push({ kind: 'heart', i: spot })
  for (let i = 3; i < n; i++) {
    const slack = i === 3 ? slackOf(L, k) : null
    if (slack) slackliner(f, i, acroSpot(G, i, k), slack, l)
    else sideJuggler(f, i, acroSpot(G, i, k), l)
  }
  if (l > 0.8 && l < 5.1) f.warp = start + 5.1 - 0.35
}

function acroBase(c: Character, l: number, hold: boolean): void {
  const down = smoothstep(0, 0.8, l) * (1 - smoothstep(6.6, 7.4, l))
  const legs = smoothstep(0.8, 1.3, l) * (1 - smoothstep(6.1, 6.6, l))
  lying(c, down)
  // Stretched legs carry the flyer (rest() leaves limb scales alone: `unstretch` resets them).
  c.legL.rotation.x = (-Math.PI / 2) * legs
  c.legR.rotation.x = (-Math.PI / 2) * legs
  c.legL.scale.y = 1 + 1.3 * legs
  c.legR.scale.y = 1 + 1.3 * legs
  if (legs > 0) c.reach('L', legs).reach('R', legs)
  if (hold) {
    const wob = Math.sin(l * 5) * 0.08
    c.legL.rotation.x += wob
    c.legR.rotation.x += wob
  }
  if (l > 7.6) acroBow(c, l)
}

function acroFlyer(c: Character, l: number, lift: number, step: number, flyY: number): void {
  c.root.position.y += flyY
  c.root.rotation.x = (Math.PI / 2) * lift * 0.98 + (step > 0 && lift === 0 ? 0.3 * step : 0)
  c.shadow.visible = lift < 0.2
  if (lift > 0.5) {
    if (l < 3.5) c.armsUp(1)
    else c.armsUp(0.55 + 0.4 * Math.sin(l * 9))
    c.legL.rotation.x = 0.35
    c.legR.rotation.x = 0.35
    c.head.rotation.x = -0.6
  }
  if (l > 7.6) acroBow(c, l)
}

/** The fourth walks the slackline, wobbles harder and harder ("!"), jumps off and claps. */
function slackliner(f: Frame, i: number, E: Spot, slack: NonNullable<Landmarks['slack']>, l: number): void {
  const on = l > 0.3 && l < 5.6
  const u = clamp((l - 0.7) / 4.4)
  const x = l < 0.3 ? E.x : l < 0.7 ? lerp(E.x, slack.x0 + 0.15, (l - 0.3) / 0.4) : l < 5.6 ? lerp(slack.x0 + 0.15, slack.x1 - 0.5, u) : slack.x1 - 0.5
  const z = l < 5.6 ? slack.z : lerp(slack.z, slack.z + 0.45, clamp((l - 5.6) / 0.5))
  const big = smoothstep(4.0, 5.0, l)
  f.actors[i] = actor(x, z, l > 0.7 && l < 5.6 ? 0.35 : 0, (c) => {
    if (l >= 0.3 && l < 0.7) c.hop((l - 0.3) / 0.4, 0.3)
    if (on) {
      c.root.position.y += slack.y + 0.02
      c.armsOut(1)
      c.root.rotation.z = Math.sin(l * 3.1) * (0.12 + big * 0.35)
      c.tilt(-Math.sin(l * 3.1) * 0.3)
      c.walk(u * 18, 0.35)
      if (big > 0) {
        c.armL.rotation.z -= Math.sin(l * 14) * 0.8 * big
        c.armR.rotation.z += Math.sin(l * 14) * 0.8 * big
      }
    } else if (l >= 5.6 && l < 6.1) {
      const u2 = (l - 5.6) / 0.5
      c.root.position.y += (slack.y + 0.02) * (1 - u2) + Math.sin(Math.PI * u2) * 0.25
      c.root.rotation.z = 0.6 * (1 - u2)
      c.armsUp(1)
    } else if (l >= 6.1 && l < 6.5) c.squash(0.18 * (1 - (l - 6.1) / 0.4))
    else if (l > 7.6) acroBow(c, l)
    else if (l >= 6.5) c.clap(l)
  })
  if (l > 4.6 && l < 5.9) f.marks.push({ kind: '!', i })
}

export function groupAct(n: number, L: Landmarks): Phase[] {
  const rxMax = (L.b.right - L.b.left) / 2 - 0.5
  const G: Group = { L, n, rx: Math.max(0.2, Math.min(1.25 + 0.3 * n, rxMax)), delta: n === 4 ? Math.PI / 8 : 0 }
  return [
    // Seven days: a longer walk to the next station, never a dash.
    { lead: L.wide ? 2.0 : 1.0, dur: 6.8, spot: (i, k) => ringSpot(G, i, k), play: (f, l, k) => clubRing(G, f, l, k) },
    { lead: 1.2, dur: 8.4, spot: (i, k) => acroSpot(G, i, k), end: (i, k) => acroEnd(G, i, k), play: (f, l, k, start) => acro(G, f, l, k, start) },
  ]
}
