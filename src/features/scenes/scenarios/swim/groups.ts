// La baignade, the acts of three and more as pure base poses (spike scenarios/swim/acts.ts).
//   3..5 : queue on the jetty, one silly jump each in turn; those in the water hold cards up and clap.
//   6+   : synchronised swimming: ring, legs up one after the other, a fan with a lift in the
//          middle, then a dolphin wave (they dive one after the other, left to right).
import { clamp, easeInOut, lerp, lerpAngle, smoothstep, TAU, timeline, wrap, yawTo, type Spot } from '@/domain/motion'
import { CHEST, DECK, deckAt, DIVE_Y, FLOAT_Y, type Layout } from './layout'
import { add, bob, climb, flight, fountain, fwd, move, P, splashed, type Act, type Pose } from './pose'

/** Height of a jump off the jetty's tip over the chord. */
export const JUMP_H = 0.75
/** Root height of a friend riding on another's shoulders. */
export const RIDE_Y = 0.42

// ---------------------------------------------------------------- 3 to 5: the queue and the judges
const RUN = 0.6
const JUMP = 0.9
const LAND = 0.4
const TO_JUDGE = 1.0
const SWIM_BACK = 1.4
const CLIMB = 0.7
const TO_QUEUE = 0.5
const STYLES: readonly Act[] = ['tuck', 'spin', 'starjump', 'superman', 'pencil']
const STYLE_SPLASH = [1.7, 1.1, 1.2, 1.5, 0.9]

const queueSlot = (n: number) => (n === 3 ? 3.0 : 2.8)

function queueTimes(n: number) {
  const slot = queueSlot(n)
  const m = n >= 5 ? 2 : 1
  const judge = m * slot - 0.6
  const total = n * slot
  const wait = total - (RUN + JUMP + LAND + TO_JUDGE + judge + SWIM_BACK + CLIMB + TO_QUEUE)
  return { slot, m, total, durations: [RUN, JUMP, LAND, TO_JUDGE, judge, SWIM_BACK, CLIMB, TO_QUEUE, wait] }
}

/** Point `d` units back along the queue line (deck 0.55 -> bank end -> along the bank). */
function queueSpot(L: Layout, d: number): Spot {
  const pts: Spot[] = [deckAt(L, 0.55), deckAt(L, 0.08), add(L.root, 0.5 * L.squeeze, -0.3), add(L.root, 3.0 * L.squeeze, -0.38)]
  let rest = d
  for (let j = 0; j < pts.length - 1; j++) {
    const a = pts[j]
    const b = pts[j + 1]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    if (rest <= len || j === pts.length - 2) {
      const k = clamp(rest / len)
      return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k) }
    }
    rest -= len
  }
  return pts[0]
}

/** On the deck while in front of the bank end, else on the bank; continuous: stepping up is a small rise. */
function queueY(L: Layout, s: Spot): number {
  const along = (s.x - L.root.x) * L.dir.x + (s.z - L.root.z) * L.dir.z
  const across = Math.abs((s.x - L.root.x) * L.normal.x + (s.z - L.root.z) * L.normal.z)
  return DECK * smoothstep(-0.05, 0.2, along) * (1 - smoothstep(0.25, 0.4, across))
}

function judgeSpot(L: Layout, slot: number): Spot {
  const q = L.squeeze
  if (L.one) return [{ x: L.land.x + 0.85 * q, z: 0.95 }, { x: L.land.x - 0.75 * q, z: 1.05 }, { x: L.land.x + 0.1 * q, z: 1.3 }][slot]
  return { x: L.land.x + 1.0 + slot * 0.8, z: 0.95 + (slot % 2) * 0.3 }
}

export function queue(L: Layout, n: number, i: number, t: number): Pose {
  const Q = queueTimes(n)
  const local = t - i * Q.slot
  const tau = wrap(local, Q.total)
  const g = Math.floor(local / Q.total) * n + i
  const style = ((g % 5) + 5) % 5
  const judgeSlot = ((g % (Q.m + 1)) + Q.m + 1) % (Q.m + 1)
  const { index, u } = timeline(tau, Q.durations)
  const t0 = t - u * Q.durations[index]
  const landK = add(L.land, 0, (g % 2) * 0.2)
  const J = judgeSpot(L, judgeSlot)
  const speed = (L.one ? 0.45 : 0.3) * L.squeeze
  // Landings of anybody happen every slot at the same phase: judges and the queue react to them.
  const sinceLanding = wrap(t - (RUN + JUMP), Q.slot)
  switch (index) {
    case 0:
      return move(deckAt(L, 0.55), L.tip, u, DECK, DECK, 'run')
    case 1: {
      const yaw = style === 1 ? fwd(L) + TAU * easeInOut(u) : fwd(L)
      return flight(L.tip, landK, u, DECK, CHEST, JUMP_H, STYLES[style], yaw)
    }
    case 2: {
      const p = P(landK.x, landK.z, CHEST - 0.18 * Math.sin(Math.PI * u), lerpAngle(fwd(L), 0, u), 'spit', u)
      return fountain(splashed(p, t0, landK, STYLE_SPLASH[style]), 1)
    }
    case 3: {
      const p = move(landK, J, u, CHEST, CHEST, 'swim')
      splashed(p, t0 - LAND, landK, STYLE_SPLASH[style])
      p.yaw = lerpAngle(p.yaw, yawTo(J, L.land, 0.35), smoothstep(0.6, 1, u))
      p.wet = true
      return p
    }
    case 4: {
      // Marks: bobs up out of the water facing the camera, card held high, then claps.
      const judging = sinceLanding < 1.5
      const show = judging ? Math.sin(Math.PI * clamp(sinceLanding / 1.5 / 0.62)) : 0
      const p = P(J.x, J.z, bob(t, i) + 0.22 * show, lerpAngle(yawTo(J, L.land, 0.35), 0, show), judging ? 'judge' : 'tread', judging ? sinceLanding / 1.5 : 0)
      p.wet = true
      return p
    }
    case 5:
      return move(J, L.ladderWater, u, CHEST, CHEST, 'swim')
    case 6:
      return climb(L, u, yawTo(J, L.ladderWater))
    case 7: {
      const to = queueSpot(L, Q.durations[8] * speed)
      return move(L.ladderDeck, to, u, DECK, queueY(L, to), 'walk')
    }
    default: {
      const q = Q.total - tau
      const s = queueSpot(L, q * speed)
      const ahead = queueSpot(L, Math.max(0, q * speed - 0.2))
      const cheer = sinceLanding < 1.0 && sinceLanding > 0.05
      return P(s.x, s.z, queueY(L, s), q < 0.15 ? fwd(L) : yawTo(s, ahead, 0.35), cheer ? 'cheer' : 'walk', q * speed * 4)
    }
  }
}

// ---------------------------------------------------------------- 6 and more: synchronised swimming
const RING = 3.0
const STAR = 3.6
const DIVE = 2.8
const END = 1.0
const legPhase = (n: number) => 0.22 * n + 1.6
/** Facing of the dolphin wave: screen right, a little towards the camera. */
const DIVE_YAW = (Math.PI / 2) * 0.85
const synchroDurations = (n: number) => [RING, legPhase(n), STAR, DIVE, END]

function ringSpot(L: Layout, n: number, i: number, t: number): Spot {
  const a = (TAU * i) / n + 0.15 * t
  return { x: L.ring.x + Math.sin(a) * L.ring.rx, z: L.ring.z + Math.cos(a) * L.ring.rz }
}

/** Order of person i along x at time t (for the left-to-right wave of legs). */
function rankX(L: Layout, n: number, i: number, t: number): number {
  const xi = ringSpot(L, n, i, t).x
  let r = 0
  for (let j = 0; j < n; j++) if (j !== i && ringSpot(L, n, j, t).x < xi) r++
  return r
}

/** x of slot `s` of the fan's `slots` places, `span` either side of the ring's middle. */
function fanX(L: Layout, span: number, slots: number, s: number): number {
  return L.ring.x + lerp(-span, span, s / (slots - 1))
}

/**
 * Fan with a lift: a row along x facing the camera, the middle one lifted on a friend's shoulders,
 * the others leaning outwards arms up (a top-view star would flatten to a line with this camera).
 */
function fanSpot(L: Layout, n: number, i: number, t0: number): { spot: Spot; y: number; act: Act; lean: number } {
  const r = rankX(L, n, i, t0)
  const lifted = Math.floor(n / 2)
  const slots = n - 1
  const carrier = Math.floor((slots - 1) / 2)
  const span = Math.min(L.ring.rx, (slots - 1) * 0.55)
  if (r === lifted) return { spot: { x: fanX(L, span, slots, carrier), z: L.ring.z - 0.05 }, y: RIDE_Y, act: 'ride', lean: 0 }
  const s = r < lifted ? r : r - 1
  if (s === carrier) return { spot: { x: fanX(L, span, slots, s), z: L.ring.z }, y: CHEST, act: 'carry', lean: 0 }
  return { spot: { x: fanX(L, span, slots, s), z: L.ring.z }, y: CHEST, act: 'fan', lean: s < carrier ? 1 : -1 }
}

/** Dolphin wave: they dive one after the other left to right, tipping sideways; never all under at once. */
function dolphin(L: Layout, n: number, i: number, t: number, t0: number, spot: Spot, ringYaw: number): Pose {
  const tp = t - t0
  const y = bob(t, i)
  // Wide enough a stagger that the wave travels and at most about half are under at once (0.12 hid 4
  // of 6); the last one is up again (start + 1.1) by the 2.3 s blend back to the ring.
  const start = t0 + rankX(L, n, i, t0) * Math.min(0.24, 1.2 / (n - 1))
  const tl = t - start
  const back = 1 - smoothstep(2.3, 2.8, tp)
  // Tips towards screen right (a dive towards the camera pokes out under the stage edge), comes up facing the camera.
  const side = lerpAngle(lerpAngle(ringYaw, DIVE_YAW, smoothstep(0, 0.3, tp) * back), 0, smoothstep(0.8, 1.1, tl) * back)
  if (tl < 0) return P(spot.x, spot.z, y, side, 'tread', 0, { wet: true })
  if (tl < 0.35) return splashed(P(spot.x, spot.z, lerp(y, DIVE_Y, tl / 0.35), side, 'dive', tl / 0.35), start, spot, 0.9)
  if (tl < 0.8) {
    const p = P(spot.x, spot.z, DIVE_Y, side, 'hidden', 0)
    p.ring = { x: spot.x, z: spot.z, r: 0.22 + 0.05 * Math.sin(t * 8) }
    return splashed(p, start, spot, 0.9)
  }
  if (tl < 1.1) return splashed(P(spot.x, spot.z, lerp(DIVE_Y, CHEST + 0.08, (tl - 0.8) / 0.3), side, 'cheer', 0), start + 0.8, spot, 0.8)
  return splashed(P(spot.x, spot.z, lerp(CHEST + 0.08, y, smoothstep(2.3, 2.8, tp)), side, tp < 2.4 ? 'cheer' : 'tread', 0), start + 0.8, spot, 0.8)
}

export function synchro(L: Layout, n: number, i: number, t: number): Pose {
  const D = synchroDurations(n)
  const { index, u } = timeline(t, D)
  const tp = u * D[index]
  const t0 = t - tp
  const spot = ringSpot(L, n, i, t)
  const ringYaw = -Math.sin((TAU * i) / n + 0.15 * t) * 0.55
  const y = bob(t, i)
  switch (index) {
    case 1: {
      const left = ringSpot(L, n, i, t0).x < L.ring.x
      const lieYaw = left ? Math.PI / 2 : -Math.PI / 2
      const ul = clamp((tp - 0.22 * rankX(L, n, i, t0)) / 1.6)
      const lie = smoothstep(0, 0.2, ul) * (1 - smoothstep(0.8, 1, ul))
      const leg = smoothstep(0.15, 0.32, ul) * (1 - smoothstep(0.72, 0.86, ul))
      const p = P(spot.x, spot.z, lerp(y, FLOAT_Y, lie), lerpAngle(ringYaw, lieYaw, lie), lie > 0.01 ? 'legup' : 'tread', leg, { lie })
      p.wet = true
      return p
    }
    case 2: {
      const f = fanSpot(L, n, i, t0)
      const w = smoothstep(0, 0.22, u) * (1 - smoothstep(0.82, 1, u))
      const ride = f.act === 'ride'
      // The lifted one climbs up in the middle of the move in, and slides down on the way out.
      const lift = ride ? smoothstep(0.12, 0.26, u) * (1 - smoothstep(0.8, 0.9, u)) : 0
      const p = P(lerp(spot.x, f.spot.x, w), lerp(spot.z, f.spot.z, w), lerp(y, f.y, ride ? lift : w), lerpAngle(ringYaw, 0, w), w > 0.95 ? f.act : ride && lift > 0.05 ? 'climb' : 'wade', w > 0.95 ? f.lean : tp * 6)
      p.wet = p.y < -0.25
      return p
    }
    case 3:
      return dolphin(L, n, i, t, t0, spot, ringYaw)
    default:
      return P(spot.x, spot.z, y, ringYaw, 'tread', 0, { wet: true })
  }
}
