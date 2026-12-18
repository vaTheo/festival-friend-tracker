// Le festival vivant, the acts of groups (spike scenarios/living-festival.ts). Three to five: a ronde
// on the lawn, an acro lift with a spotter and an audience, a drum circle at the fire. Six and more:
// a conga on a wide flat oval, an ola round a big ring (two rows on a narrow stage), a group photo
// with a late friend diving in front. Beyond 12 the line packs closer and the rows shrink their gaps.
import { clamp, easeInOut, lerp, seg, smoothstep, TAU, wrap, type Spot } from '@/domain/motion'
import { STRIDE } from '@/features/scenes/engine/kit'
import { camSide } from '@/features/scenes/engine/scenario'
import { handsBusy, sip } from './hands'
import { clampX, ell, type Marks } from './layout'
import { bump, HALF, stand, walking, yawAt, type Act, type Pose } from './pose'

/** Height of the base's shoulders, where the flyer stands. */
const SHOULDERS = 1.08
/** Largest share of the oval a conga line may cover (beyond it the line would lap itself). */
const LINE_SHARE = 0.85
/** The conga runs this long, then bumps like an accordion. */
const CONGA_RUN = 7.3
/** Past the side margin, a friend lying head first reaches this far from its spot (head and a tall hat, 007). */
const LIE_REACH = 1.0

function ronde(L: Marks, n: number): Act {
  return {
    name: 'ronde',
    at(i, t) {
      const cx = L.lawn.x + 0.3
      const cz = L.lawn.z - 0.15
      const rx0 = Math.max(0.85, 0.3 * n + 0.15)
      const inward = bump(3.0, 5.0, t) * 0.55
      const rx = rx0 * (1 - inward)
      const rz = 0.45 * (1 - inward)
      const spin = t < 3 ? 0.9 * t : t < 5 ? 2.7 : 2.7 - 0.9 * (t - 5)
      // The last one goes the wrong way for a moment and bumps into its neighbour.
      const wrong = i === n - 1 ? 0.45 * bump(5.0, 6.4, t) : 0
      const p = ell(cx, cz, rx, rz, (TAU * i) / n + spin + wrong)
      return stand(p.x, p.z, yawAt(p.x, p.z, cx, cz, 0.45), (c, fx) => {
        if (t < 3 || t > 5) c.walk(spin * rx * STRIDE, 0.7)
        if (t >= 3 && t <= 5) c.armsUp(0.4 + 0.6 * bump(3, 5, t)).hop(seg(3.6, 4.4, t), 0.3)
        else c.armsOut(0.75)
        if (i === n - 1 && t > 5.6 && t < 6.6) {
          c.squash(0.2)
          fx.markOver(c, '!')
        }
      })
    },
  }
}

/** Lift base: squats, stands with the flyer, staggers, then bows. */
function liftBase(bx: number, bz: number, t: number): Pose {
  const crouch = t < 1.2 ? seg(0, 0.6, t) : t < 2.8 ? 1 - seg(2.0, 2.8, t) : 0
  const sway = t > 4.6 && t < 5.7 ? Math.sin(t * 9) * 0.1 * seg(4.6, 5.6, t) : 0
  return stand(bx + sway, bz, 0, (c) => {
    if (t < 7.8) handsBusy(c, 'acro lift')
    c.squash(0.18 * crouch).lean(0.25 * crouch)
    c.root.position.y -= 0.1 * crouch
    if (t > 2.0 && t < 5.7) c.armsUp(0.75)
    if (t > 7.8) c.lean(0.5)
    if (t > 5.7 && t < 7.8) c.armsOut(0.5).tilt(0.3)
  })
}

/** Lift flyer: climbs, ta-da, wobbles, falls into the spotter's arms, is put down. */
function liftFlyer(bx: number, bz: number, spot: Spot, t: number): Pose {
  const behind = { x: bx, z: bz - 0.14 }
  if (t < 1.2) return walking({ x: bx - 0.65, z: bz - 0.05 }, behind, seg(0, 1.2, t))
  if (t < 2.0) {
    const u = seg(1.2, 2.0, t)
    return { ...stand(behind.x, behind.z, 0, (c) => handsBusy(c.armsUp(0.6), 'acro lift')), y: (SHOULDERS - 0.15) * u + 0.5 * Math.sin(Math.PI * u) }
  }
  if (t < 5.6) {
    const wob = t > 4.4 ? Math.sin(t * 9) * 0.25 * seg(4.4, 5.6, t) : 0
    const flyer = stand(behind.x + wob * 0.2, behind.z, 0, (c, fx) => {
      handsBusy(c, 'acro lift')
      if (t > 2.8) c.armsUp(1)
      c.root.rotation.z = wob
      if (t > 4.6) fx.markOver(c, '!')
    })
    return { ...flyer, y: SHOULDERS - 0.15 * (1 - seg(2.0, 2.8, t)) }
  }
  if (t < 6.3) {
    const u = seg(5.6, 6.3, t)
    const fall = stand(lerp(behind.x, spot.x - 0.05, u), lerp(behind.z, spot.z + 0.15, u), 0, (c) => {
      handsBusy(c, 'acro lift')
      c.root.rotation.z = -HALF * easeInOut(u)
      c.armsOut(1)
    })
    return { ...fall, y: lerp(SHOULDERS, 0.42, u) + 0.35 * Math.sin(Math.PI * u) }
  }
  const down = seg(7.0, 7.6, t)
  const caught = stand(spot.x - 0.05 + 0.3 * down, spot.z + 0.15, 0, (c, fx) => {
    if (t < 7.8) handsBusy(c, 'acro lift')
    c.root.rotation.z = -HALF * (1 - down)
    if (t < 7.0) {
      c.armsUp(1, 'L')
      fx.markOver(c, 'heart', 0.2)
    }
    if (t > 7.8) c.lean(0.5)
  })
  return { ...caught, y: 0.42 * (1 - down) }
}

function lift(L: Marks): Act {
  return {
    name: 'portée acro',
    at(i, t) {
      const bx = L.narrow ? 0 : L.lawn.x
      const bz = L.lawn.z + 0.3
      const spot = { x: bx + 0.8, z: bz + 0.1 }
      if (i === 0) return liftBase(bx, bz, t)
      if (i === 1) return liftFlyer(bx, bz, spot, t)
      if (i === 2) {
        // Spotter: hands up ready, steps under, catches, sets the flyer down.
        return stand(spot.x, spot.z, t < 5.6 ? yawAt(spot.x, spot.z, bx, bz, 0.4) : 0, (c) => {
          if (t > 2 && t < 5.6) handsBusy(c.armsUp(0.6 + 0.2 * Math.sin(t * 5)).lean(0.1 * Math.sin(t * 9)), 'acro lift')
          else if (t >= 5.6 && t < 7.6) handsBusy(c.reach('L', 0.9).reach('R', 0.9).squash(t < 6.5 ? 0.2 * bump(6.1, 6.5, t) : 0), 'acro lift')
          else if (t > 7.8) c.lean(0.5)
        })
      }
      // Audience at the sides: clap, gasp at the wobble, cheer at the catch.
      const k = i - 3
      const x = clampX(L, k % 2 === 0 ? bx - 1.45 - 0.55 * Math.floor(k / 2) : bx + 1.6 + 0.55 * Math.floor(k / 2))
      const z = bz - 0.25
      return stand(x, z, yawAt(x, z, bx, bz, 0.5), (c) => {
        if (t < 4.6) c.clap(t)
        else if (t < 6.3) c.armsUp(0.3).reach('L', 0.9).reach('R', 0.9).lean(-0.25)
        else c.armsUp(1).hop(wrap((t - 6.3) / 0.6, 1), 0.25)
      })
    },
  }
}

/** Drum seats in a row on each side of the fire (never behind it: the fire stays visible), staggered in depth. */
function drumSeat(L: Marks, n: number, i: number): Spot {
  const left = Math.ceil(n / 2)
  const side = i < left ? -1 : 1
  const k = i < left ? left - 1 - i : i - left
  return { x: clampX(L, L.fire.x + side * (0.75 + k * 0.62)), z: L.fire.z + (k % 2 ? -0.25 : 0.1) }
}

function drums(L: Marks, n: number, solo: number): Act {
  return {
    name: 'cercle de djembés',
    at(i, t) {
      const p = drumSeat(L, n, i)
      const yaw = yawAt(p.x, p.z, L.fire.x, L.fire.z, 0.55)
      const seat = t < 7.8 ? seg(0, 0.8, t) : 1 - seg(7.8, 8.4, t)
      const speed = t < 4 ? 2 : 3.2
      const playing = t < 5.5 || (i === solo && t < 6.4)
      const soloSeat = drumSeat(L, n, solo)
      return {
        ...stand(p.x, p.z, yaw),
        seat,
        act: (c, fx) => {
          // A didgeridoo wearer plays it instead of a drum (it has none; the engine poses its arms).
          const music = playing && t > 0.8 && c.itemMoment('music', t)
          if (seat > 0.5 && !music) {
            fx.drum(c)
            handsBusy(c, 'drum circle', 'both', true)
          }
          if (playing && t > 0.8) {
            if (music) return
            const s = Math.sin(t * TAU * (i === solo && t > 5.5 ? 4.5 : speed))
            c.armL.rotation.x = -0.9 - 0.45 * Math.max(0, s)
            c.armR.rotation.x = -0.9 - 0.45 * Math.max(0, -s)
            c.body.rotation.x = 0.15 + 0.05 * Math.abs(s)
          } else if (t >= 5.5 && t < 7.0) {
            c.armsUp(0.4)
            if (i !== solo) c.lookAt(soloSeat.x, soloSeat.z)
          } else if (t >= 7.0) c.bounce(t, 1.4).tilt(0.25)
          if (i === solo && t > 6.4 && t < 7.2) {
            fx.markOver(c, '!')
            c.tilt(0.4)
          }
          if (i !== solo && t > 5.6 && t < 6.4 && i === 0) fx.markOver(c, '?')
        },
      }
    },
  }
}

export function groupActs(L: Marks, n: number, solo: number): Act[] {
  return [ronde(L, n), lift(L), drums(L, n, solo)]
}

// ---------------------------------------------------------------- six and more

/** Rows for a crowd (photo, narrow ola): back row first, staggered. */
function rowSpot(k: number, m: number, cx: number, back: number, front: number, gap: number): { spot: Spot; row: number } {
  const nb = Math.ceil(m / 2)
  const row = k < nb ? 0 : 1
  const j = row === 0 ? k : k - nb
  const count = row === 0 ? nb : m - nb
  return { spot: { x: cx + (j - (count - 1) / 2) * gap, z: row === 0 ? back : front }, row }
}

/** The crowd's shared numbers: centre, usable width, conga oval and where the conga ends. */
interface Crowd {
  L: Marks
  n: number
  late: number
  cx: number
  usable: number
  /** Narrow stage, many people: the ola stands in two rows. */
  rows: boolean
  congaEnd: number
}

function crowdOf(L: Marks, n: number, late: number): Crowd {
  const cx = (L.lawn.x + L.fire.x) / 2
  const usable = L.right - L.left - 0.8
  const { r } = congaOval(usable, n)
  return { L, n, late, cx, usable, rows: L.narrow && n > 6, congaEnd: -HALF + (0.85 / r) * CONGA_RUN }
}

/** Conga on a WIDE flat ellipse (a small one reads as a blob at 150 px); `step`: angle between two dancers. */
function congaOval(usable: number, n: number) {
  const rx = clamp(n * 0.32, 2.4, usable / 2 - 0.1)
  const rz = 0.7
  const r = Math.sqrt((rx * rx + rz * rz) / 2)
  // Beyond about 12 on a small stage the 0.6 spacing would close the loop: pack closer.
  const step = Math.min(0.6 / r, (LINE_SHARE * TAU) / Math.max(1, n))
  return { rx, rz, r, step }
}

function conga(C: Crowd): Act {
  const { n, cx } = C
  const { rx, rz, r, step } = congaOval(C.usable, n)
  const w = 0.85 / r
  return {
    name: 'chenille',
    at(i, t) {
      const gap = step * (1 - 0.28 * bump(CONGA_RUN, 8.3, t))
      const lag = i === n - 1 ? w * clamp(t - 3.4, 0, 1.4) * (1 - smoothstep(4.8, 6.0, t)) : 0
      const a = -HALF + w * Math.min(t, CONGA_RUN) - i * gap - lag
      const p = ell(cx, -0.15, rx, rz, a)
      const q = ell(cx, -0.15, rx, rz, a + 0.05)
      const moving = t < CONGA_RUN && !(i === n - 1 && t > 3.4 && t < 4.8)
      return stand(p.x, p.z, yawAt(p.x, p.z, q.x, q.z, 0.25), (c, fx) => {
        if (moving) c.walk(a * r * STRIDE * 1.2, 1)
        const beat = t * 2.2
        const kick = bump(3, 4, wrap(beat, 4)) * (moving ? 1 : 0)
        if (kick > 0) {
          if (Math.floor(beat / 4) % 2) c.legL.rotation.z = -0.9 * kick
          else c.legR.rotation.z = 0.9 * kick
        }
        if (i === 0) c.wave(t, camSide(c.root.rotation.y))
        else c.reach('L', 0.75).reach('R', 0.75)
        if (i === n - 1 && t > 3.4 && t < 4.8) c.lean(0.75).reach('L', 1).reach('R', 1)
        if (i === n - 1 && t > 4.8 && t < 5.6) fx.markOver(c, '!')
        if (i === n - 1 && t > 4.8 && t < 6.0) c.lean(0.3)
        if (t > CONGA_RUN && t < 8.3) c.squash(0.18 * bump(CONGA_RUN + i * 0.06, 7.9 + i * 0.06, t))
      })
    },
  }
}

/** Big circle (rows on a narrow stage); same way round as the conga, from where its leader stopped. */
function waveSpot(C: Crowd, i: number): Spot {
  const { n } = C
  if (C.rows) return rowSpot(i, n, 0, -0.45, 0.35, Math.min(0.62, (C.usable - 0.2) / Math.ceil(n / 2))).spot
  const rw = clamp(n * 0.3, 2.2, C.usable / 2 - 0.1)
  return ell(C.cx, -0.15, rw, 0.6, C.congaEnd - (TAU * i) / n)
}

/** Where person `i` sits in the wave's run, 0..1 (left to right in rows). */
function waveKey(C: Crowd, i: number): number {
  if (!C.rows) return i / C.n
  const s = waveSpot(C, i)
  return clamp((s.x - C.L.left) / (C.L.right - C.L.left), 0, 0.98)
}

function ola(C: Crowd): Act {
  const { late, cx } = C
  const missKey = waveKey(C, late)
  const latePlace = waveSpot(C, late)
  return {
    name: 'ola',
    at(i, t) {
      const p = waveSpot(C, i)
      const yaw = C.rows ? 0 : yawAt(p.x, p.z, cx, -0.15, 0.6)
      const me = waveKey(C, i)
      const tHit = 4.0 + 2.0 * missKey
      return stand(p.x, p.z, yaw, (c, fx) => {
        let up = 0
        if (t < 4.0 || (t < tHit + 0.3 && me < missKey)) up = bump(0, 0.22, wrap(t / 2.0 - me, 1))
        if (i === late) {
          if (t > tHit - 0.3 && t < tHit + 1.0) {
            fx.cup(c)
            c.armL.rotation.x = -2.3
            c.head.rotation.y = 0.9
            if (t > tHit + 0.1) fx.markOver(c, '!')
          }
          if (t > tHit + 1.0 && t < tHit + 1.8) {
            c.hop(seg(tHit + 1.0, tHit + 1.8, t), 0.55).armsUp(1)
            return
          }
        } else if (t > tHit && t < tHit + 1.9) {
          c.lookAt(latePlace.x, latePlace.z)
          if (i === 0) fx.markOver(c, '?')
        } else if (t > tHit + 1.9) c.clap(t)
        if (up > 0) c.armsUp(up).hop(up > 0.05 ? wrap(t / 2.0 - me, 1) / 0.22 : 0, 0.25 * up)
        else if (t < 4.0) c.bounce(t, 1, 0.4)
      })
    },
  }
}

/** The late one: sipping at the chai stall, runs, dives head first in front of the group, lies there, waves. */
function latePhoto(L: Marks, landing: Spot, t: number): Pose {
  const from = { x: L.chai.x, z: L.chai.z }
  if (t < 2.6)
    return stand(from.x, from.z, t < 2.4 ? -Math.PI * 0.85 : -HALF, (c, fx) => {
      sip(c, fx, t)
      if (t > 2.4) fx.markOver(c, '!')
    })
  const start = { x: landing.x + (from.x > landing.x ? 1.1 : -1.1), z: landing.z }
  // Head-first dive (roll towards the way it runs), then it lies there on its side, same roll: no jump.
  const dir = start.x > landing.x ? -1 : 1
  if (t < 3.9) return walking(from, start, seg(2.6, 3.9, t), true)
  if (t < 4.5) {
    const u = seg(3.9, 4.5, t)
    const dive = stand(lerp(start.x, landing.x, u), landing.z, 0, (c) => {
      c.root.rotation.z = -dir * HALF * easeInOut(u)
      c.armsUp(1)
    })
    return { ...dive, y: 0.6 * Math.sin(Math.PI * u) + 0.25 * u }
  }
  const lie = 1 - seg(6.6, 7.3, t)
  const lying = stand(landing.x, landing.z, 0, (c) => {
    c.root.rotation.z = -dir * HALF * lie
    if (t < 6.6) c.armsUp(1 - 0.5 * seg(4.5, 5.0, t)).reach(dir > 0 ? 'L' : 'R', bump(5.0, 6.4, t))
    else if (t > 7.4) c.wave(t, 'R')
  })
  return { ...lying, y: 0.25 * lie }
}

function photo(C: Crowd): Act {
  const { L, n, late } = C
  const m = n - 1
  const gap = Math.min(0.64, (C.usable - 0.2) / Math.ceil(m / 2))
  const pcx = L.narrow ? 0 : L.lawn.x + 0.4
  const chai = { x: L.chai.x, z: L.chai.z }
  // The late one dives away from the stall: on a 90 px phone day its head and hat stay on the stage.
  const landing = { x: chai.x > pcx ? Math.max(pcx, L.left + LIE_REACH) : Math.min(pcx, L.right - LIE_REACH), z: 0.65 }
  return {
    name: 'photo de groupe',
    at(i, t) {
      if (i === late) return latePhoto(L, landing, t)
      const k = i < late ? i : i - 1
      const { spot, row } = rowSpot(k, m, pcx, -0.35, 0.3, gap)
      const seat = row === 1 ? (t < 7.5 ? seg(0, 0.6, t) : 1 - seg(7.5, 8.0, t)) : 0
      return {
        ...stand(spot.x, spot.z, 0),
        seat,
        act: (c, fx) => {
          if (t < 2.4) {
            if (row === 0) c.armsUp(1, k % 2 ? 'L' : 'R')
            else c.armsOut(0.5)
          } else if (t < 4.5) {
            const lp = t < 3.9 ? chai : landing
            if (i === 0 && t < 3.0) {
              c.reach(lp.x > spot.x ? 'L' : 'R', 1)
              fx.markOver(c, '!')
            }
            c.lookAt(lp.x, lp.z)
            if (t > 4.1) c.armsUp(1, k % 2 ? 'L' : 'R')
          } else if (t < 7.5) c.bounce(t, 1.5).tilt(0.25 * Math.sin(t * 4 + k))
          else c.wave(t, 'R')
          if (t >= 4.25 && t < 4.4) fx.flash()
        },
      }
    },
  }
}

export function crowdActs(L: Marks, n: number, late: number): Act[] {
  const C = crowdOf(L, n, late)
  return [conga(C), ola(C), photo(C)]
}
