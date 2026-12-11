// La récré, alone and in two (spike scenarios/games.ts). Alone (9.4 s): blows five bubbles, jumps
// to pop them, one gets away and lands on its nose, then a ribbon spin and a wave. Two: frisbee back
// and forth (two plain throws, a running catch, a throw too high and a fetch, two plain throws), then
// rock-paper-scissors (the winner spins, the loser flops) and back to the frisbee. Pure in time.
import { clamp, lerp, seg, TAU, wrap, yawTo, type Spot } from '@/domain/motion'
import type { Rng } from '@/domain/seed'
import { camSide, otherSide, type Side } from '@/features/scenes/engine/scenario'
import { along, flop, idle, kick, travel, type Act, type End, type Frame, type Plan } from './acts'
import type { Layout } from './layout'

/** Seconds of one bubbles-and-ribbon loop. */
export const BUBBLES_CYCLE = 9.4
/** Times the five bubbles are popped (the fourth gets away). */
const POPS = [1.9, 2.55, 3.2, 3.85, 4.5]
const MISS = 3
/** Height where a jump pops a bubble. */
const REACH = 1.62

interface Bubbles {
  L: Layout
  home: Spot
  X: number[]
  X5: number
  keys: [number, number][]
  wand: { x: number; y: number; z: number }
}

/** 1 person: blows bubbles, chases and pops them by jumping (one gets away and pops on its nose), ribbon spin. */
export function bubblesPlan(L: Layout): Plan {
  // The third pop is 1.1 aside (the spike's 1.4 made a dash faster than a frame step allows).
  const home = { x: L.mid - 0.2 * Math.min(1, L.hw), z: 0.05 }
  const sc = clamp((L.hw - 0.45) / 1.6, 0.42, 1)
  const X = [0.9, -0.55, 1.1, 0.35, -1.05].map((d) => clamp(home.x + d * sc, L.bounds.left + 0.1, L.bounds.right - 0.1))
  const X5 = home.x - 0.35 * sc
  const keys: [number, number][] = [
    [0, home.x],
    [1.3, home.x],
  ]
  POPS.forEach((p, k) => keys.push([p - 0.25, X[k]], [p + 0.25, X[k]]))
  keys.push([5.0, X5], [5.9, X5], [6.4, home.x], [BUBBLES_CYCLE, home.x])
  const B: Bubbles = { L, home, X, X5, keys, wand: { x: home.x + 0.34, y: 0.98, z: home.z + 0.15 } }
  return { frame: (time) => bubblesFrame(B, time) }
}

function bubblesFrame(B: Bubbles, time: number): Frame {
  const { home, X } = B
  const s = wrap(time, BUBBLES_CYCLE)
  const { x, v } = along(B.keys, s)
  const marks: Frame['marks'] = []
  let act: Act
  const hopK = POPS.findIndex((p) => Math.abs(s - p) < 0.25)
  if (s < 1.3) {
    // Blow: wand to the mouth, cheeks out.
    act = {
      x,
      z: home.z,
      yaw: 0.55,
      pose: (c) => {
        c.armR.rotation.x = -1.9
        c.armR.rotation.z = -0.25
        c.head.rotation.x = 0.1 + 0.05 * Math.sin(time * 9)
        c.squash(-0.04 * Math.sin(time * 9))
      },
    }
  } else if (hopK >= 0) {
    const u = (s - (POPS[hopK] - 0.25)) / 0.5
    const miss = hopK === MISS
    act = {
      x,
      z: home.z,
      yaw: 0.25 * Math.sign(X[hopK] - home.x),
      pose: (c) => {
        c.hop(u, 0.45).armsUp(1, 'R')
        c.armL.rotation.z = -1.0
        if (miss && u > 0.6) c.tilt(0.35)
      },
    }
  } else if (Math.abs(v) > 0.01) {
    act = { x, z: home.z, yaw: Math.sign(v) * 1.2, moving: true, pose: (c) => c.walk(time * 16, 1).lean(0.25) }
  } else if (s >= 4.75 && s < 5.9) {
    // The missed bubble comes down on its nose.
    const look = s < 5.35
    act = {
      x,
      z: home.z,
      yaw: 0,
      pose: (c) => {
        if (look) {
          c.head.rotation.x = -0.5
          c.armsUp(0.3)
        } else {
          c.squash(0.18 * Math.max(0, 1 - (s - 5.35) * 4))
          c.armsOut(1)
          c.tilt(0.25 * Math.sin(time * 14))
        }
      },
    }
    marks.push({ kind: look ? '?' : '!', i: 0 })
  } else if (s >= 6.4 && s < 8.4) {
    const r = s - 6.4
    act = { x, z: home.z, yaw: r * TAU * 1.25, pose: (c) => c.armsUp(0.95, 'R').bounce(time, 1.2, 0.5) }
  } else {
    act = { x, z: home.z, yaw: 0.2, pose: (c) => c.wave(time, 'R').bounce(time, 1, 0.8) }
  }
  const ribbon = s >= 6.25 && s < 8.55 ? { i: 0, r: s - 6.4 } : undefined
  return { acts: [act], marks, bubbles: bubbleSpots(B, s), ribbon }
}

/** The bubbles in flight at loop time s: born at the wand, popped by a jump (or on the nose). */
function bubbleSpots(B: Bubbles, s: number): NonNullable<Frame['bubbles']> {
  const { home, X, X5, wand } = B
  const out: NonNullable<Frame['bubbles']> = []
  for (let k = 0; k < POPS.length; k++) {
    const b0 = 0.25 + 0.2 * k
    const end = k === MISS ? 5.35 : POPS[k]
    if (s < b0 || s > end + 0.1) continue
    if (s > end) {
      // Pop: a quick swell.
      out.push({ x: k === MISS ? X5 : X[k], y: k === MISS ? 1.45 : REACH, z: home.z + 0.1, s: 1.7 })
      continue
    }
    const grow = clamp((s - b0) / 0.15)
    let bx: number
    let by: number
    if (k === MISS && s > POPS[k]) {
      // Missed: drifts over, then comes down on the head.
      const u = seg(POPS[k], 5.0, s)
      bx = lerp(X[k], X5, u)
      by = lerp(lerp(1.95, 2.0, u), 1.45, seg(5.0, 5.35, s))
    } else {
      const u = (s - b0) / (POPS[k] - b0)
      bx = lerp(wand.x, X[k], u) + 0.12 * Math.sin(4 * s + k * 1.7) * Math.sin(Math.PI * u)
      by = lerp(wand.y, k === MISS ? 1.95 : REACH, Math.sin((Math.PI / 2) * u))
    }
    out.push({ x: bx, y: Math.min(by, B.L.bounds.ceiling(home.z) - 0.18), z: home.z + 0.1 + 0.08 * Math.sin(k * 2.1), s: grow })
  }
  return out
}

// ---------------------------------------------------------------- two: frisbee, rock-paper-scissors

type Throw = 'n' | 'run' | 'miss'
const LEGS: readonly { t: 0 | 1; kind: Throw; dur: number }[] = [
  { t: 0, kind: 'n', dur: 1.5 },
  { t: 1, kind: 'n', dur: 1.5 },
  { t: 0, kind: 'run', dur: 2.3 },
  { t: 1, kind: 'miss', dur: 3.3 },
  { t: 0, kind: 'n', dur: 1.5 },
  { t: 1, kind: 'n', dur: 1.5 },
]
const FRISBEE_S = LEGS.reduce((a, l) => a + l.dur, 0)
const RPS_S = 6.2
export const FRISBEE_CYCLE = FRISBEE_S + RPS_S
/** Rock-paper-scissors draws per stage, replayed in turn loop after loop. */
const RPS_DRAWS = 8

interface Duo {
  L: Layout
  /** Per loop (mod RPS_DRAWS): who wins and the winner's sign (0 rock, 1 paper, 2 scissors). */
  draws: { winner: number; sign: number }[]
  home: Spot[]
  yaw: number[]
  side: Side[]
  runTo: Spot
  fetch: Spot
  ground: End
}

/** 2 people: frisbee back and forth (a running catch, a miss and a fetch), then rock-paper-scissors. */
export function frisbeePlan(L: Layout, rng: Rng): Plan {
  const d = Math.max(0.45, Math.min(L.hw - 0.55, 2.3))
  const home: Spot[] = [
    { x: L.mid - d, z: 0.05 },
    { x: L.mid + d, z: -0.2 },
  ]
  const yaw = [yawTo(home[0], home[1], 0.35), yawTo(home[1], home[0], 0.35)]
  // The running catch stays on stage: on a small stage the run goes more into depth.
  const runTo: Spot = { x: clamp(home[1].x + 1.0, L.x0, Math.min(L.x1, L.bounds.right) - 0.25), z: home[1].z - (L.roomy ? 0.35 : 0.6) }
  const D: Duo = {
    L,
    draws: Array.from({ length: RPS_DRAWS }, () => ({ winner: rng() < 0.5 ? 0 : 1, sign: Math.floor(rng() * 3) })),
    home,
    yaw,
    side: [camSide(yaw[0]), camSide(yaw[1])],
    runTo,
    fetch: { x: Math.max(home[0].x - 1.3, L.bounds.left + 0.1), z: home[0].z + 0.3 },
    ground: { p: [home[0].x + 0.3, 0.03, home[0].z + 0.4] },
  }
  return { frame: (time) => duoFrame(D, time) }
}

function duoFrame(D: Duo, time: number): Frame {
  const loop = Math.floor(time / FRISBEE_CYCLE)
  const s = time - loop * FRISBEE_CYCLE
  if (s >= FRISBEE_S) return rps(D, s - FRISBEE_S, time, loop)
  let t0 = 0
  for (const l of LEGS) {
    if (s < t0 + l.dur) return leg(D, l.kind, l.t, s - t0, time)
    t0 += l.dur
  }
  return leg(D, 'n', 1, 1.5, time)
}

const hand = (D: Duo, i: number): End => ({ i, side: D.side[i] })
const stand = (D: Duo, i: number, time: number): Act => ({ x: D.home[i].x, z: D.home[i].z, yaw: D.yaw[i], pose: idle(time, i * 0.7) })
/** The frisbee held still in one hand. */
const held = (end: End): Frame['frisbee'] => ({ a: end, b: end, u: 0, h: 0, spin: false })

/** One throw from T to the other: plain, a running catch, or too high (a miss and a fetch). */
function leg(D: Duo, kind: Throw, T: 0 | 1, s: number, time: number): Frame {
  const { home, yaw } = D
  const R = 1 - T
  const acts: Act[] = [stand(D, 0, time), stand(D, 1, time)]
  const marks: Frame['marks'] = []
  const sT = D.side[T]
  const sR = D.side[R]
  // Thrower: arm back, then snap forward.
  acts[T].pose = (c) => {
    const arm = sT === 'L' ? c.armL : c.armR
    if (s < 0.35) {
      arm.rotation.x = 1.1 * (s / 0.35)
      arm.rotation.z = (sT === 'L' ? -1 : 1) * 0.5
      c.lean(-0.15)
    } else if (s < 0.8) {
      c.reach(sT, 1)
      c.lean(0.2)
    } else c.bounce(time, 0.8, 0.4)
  }
  let frisbee: Frame['frisbee']
  if (kind === 'n') {
    acts[R].pose = (c) => {
      if (s > 0.85 && s < 1.4) c.reach(sR, 1)
      if (s > 1.25 && s < 1.4) c.squash(0.08)
      else if (s >= 1.4) c.bounce(time, 0.8, 0.4)
    }
    frisbee = s < 0.35 ? held(hand(D, T)) : s < 1.25 ? { a: hand(D, T), b: hand(D, R), u: (s - 0.35) / 0.9, h: 0.35, spin: true } : held(hand(D, R))
  } else if (kind === 'run') {
    // A high lob: the receiver sprints out and jumps for it.
    if (s >= 0.45 && s < 1.05) acts[R] = travel(home[R], D.runTo, (s - 0.45) / 0.6, time)
    else if (s >= 1.05 && s < 1.55) {
      const u = (s - 1.05) / 0.5
      acts[R] = { x: D.runTo.x, z: D.runTo.z, yaw: yawTo(D.runTo, home[T], 0.35), pose: (c) => c.hop(u, 0.42).armsUp(1, sR) }
    } else if (s >= 1.55) {
      acts[R] = travel(D.runTo, home[R], (s - 1.55) / 0.7, time, false)
      if (!acts[R].moving) acts[R] = stand(D, R, time)
    }
    frisbee = s < 0.35 ? held(hand(D, T)) : s < 1.3 ? { a: hand(D, T), b: hand(D, R), u: (s - 0.35) / 0.95, h: 0.9, spin: true } : held(hand(D, R))
    if (s > 1.3 && s < 2.0) marks.push({ kind: 'heart', i: R })
  } else {
    // Too high: jumps late, the frisbee lands behind, a sheepish fetch while the thrower laughs.
    const { fetch } = D
    const g: End = { p: [fetch.x + 0.3, 0.03, fetch.z] }
    const g2: End = { p: [fetch.x, 0.03, fetch.z] }
    if (s < 1.5) {
      acts[R].pose = (c) => {
        if (s > 0.9 && s < 1.1) c.reach(sR, 1)
        if (s >= 1.1) c.hop((s - 1.1) / 0.4, 0.35).armsUp(1, sR)
      }
    } else if (s < 1.65) {
      acts[R] = { x: home[R].x, z: home[R].z, yaw: lerp(yaw[R], -1.3, (s - 1.5) / 0.15), pose: (c) => c.tilt(0.3) }
    } else if (s < 2.25) acts[R] = travel(home[R], fetch, (s - 1.65) / 0.6, time)
    else if (s < 2.6) {
      acts[R] = {
        x: fetch.x,
        z: fetch.z,
        yaw: -0.9,
        pose: (c) => {
          c.lean(0.7)
          c.reach(otherSide(sR), 0.6)
        },
      }
    } else {
      acts[R] = travel(fetch, home[R], (s - 2.6) / 0.7, time, false)
      if (!acts[R].moving) acts[R] = stand(D, R, time)
    }
    if (s >= 1.45 && s < 2.6) {
      acts[T].pose = (c) => {
        c.clap(time, 1.6)
        c.bounce(time, 2, 1)
        c.tilt(0.3)
      }
    }
    if (s >= 1.45 && s < 2.1) marks.push({ kind: '?', i: R })
    const grab: End = { i: R, side: otherSide(sR) }
    frisbee =
      s < 0.35
        ? held(hand(D, T))
        : s < 1.45
          ? { a: hand(D, T), b: g, u: (s - 0.35) / 1.1, h: 1.45, spin: true }
          : s < 1.65
            ? { a: g, b: g2, u: (s - 1.45) / 0.2, h: 0, spin: true }
            : s < 2.45
              ? held(g2)
              : held(grab)
  }
  return { acts, marks, frisbee }
}

/** Rock-paper-scissors at r s into it: walk to the middle, pump three times, signs, a winner and a loser, back. */
function rps(D: Duo, r: number, time: number, loop: number): Frame {
  const { L, home } = D
  const { winner, sign: wThrow } = D.draws[loop % RPS_DRAWS]
  const loser = 1 - winner
  const throws = [0, 0]
  throws[winner] = wThrow
  throws[loser] = (wThrow + 2) % 3
  const gap = Math.min(0.42, Math.max(0.3, L.hw / 2))
  const meet: Spot[] = [
    { x: L.mid - gap, z: 0.0 },
    { x: L.mid + gap, z: -0.05 },
  ]
  const acts: Act[] = []
  const marks: Frame['marks'] = []
  for (const i of [0, 1]) {
    const y = yawTo(meet[i], meet[1 - i], 0.3)
    const sd = camSide(y)
    const m = meet[i]
    if (r < 0.9) {
      const a = travel(home[i], m, r / 0.9, time, false)
      acts.push(a.moving ? a : { ...a, yaw: y })
    } else if (r < 2.1) {
      const pump = Math.abs(Math.sin((Math.PI * 3 * (r - 0.9)) / 1.2))
      acts.push({
        x: m.x,
        z: m.z,
        yaw: y,
        pose: (c) => {
          c.armsUp(0.15 + 0.55 * pump, sd)
          c.squash(0.05 * pump)
        },
      })
    } else if (r < 2.6) {
      acts.push({ x: m.x, z: m.z, yaw: y, pose: (c) => c.reach(sd, 1) })
    } else if (r < 4.8) {
      if (i === winner) {
        const u = r - 2.6
        acts.push({
          x: m.x,
          z: m.z,
          yaw: u < 1 ? y + u * TAU : y,
          pose: (c) => {
            if (u < 1) c.hop(wrap(u * 2, 1), 0.35).armsUp(1)
            else c.wave(time, sd).bounce(time, 2, 1)
          },
        })
      } else {
        const u = seg(2.75, 3.05, r)
        acts.push({
          x: m.x,
          z: m.z,
          yaw: y,
          pose: (c) => {
            if (r < 2.75) c.squash(0.15).tilt(0.4)
            else {
              flop(c, u)
              kick(c, time, 10, 0.4 * u, -0.4)
            }
          },
        })
      }
    } else if (r < 5.2) {
      acts.push({
        x: m.x,
        z: m.z,
        yaw: y,
        pose: (c) => {
          if (i === loser) flop(c, 1 - (r - 4.8) / 0.4)
        },
      })
    } else {
      const a = travel(m, home[i], (r - 5.2) / 1.0, time, false)
      acts.push(a.moving ? a : { ...a, yaw: D.yaw[i] })
    }
  }
  if (r >= 2.6 && r < 3.1) marks.push({ kind: '!', i: loser })
  const ground = D.ground
  const frisbee: Frame['frisbee'] =
    r < 0.3 ? { a: hand(D, 0), b: ground, u: r / 0.3, h: 0, spin: false } : r < 5.95 ? held(ground) : { a: ground, b: hand(D, 0), u: (r - 5.95) / 0.25, h: 0.1, spin: false }
  const signs =
    r >= 2.1 && r < 4.4
      ? [
          { i: 0, kind: throws[0] },
          { i: 1, kind: throws[1] },
        ]
      : undefined
  return { acts, marks, frisbee, rps: signs }
}
