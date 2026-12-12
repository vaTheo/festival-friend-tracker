// Le camp, one and two friends (spike scenarios/camp.ts). Alone: headtorch, the wrong tent, the
// right tent, pets the cat, naps in the hammock. Two: chai poured from high up (too much: a burnt
// hand), clink and hug, then one lies in the hammock and the other sits on its feet and is kicked off.
import { easeInOut, mixSpot, smoothstep, TAU, timeline, wrap, yawTo } from '@/domain/motion'
import { duoSpots, tentDoor, type DuoSpots, type Marks } from './layout'
import { at, holding, plus, say, walking, walkVia, type St } from './state'

const SOLO = [2.6, 0.8, 0.45, 1.0, 2.2, 0.8, 0.9, 2.0, 1.8, 0.6, 5.5, 0.6, 0.7, 3.4]
const DUO = [1.5, 0.9, 0.9, 2.0, 0.7, 0.6, 1.4, 1.8, 2.2, 0.6, 0.6, 1.6, 0.6, 1.6, 0.7, 3.6]

export function solo(L: Marks, t: number): St {
  const { index, u } = timeline(t, SOLO)
  const W = tentDoor(L, L.wrongTent)
  const W2 = { x: W.x, z: W.z + 0.45 }
  const R = tentDoor(L, L.rightTent)
  const Hf = { x: L.hammock.x, z: L.hammock.z + 0.45 }
  // Beside the cat (to its right), not in front of it: the cat stays in view while it is petted.
  const Pc = { x: L.cat.x + 0.65 * L.k, z: L.cat.z + 0.15 }
  // Lying root = the feet: this centres the body on the cloth.
  const Hl = { x: L.hammock.x + 0.45 * L.k, z: L.hammock.z }
  switch (index) {
    case 0:
      return holding(plus(walking(L.start, W, u), { k: 'sweep' }), 'torch')
    case 1:
      // Leans deep into the wrong tent, back to the camera.
      return holding(at(W, Math.PI, 'stand', { k: 'peek', lean: 0.25 + 0.75 * easeInOut(Math.min(1, u * 1.8)), out: 0.25 }), 'torch')
    case 2:
      // Jumps back out, spinning round to the camera.
      return say(holding(at(mixSpot(W, W2, u), Math.PI * (1 - u), 'stand', { k: 'hop', u, h: 0.4, up: 1 }), 'torch'), '!')
    case 3:
      return say(holding(at(W2, 0, 'stand', { k: 'puzzled', head: Math.sin(u * TAU * 3) * 0.75 }), 'torch'), '?')
    case 4:
      return holding(plus(walking(W2, R, u), { k: 'sweep' }), 'torch')
    case 5:
      return holding(at(R, Math.PI, 'stand', { k: 'peek', lean: 0.25 + 0.6 * easeInOut(Math.min(1, u * 2)) }), 'torch')
    case 6:
      // Found it: two happy hops.
      return say(holding(at(R, Math.PI * (1 - Math.min(1, u * 3)), 'stand', { k: 'hop', u: wrap(u * 2, 1), h: 0.3, up: 1 }), 'torch'), 'heart')
    case 7:
      return holding(walking(R, Pc, u), 'torch')
    case 8: {
      // Crouches to pet the cat under the hammock: three strokes, a heart.
      const amount = easeInOut(Math.min(1, u * 4)) * (1 - smoothstep(0.85, 1, u))
      const st = at(Pc, yawTo(Pc, L.cat, 0.3), 'stand', { k: 'pet', amount, stroke: Math.sin(u * TAU * 3) * 0.35 * amount })
      return u > 0.3 && u < 0.95 ? say(st, 'heart', 0.05, 0) : st
    }
    case 9:
      return at(mixSpot(Pc, Hl, easeInOut(u)), Math.PI / 2, 'lie', { k: 'lie', amount: easeInOut(u), lift: Math.sin(Math.PI * u) * 0.25 })
    case 10:
      return sleeping(at(Hl, Math.PI / 2, 'sleep', { k: 'sleep' }), t)
    case 11:
      return at(mixSpot(Hl, Hf, easeInOut(u)), (Math.PI / 2) * (1 - u), 'lie', { k: 'lie', amount: 1 - easeInOut(u), lift: Math.sin(Math.PI * u) * 0.2 })
    case 12:
      return at(Hf, 0, 'stand', { k: 'stretch', s: Math.sin(Math.PI * u) })
    default:
      return walking(Hf, L.start, u)
  }
}

/** Two "z" floating up in turn over the sleeper. */
function sleeping(st: St, t: number): St {
  let out = st
  for (let k = 0; k < 2; k++) {
    const v = wrap(t * 0.55 + k * 0.5, 1)
    if (v < 0.85) out = say(out, 'z', v * 0.45, -0.1 + v * 0.3)
  }
  return out
}

export function duo(L: Marks, i: number, t: number): St {
  const s = timeline(t, DUO)
  const P = duoSpots(L)
  return i === 0 ? pourer(L, P, s.index, s.u) : drinker(P, s.index, s.u, L)
}

/** Person 0: fetches the teapot, pours too much, clinks, hugs, lies in the hammock and kicks the sitter off. */
function pourer(L: Marks, P: DuoSpots, index: number, u: number): St {
  const towardsCup = yawTo(P.pour, P.S0, 0.35)
  switch (index) {
    case 0:
      return at(P.S1, yawTo(P.S1, L.fire, 0.3), 'sit', { k: 'sitBounce', look: P.S0 })
    case 1:
      return holding(walking(P.S1, P.front, u), 'pot')
    case 2:
      return holding(walking(P.front, P.pour, u), 'pot')
    case 3: {
      // Pours from high up, the stream visible from spout to cup.
      const amount = easeInOut(Math.min(1, u * 4))
      const st = { ...holding(at(P.pour, towardsCup, 'stand', { k: 'pour', amount }), 'pot'), potTilt: -1.1 * amount }
      return u > 0.15 && u < 0.97 ? { ...st, pour: 'from' } : st
    }
    case 4:
      // Overflow: jerks the pot back up.
      return holding(at(P.pour, towardsCup, 'stand', { k: 'jerk', u }), 'pot')
    case 5:
      return holding(at(P.pour, towardsCup, 'stand', { k: 'bounce', speed: 1.4, amount: 1.2 }), 'cupR')
    case 6: {
      const st = u < 0.4 ? walking(P.pour, P.clink, u / 0.4) : at(P.clink, yawTo(P.clink, P.S0, 0.35), 'stand', { k: 'clink', side: 'R', hop: clinkHop(u) })
      return holding(st, 'cupR')
    }
    case 7:
      return say(holding(at(mixSpot(P.clink, P.hug, Math.min(1, u * 4)), yawTo(P.hug, P.S0, 0.35), 'stand', { k: 'hug', sway: 0.7 }), 'cupR'), 'heart', 0.05, -0.3)
    case 8:
      return walking(P.hug, P.hf0, u)
    case 9:
      return at(mixSpot(P.hf0, P.hl0, easeInOut(u)), Math.PI / 2, 'lie', { k: 'lie', amount: easeInOut(u), lift: Math.sin(Math.PI * u) * 0.25 })
    case 10:
      return at(P.hl0, Math.PI / 2, 'lie', { k: 'lie', amount: 1, lift: 0 })
    case 11:
      // Someone is sitting on my feet: wriggles, arms flapping.
      return at(P.hl0, Math.PI / 2, 'lie', { k: 'wriggle' })
    case 12:
      // One big kick: both legs fly up and the sitter is flung off.
      return at(P.hl0, Math.PI / 2, 'lie', { k: 'kick', amount: Math.sin(Math.PI * Math.min(1, u * 1.6)) })
    case 13:
      // Laughs in the hammock.
      return at(P.hl0, Math.PI / 2, 'lie', { k: 'laughLying' })
    case 14:
      return at(mixSpot(P.hl0, P.hf0, easeInOut(u)), (Math.PI / 2) * (1 - u), 'lie', { k: 'lie', amount: 1 - easeInOut(u), lift: Math.sin(Math.PI * u) * 0.2 })
    default:
      return walkVia(P.hf0, P.front, P.S1, u)
  }
}

/** The little hop of the clink, cups raised (none before the cups meet). */
const clinkHop = (u: number) => (u > 0.55 && u < 0.85 ? (u - 0.55) / 0.3 : -1)

/** Person 1: sits with a cup, gets too much chai, clinks, hugs, sits on the sleeper's feet and is kicked off. */
function drinker(P: DuoSpots, index: number, u: number, L: Marks): St {
  const towardsPour = yawTo(P.S0, P.pour, 0.35)
  switch (index) {
    case 0:
      return holding(at(P.S0, yawTo(P.S0, L.fire, 0.3), 'sit', { k: 'sitCup', look: P.S1 }), 'cup')
    case 1:
    case 2:
      return holding(at(P.S0, towardsPour, 'sit', { k: 'sitWave' }), 'cup')
    case 3:
      return { ...holding(at(P.S0, towardsPour, 'sit', { k: 'sitHold' }), 'cup'), pour: 'to' }
    case 4:
      // Too much! Jumps up shaking the burnt hand.
      return say(holding(at(P.S0, towardsPour, 'stand', { k: 'burnt', u }), 'cup'), '!')
    case 5:
      return holding(at(P.S0, towardsPour, 'stand', { k: 'shake' }), 'cup')
    case 6:
      return holding(at(P.S0, yawTo(P.S0, P.clink, 0.35), 'stand', ...(u >= 0.4 ? [{ k: 'clink' as const, side: 'L' as const, hop: clinkHop(u) }] : [])), 'cup')
    case 7:
      return holding(at(P.S0, yawTo(P.S0, P.hug, 0.35), 'stand', { k: 'hug', sway: 0.7 }), 'cup')
    case 8:
      return walking(P.S0, P.hf1, u)
    case 9:
      return at(P.hf1, -0.6, 'stand', { k: 'eye', look: P.hl0 })
    case 10:
      // Hops up and plops down on the end of the hammock, on the friend's feet.
      return at(mixSpot(P.hf1, P.hl1, easeInOut(u)), 0, 'sit', { k: 'plop', u })
    case 11:
      // Bounces on the feet, delighted, arms up.
      return at(P.hl1, 0, 'sit', { k: 'bounceSit' })
    case 12:
      // Kicked off: flies up in an arc and lands sitting on the ground.
      return say(at(mixSpot(P.hl1, P.out1, easeInOut(u)), 0, 'sit', { k: 'flung', u }), '!')
    case 13:
      return say(at(P.out1, yawTo(P.out1, P.hl0, 0.55), 'sit', { k: 'dazed' }), '?')
    case 14:
      return at(P.out1, 0, 'stand', { k: 'getUp', u, h: 0.18 })
    default:
      return walking(P.out1, P.S0, u)
  }
}
