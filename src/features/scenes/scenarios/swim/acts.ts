// La baignade, the acts of one and two as pure base poses (spike scenarios/swim/acts.ts); three and
// more are in groups.ts. Each act is a loop (timeline over fixed durations), flights are parabolas
// between fixed spots, nothing integrates.
//   1 : toe in, brrr, run-up, cannonball, float spitting a fountain, shower under the waterfall
//       (cold shock, then happy scrubbing), swim back, climb the ladder.
//   2 : sneak and push off the jetty, splash fight face to face, shoulder ride, tumble, then both
//       squeeze under the waterfall's shower.
import { clamp, lerp, lerpAngle, smoothstep, timeline, yawTo, easeInOut, type Spot } from '@/domain/motion'
import { JUMP_H, queue, RIDE_Y, synchro } from './groups'
import { CHEST, DECK, deckAt, FLOAT_Y, LADDER, type Layout } from './layout'
import { add, back, bob, climb, deckWalk, flight, fountain, fwd, move, P, splashed, toBank, type Pose } from './pose'

/** A swimmer under the waterfall stands waist-deep: more body shows. */
const SHOWER_LIFT = 0.26

// ---------------------------------------------------------------- 1 person
const D1 = [0.9, 1.3, 1.8, 0.9, 0.75, 0.85, 0.7, 2.8, 1.6, 2.4, 2.8]

/** Under the waterfall: waist-deep, facing us, drops raining on the head. */
function shower(at: Spot, t: number, u: number, i: number, lean = 0): Pose {
  const p = P(at.x, at.z, bob(t, i) + SHOWER_LIFT, 0, 'shower', u)
  p.spray = { kind: 'rain', x: at.x, y: 1.75, z: at.z, x2: lean, y2: p.y + 1.25, z2: 0, u: 0 }
  return p
}

function solo(L: Layout, t: number): Pose {
  const { index, u } = timeline(t, D1)
  const t0 = t - u * D1[index]
  const floatEnd = add(L.land, 0.6 * L.k, 0)
  const edge = deckAt(L, 0.92)
  switch (index) {
    case 0:
      return climb(L, u, yawTo(floatEnd, L.ladderWater))
    case 1:
      return deckWalk(L, 0.92, u, 'walk')
    case 2:
      return P(edge.x, edge.z, DECK, fwd(L), 'toe', u)
    case 3: {
      const p = move(edge, deckAt(L, 0.4), u, DECK, DECK, 'walk')
      p.yaw = lerpAngle(fwd(L), back(L), smoothstep(0, 0.25, u))
      return p
    }
    case 4: {
      const p = move(deckAt(L, 0.4), L.tip, u, DECK, DECK, 'run')
      p.yaw = lerpAngle(back(L), fwd(L), smoothstep(0, 0.2, u))
      return p
    }
    case 5:
      return flight(L.tip, L.land, u, DECK, CHEST, JUMP_H, 'tuck', fwd(L))
    case 6: {
      const p = P(L.land.x, L.land.z, CHEST - 0.2 * Math.sin(Math.PI * u), lerpAngle(fwd(L), 0, u), u < 0.5 ? 'tread' : 'spit', u)
      return splashed(p, t0, L.land, 1.7)
    }
    case 7: {
      // Floats on the back along x, spitting a little fountain, drifting.
      const lie = smoothstep(0, 0.15, u) * (1 - smoothstep(0.86, 1, u))
      const p = P(lerp(L.land.x, floatEnd.x, u), L.land.z, lerp(CHEST, FLOAT_Y, lie), lerpAngle(0, Math.PI / 2, lie), 'float', u, { lie })
      p.wet = true
      splashed(p, t0 - D1[6], L.land, 1.7)
      return u > 0.2 && u < 0.85 ? fountain(p, -1) : p
    }
    case 8: {
      const p = move(floatEnd, L.shower, u, CHEST, bob(t, 0) + SHOWER_LIFT * smoothstep(0.8, 1, u), 'swim')
      p.yaw = lerpAngle(p.yaw, 0, smoothstep(0.75, 1, u))
      return p
    }
    case 9:
      return shower(L.shower, t, u, 0)
    default: {
      const p = move(L.shower, L.ladderWater, u, CHEST, CHEST, 'swim')
      p.y = lerp(bob(t, 0) + SHOWER_LIFT, CHEST, smoothstep(0, 0.15, u))
      return p
    }
  }
}

// ---------------------------------------------------------------- 2 people
const D2 = [1.6, 0.5, 0.65, 1.1, 0.85, 1.0, 3.6, 0.8, 2.6, 0.75, 1.0, 1.5, 3.2, 2.6, 0.8, 1.4]
const FIGHT_BEAT = 0.9

/** The pair's fixed spots, from the layout (k scales the along-x distances). */
function pairSpots(L: Layout) {
  const k = L.k
  const F0 = { x: L.land.x - 0.25 * k, z: 0.75 }
  const F1 = { x: L.land.x + 1.05 * k, z: 0.75 }
  const R1 = add(F0, 1.4 * k, 0)
  return {
    F0,
    F1,
    R1,
    fallSpot: add(R1, -0.2 * L.squeeze, -0.42),
    Lw2: add(L.ladderWater, 0.5 * L.squeeze, 0.3),
    beside: add(L.shower, -0.85 * k, 0.3),
    /** a's place under the shower, b's once it squeezed in. */
    showerA: { x: L.shower.x + 0.3 * k, z: L.shower.z },
    showerB: { x: L.shower.x - 0.32 * L.squeeze, z: L.shower.z },
    tipB: deckAt(L, 0.95),
    pushA: deckAt(L, 0.74),
  }
}

function pair(L: Layout, i: number, t: number): Pose {
  const { index, u } = timeline(t, D2)
  const t0 = t - u * D2[index]
  const S = pairSpots(L)
  const { F0, F1, R1, fallSpot, Lw2, beside, tipB, pushA } = S
  const a = i === 0
  switch (index) {
    case 0:
      return a ? deckWalk(L, 0.74, u, 'tiptoe', 0.25) : P(tipB.x, tipB.z, DECK, fwd(L), 'toe', u * 0.9)
    case 1:
      return a ? P(pushA.x, pushA.z, DECK, fwd(L), 'push', u) : P(tipB.x, tipB.z, DECK, fwd(L), 'windmill', u)
    case 2:
      return a ? P(pushA.x, pushA.z, DECK, fwd(L), 'push', 1) : flight(tipB, L.land, u, DECK, CHEST, 0.3, 'fall', fwd(L))
    case 3:
      if (a) return P(pushA.x, pushA.z, DECK, lerpAngle(fwd(L), 0.4, u), 'laugh', u)
      return fountain(splashed(P(L.land.x, L.land.z, bob(t, i), yawTo(L.land, pushA, 0.35), 'spit', u), t0, L.land, 1.3), -1)
    case 4:
      return a ? flight(pushA, F0, u, DECK, CHEST, JUMP_H, 'tuck', fwd(L)) : move(L.land, F1, u, CHEST, CHEST, 'swim')
    case 5: {
      const me = a ? F0 : F1
      const p = P(me.x, me.z, bob(t, i), lerpAngle(a ? fwd(L) : yawTo(L.land, F1), yawTo(me, a ? F1 : F0, 0.35), smoothstep(0, 0.4, u)), a ? 'tread' : 'laugh', u)
      return a ? splashed(p, t0, F0, 1.5) : p
    }
    case 6: {
      // Splash fight: one sweeps water at the other, who flinches; then the other way round.
      const w = (t - t0) / FIGHT_BEAT
      const thrower = Math.floor(w) % 2 === 0 ? 0 : 1
      const v = w - Math.floor(w)
      const me = a ? F0 : F1
      const other = a ? F1 : F0
      const p = P(me.x, me.z, bob(t, i), yawTo(me, other, 0.35), thrower === i ? 'throw' : 'flinch', thrower === i ? v : clamp((v - 0.45) / 0.55))
      if (thrower === i && v > 0.3) p.spray = { kind: 'arc', x: me.x + Math.sign(other.x - me.x) * 0.3, y: 0.15, z: me.z + 0.05, x2: other.x, y2: 0.75, z2: other.z + 0.05, u: clamp((v - 0.3) / 0.45) }
      return p
    }
    case 7: {
      // b climbs onto a's shoulders.
      if (a) return P(F0.x, F0.z, CHEST - 0.12 * Math.sin(Math.PI * u), lerpAngle(yawTo(F0, F1, 0.35), 0.3, u), 'carry', u)
      const p = flight(F1, add(F0, 0, -0.05), u, CHEST, RIDE_Y, 0.3, u < 0.6 ? 'climb' : 'ride', lerpAngle(yawTo(F1, F0, 0.35), 0, u))
      p.air = false
      return p
    }
    case 8: {
      const x = lerp(F0.x, R1.x, easeInOut(u))
      if (a) return P(x, F0.z, bob(t, i) - 0.03, 0.35, 'carry', u)
      return P(x, F0.z - 0.05, RIDE_Y + 0.035 * Math.sin(t * 2.6) + 0.03 * Math.sin(t * 7), 0.1, 'ride', u)
    }
    case 9:
      if (a) return P(R1.x, R1.z, bob(t, i), lerpAngle(0.35, -0.5, u), u < 0.4 ? 'carry' : 'laugh', u)
      return flight(add(R1, 0, -0.05), fallSpot, u, RIDE_Y, CHEST, 0.25, 'fallback', 0.1)
    case 10:
      if (a) return P(R1.x, R1.z, bob(t, i), -0.5, 'laugh', u)
      return fountain(splashed(P(fallSpot.x, fallSpot.z, bob(t, i), lerpAngle(0.1, 0.3, u), 'spit', u), t0, fallSpot, 1.3), 1)
    case 11: {
      // Both swim to the waterfall: a goes under it, b waits beside it.
      const p = a ? move(R1, L.shower, u, CHEST, CHEST, 'swim') : move(fallSpot, beside, u, CHEST, CHEST, 'swim')
      p.yaw = lerpAngle(p.yaw, a ? 0 : yawTo(beside, L.shower, 0.35), smoothstep(0.75, 1, u))
      if (a) p.y += SHOWER_LIFT * smoothstep(0.8, 1, u)
      return p
    }
    case 12:
      return pairShower(L, S, i, t, u)
    case 13: {
      const p = a ? move(S.showerA, Lw2, u, CHEST, CHEST, 'swim') : move(S.showerB, L.ladderWater, u, CHEST, CHEST, 'swim')
      p.y = lerp(bob(t, i) + SHOWER_LIFT, CHEST, smoothstep(0, 0.15, u))
      return p
    }
    case 14:
      if (a) return P(Lw2.x, Lw2.z, bob(t, i), lerpAngle(yawTo(R1, Lw2), yawTo(Lw2, L.ladderDeck), smoothstep(0, 0.4, u)), 'tread', u)
      return climb(L, u, yawTo(fallSpot, L.ladderWater))
    default: {
      if (a) return u < 0.35 ? move(Lw2, L.ladderWater, u / 0.35, CHEST, CHEST, 'wade') : climb(L, (u - 0.35) / 0.65, yawTo(Lw2, L.ladderWater))
      const p = move(deckAt(L, LADDER), tipB, clamp(u / 0.75), DECK, DECK, u < 0.75 ? 'walk' : 'stand')
      p.yaw = lerpAngle(toBank(L), fwd(L), smoothstep(0, 0.25, u))
      return p
    }
  }
}

/** a showers happily; b laughs, then squeezes in too and they bump each other under the water. */
function pairShower(L: Layout, S: ReturnType<typeof pairSpots>, i: number, t: number, u: number): Pose {
  const w = smoothstep(0.42, 0.58, u)
  const both = u > 0.58
  if (i === 0) return shower({ x: L.shower.x + 0.3 * L.k * w, z: L.shower.z }, t, u, i, both ? 1 : 0)
  const me = { x: lerp(S.beside.x, S.showerB.x, w), z: lerp(S.beside.z, S.showerB.z, w) }
  if (u < 0.42) return P(me.x, me.z, bob(t, i), yawTo(S.beside, L.shower, 0.35), 'laugh', u)
  if (!both) return P(me.x, me.z, bob(t, i) + SHOWER_LIFT * w, yawTo(me, L.shower, 0.3), 'wade', t * 9)
  return shower(me, t, (u - 0.58) / 0.42, i, -1)
}

export type ActKind = 'solo' | 'pair' | 'queue' | 'synchro'
export const actOf = (n: number): ActKind => (n <= 1 ? 'solo' : n === 2 ? 'pair' : n <= 5 ? 'queue' : 'synchro')

/** Base place, facing and act of person i of n at time t (no click, no change). */
export function base(L: Layout, n: number, i: number, t: number): Pose {
  const kind = actOf(n)
  if (kind === 'solo') return solo(L, t)
  if (kind === 'pair') return pair(L, i, t)
  if (kind === 'queue') return queue(L, n, i, t)
  return synchro(L, n, i, t)
}
