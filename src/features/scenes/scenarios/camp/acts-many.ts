// Le camp, three and more friends (spike scenarios/camp.ts). Three to five round the fire: a drum
// circle passing the beat, then all together; one friend (another each loop) pokes the fire, sparks,
// lands on its bottom; chai and cheers. Six and more: chat in two rows, one slips away and hides,
// the others search, find it and close into a wobbly group hug that topples.
import { clamp, easeInOut, mixSpot, pingpong, smoothstep, TAU, timeline, yawTo, type Spot } from '@/domain/motion'
import { fireSpots, formation, hugSpot, searchSpot, seatOf, type Marks } from './layout'
import { at, holding, plus, say, walking, walkVia, type Pose, type St } from './state'

const FIRE = [5.0, 1.4, 0.6, 1.0, 2.2, 0.6, 0.8, 0.5, 1.1, 2.6, 1.2, 1.2]
const SEARCH = [3.0, 1.6, 2.0, 2.0, 0.8, 2.0, 2.6, 0.8, 1.2, 0.6, 3.2]
/** Seconds of one drummer's beat while it goes round the circle. */
const BEAT = 0.55
/** The searcher who spots the lost friend. */
const FINDER = 2

const stepStart = (durations: readonly number[], index: number) => durations.slice(0, index).reduce((a, b) => a + b, 0)
const FIRE_LOOP = stepStart(FIRE, FIRE.length)

export function fireAct(L: Marks, n: number, i: number, t: number): St {
  const s = timeline(t, FIRE)
  const seat = seatOf(L, n, i)
  const face = yawTo(seat, L.fire, 0.3)
  const poker = s.loop % n
  const local = t - s.loop * FIRE_LOOP - stepStart(FIRE, s.index)
  if (s.index === 0) return drumRound(L, n, i, local, seat, face)
  if (s.index === 1) {
    // Everyone together, faster: hands never rest and the whole circle sways and nods as one.
    const lift = 0.5 - 0.5 * Math.cos(TAU * (local / 0.35))
    return at(seat, face, 'sit', { k: 'drumAll', lift, roll: Math.sin(local * 3.1) * 0.12 * Math.sin((Math.PI * local) / FIRE[1]) })
  }
  if (i === poker && s.index >= 2 && s.index <= 8) return poking(L, seat, face, s.index, s.u, local)
  return watching(L, n, seat, face, s.index, s.u, poker, i)
}

/** The beat goes round the circle: the active drummer lifts both hands high and slams. */
function drumRound(L: Marks, n: number, i: number, local: number, seat: Spot, face: number): St {
  const k = Math.floor(local / BEAT)
  const v = (local % BEAT) / BEAT
  const active = k % n
  const lift = v < 0.6 ? easeInOut(v / 0.6) : 1 - smoothstep(0.6, 0.8, v)
  const there = seatOf(L, n, active)
  // Half stands up with both hands high, then slams down: big enough to read at 44 px.
  if (i === active) return at(seat, face, 'sit', { k: 'drum', lift, rise: lift * 0.24, slam: v > 0.6 && v < 0.85 })
  // The next one is ready: leans in, hands hovering, watching the drummer.
  if (i === (active + 1) % n) return at(seat, face, 'sit', { k: 'drumWatch', lift: 0.25 + 0.15 * v, lean: 0.45, look: there })
  return at(seat, face, 'sit', { k: 'drumIdle', look: there })
}

function poking(L: Marks, seat: Spot, face: number, index: number, u: number, local: number): St {
  const P = fireSpots(L, seat)
  const pokeYaw = yawTo(P.poke, L.fire, 0.3)
  const stick = P.side > 0 ? 'stickR' : 'stickL'
  switch (index) {
    case 2:
      return at(seat, face, 'stand', { k: 'getUp', u, h: 0.2 })
    case 3:
      return holding(walkVia(seat, P.via, P.poke, u), stick)
    case 4:
      return holding(at(P.poke, pokeYaw, 'stand', { k: 'poke', side: P.side > 0 ? 'R' : 'L', amount: Math.pow(Math.sin(u * 3 * Math.PI), 2) }), stick)
    case 5:
      // Sparks! Jumps back and lands on its bottom.
      return { ...say(at(mixSpot(P.poke, P.back, easeInOut(u)), pokeYaw, 'stand', { k: 'jumpBack', u }), '!'), sparks: local }
    case 6:
      return { ...at(P.back, pokeYaw * 0.5, 'sit', { k: 'stunned' }), sparks: local + FIRE[5] }
    case 7:
      return at(P.back, pokeYaw * 0.5, 'stand', { k: 'getUp', u, h: 0.15 })
    default:
      return walkVia(P.back, P.via, seat, u)
  }
}

function watching(L: Marks, n: number, seat: Spot, face: number, index: number, u: number, poker: number, i: number): St {
  switch (index) {
    case 2:
    case 3:
    case 4:
      return at(seat, face, 'sit', { k: 'watchPoke', look: fireSpots(L, seatOf(L, n, poker)).poke, bounce: index === 4 })
    case 5:
      // Whoa!
      return at(seat, face, 'sit', { k: 'whoa', up: 0.85 * Math.sin(Math.min(1, u * 2) * Math.PI * 0.5) })
    case 6:
    case 7:
    case 8:
      // Laughing and clapping at the poker.
      return at(seat, face, 'sit', { k: 'laughClap' })
    case 9:
      return holding(at(seat, face, 'sit', { k: 'sip', i }), 'cup')
    case 10:
      // Cheers: every cup raised towards the fire, one small hop together.
      return holding(at(seat, face, 'sit', { k: 'cheers', lift: Math.sin(Math.PI * clamp(u * 1.6 - 0.2)) * 0.12 }), 'cup')
    default: {
      const st = at(seat, face, 'sit', { k: 'sitRelax' })
      return u < 0.6 ? holding(st, 'cup') : st
    }
  }
}

export function searchAct(L: Marks, n: number, i: number, t: number): St {
  const s = timeline(t, SEARCH)
  const lostI = n - 1
  const F = formation(L, n, i)
  if (i === lostI) return lostFriend(L, n, F, s.index, s.u, t)
  const X = searchSpot(L, i)
  const H = hugSpot(L, n, i)
  const C = L.narrow ? hugSpot(L, n, lostI) : L.hug
  const u = s.u
  switch (s.index) {
    case 0: {
      const partner = i ^ 1
      const other = partner < lostI ? formation(L, n, partner) : { x: F.x, z: F.z + 1 }
      return holding(at(F, yawTo(F, other, 0.4), 'stand', { k: 'chat', i }), 'cup')
    }
    case 1: {
      // Wait... where is our friend? Heads turn, a "?" pops up.
      const st = at(F, 0, 'stand', { k: 'wonder', i })
      return i === 0 ? say(st, '?') : st
    }
    case 2:
      return walking(F, X, u)
    case 3: {
      // Hand over the eyes, scanning.
      const st = at(X, Math.sin(t * 1.6 + i) * 0.9, 'stand', { k: 'scan', i })
      return i === 1 ? say(st, '?') : st
    }
    case 4:
      if (i === FINDER) return say(at(X, yawTo(X, L.lost, 0.35), 'stand', { k: 'point', side: L.lost.x > X.x ? 'L' : 'R', u }), '!')
      return at(X, yawTo(X, L.lost, 0.4), 'stand', { k: 'armsUp', amount: 0.45 })
    case 5:
      return walking(X, H, u, true)
    case 6:
      return at(H, yawTo(H, C, 0.45), 'stand', { k: 'hug', sway: 1 })
    case 7:
      return at(H, yawTo(H, C, 0.45), 'sit', topple(u, i))
    case 8:
      return at(H, yawTo(H, C, 0.6), 'sit', { k: 'laughSit', i })
    case 9:
      return at(H, 0, 'stand', { k: 'getUp', u, h: 0.15 })
    default:
      return walking(H, F, u)
  }
}

const topple = (u: number, i: number): Pose => ({ k: 'topple', u, dir: i % 2 ? 1 : -1 })

/** The last friend: slips away, hides and peeks out, waves back when found, then is hugged in the middle. */
function lostFriend(L: Marks, n: number, F: Spot, index: number, u: number, t: number): St {
  const C = L.narrow ? hugSpot(L, n, n - 1) : L.hug
  // Waving back, it steps out from behind its hiding place.
  const out = { x: L.lost.x + 0.28, z: L.lost.z }
  switch (index) {
    case 0:
      return u < 0.25 ? at(F, 0, 'stand', { k: 'bounce', speed: 1, amount: 0.6 }) : walking(F, L.lost, (u - 0.25) / 0.75)
    case 1:
    case 2:
    case 3: {
      // The peek never leans past the stage edge (the smallest stages squeeze the hiding place to it).
      // It moves the spot, not only the pose: a walk-in that ends mid-peek lands on it, no jump.
      const lean = smoothstep(0.2, 0.6, pingpong(t * 0.6, 1))
      const reach = clamp(L.right - clamp(L.lost.x, L.left, L.right), 0, 0.36)
      return at({ x: L.lost.x + lean * reach, z: L.lost.z }, -0.3, 'stand', { k: 'peekOut', lean })
    }
    case 4:
      return plus(at(out, 0, 'stand'), { k: 'waveBack' })
    case 5:
      return walking(out, C, u)
    case 6:
      return say(at(C, 0, 'stand', { k: 'hugged', up: 0.8, squash: 0.1 }), 'heart', 0.1, 0)
    case 7: {
      const st = at(C, 0, 'sit', topple(u, n - 1))
      return u > 0.5 ? say(st, '!') : st
    }
    case 8:
      return at(C, 0, 'sit', { k: 'laughSit', i: n - 1 })
    case 9:
      return at(C, 0, 'stand', { k: 'getUp', u, h: 0.15 })
    default:
      return walking(C, F, u)
  }
}
