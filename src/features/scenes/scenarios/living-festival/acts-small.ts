// Le festival vivant, the acts of one and two friends (spike scenarios/living-festival.ts). Alone:
// dance by the speakers, juggling on the lawn, a nap by the fire. Two: face to face, club passing
// (the club itself is flown by index.ts between the posed hands), chai and a hug at the stall.
import * as THREE from 'three'
import { arc, easeInOut, lerp, seg, smoothstep, TAU, wrap } from '@/domain/motion'
import { STRIDE } from '@/features/scenes/engine/kit'
import { camSide, type Character, type Side } from '@/features/scenes/engine/scenario'
import { cupReach, handsBusy } from './hands'
import { ell, type Marks } from './layout'
import { bump, HALF, stand, walking, yawAt, type Act, type Fx } from './pose'

/** Seconds per juggling beat (one throw). */
const JUGGLE_BEAT = 0.42
/** Club passing: seconds per pass, and the end of the clean passes. */
export const PASS_S = 0.95
export const PASSES_END = 4.75
export const CLUB_ACT = 'passing de massue'

const hand = new THREE.Vector3()
const top = new THREE.Vector3()

function juggleArms(c: Character, t: number) {
  const beat = t / JUGGLE_BEAT
  const bL = Math.max(0, Math.sin(beat * Math.PI))
  const bR = Math.max(0, -Math.sin(beat * Math.PI))
  c.reach('L', 0.45 + (t < 4.6 ? bL * 0.35 : 0)).reach('R', 0.45 + (t < 4.6 ? bR * 0.35 : 0))
  handsBusy(c, 'juggling')
}

/** The three balls in the cascade; `lost`: ball 1 has gone too high and is flown by the caller. */
function balls(c: Character, fx: Fx, t: number, lost: boolean) {
  const beat = t / JUGGLE_BEAT
  for (let k = 0; k < 3; k++) {
    if (lost && k === 1) continue
    const cap = Math.min(Math.floor(beat), 10)
    const b = cap - wrap(cap - k, 3)
    const from: Side = b % 2 === 0 ? 'R' : 'L'
    const to: Side = from === 'R' ? 'L' : 'R'
    const phi = beat - b
    if (b === 10 || b < 0) {
      if (b < 0) fx.ball(k, c.handWorld(k === 0 ? 'R' : 'L', hand))
      continue
    }
    if (phi < 2) fx.ball(k, arc(fx.v, c.handWorld(from, hand), c.handWorld(to, fx.w), 0.75, phi / 2))
    else fx.ball(k, c.handWorld(to, hand))
  }
}

function danceAlone(L: Marks): Act {
  return {
    name: 'danse seule',
    at(_i, t) {
      const x = L.speakers.x + (L.narrow ? 0.4 : 0.75)
      const z = L.speakers.z + 0.45
      if (t < 3) return stand(x, z, 0, (c) => c.stomp(t, 1))
      if (t < 4.6) return stand(x, z, TAU * easeInOut(seg(3, 4.6, t)), (c) => c.hop(seg(3, 4.6, t), 0.25).armsUp(0.95))
      if (t < 6.2) return stand(x, z, 0.3, (c) => c.hop(wrap((t - 4.6) / 0.8, 1), 0.3).armsUp(1, 'L').reach('R', 0.6))
      if (t < 7.0) return stand(x, z, 0, (c) => c.hop(seg(6.2, 7.0, t), 0.8).armsUp(1))
      // The big finish lands on the bottom; up again with a sheepish wave.
      const seat = t < 7.7 ? seg(7.0, 7.12, t) : 1 - seg(7.7, 8.2, t)
      return {
        ...stand(x, z, 0),
        seat,
        act: (c, fx) => {
          if (t < 7.7) {
            c.armsOut(0.7).tilt(0.35)
            fx.markOver(c, '!')
          } else c.wave(t, 'R').tilt(-0.2)
        },
      }
    },
  }
}

function juggle(L: Marks): Act {
  return {
    name: 'jonglage',
    at(_i, t) {
      const x0 = L.lawn.x
      const z0 = L.lawn.z
      if (t < 4.2)
        return stand(x0, z0, 0, (c, fx) => {
          juggleArms(c, t)
          c.head.rotation.x = -0.25
          balls(c, fx, t, false)
        })
      // One throw goes far too high and lands on the head.
      if (t < 5.6) {
        const u = seg(4.2, 5.6, t)
        return stand(x0, z0, 0, (c, fx) => {
          juggleArms(c, t)
          c.head.rotation.x = -0.6
          c.lean(-0.15 + Math.sin(t * 7) * 0.08)
          balls(c, fx, t, true)
          c.headWorld(top).y += 0.4
          fx.ball(1, arc(fx.v, c.handWorld('R', hand), top, 1.35, u))
        })
      }
      if (t < 6.3) {
        const u = seg(5.6, 6.3, t)
        return stand(x0, z0, 0, (c, fx) => {
          juggleArms(c, t)
          c.squash(0.2 * (1 - u)).tilt(0.3)
          balls(c, fx, t, true)
          fx.markOver(c, '!')
          c.headWorld(top).y += 0.4
          fx.ball(1, arc(fx.v, top, fx.w.set(x0 + 1.0, 0.1, z0 + 0.1), 0.35, u))
        })
      }
      // Rolls away; chases it, bends, picks it up, shows it off.
      const ballX = x0 + 1.0 + 0.25 * seg(6.3, 6.8, t)
      if (t < 7.2) return walking({ x: x0, z: z0 }, { x: x0 + 0.95, z: z0 }, seg(6.3, 7.2, t), false, (_c, fx) => fx.ball(1, fx.v.set(ballX, 0.1, z0 + 0.1)))
      if (t < 7.7)
        return stand(x0 + 0.95, z0, 0.6, (c, fx) => {
          c.lean(0.7).reach('L', 0.9)
          fx.ball(1, fx.v.set(ballX, 0.1, z0 + 0.1))
        })
      return stand(x0 + 0.95, z0, 0, (c, fx) => {
        handsBusy(c.armsUp(1, 'R').bounce(t, 1), 'juggling', 'R')
        fx.ball(1, c.handWorld('R', fx.v))
      })
    },
  }
}

function fireNap(L: Marks): Act {
  return {
    name: 'sieste au feu',
    at(_i, t) {
      // In FRONT of the fire (nothing between the sleeper and the camera), lying along x on its side.
      const x = L.fire.x - 0.7
      const z = L.fire.z + 0.35
      const yaw0 = yawAt(x, z, L.fire.x, L.fire.z, 0.45)
      const lie = smoothstep(3.4, 4.2, t) * (1 - smoothstep(6.6, 6.8, t))
      const seat = (t < 7.0 ? seg(0, 0.8, t) : 1 - seg(7.0, 7.6, t)) * (1 - lie)
      return {
        ...stand(x, z, yaw0 * (1 - lie)),
        seat,
        act: (c, fx) => {
          if (lie > 0) {
            // Head away from the fire (to the left), face to the camera.
            c.root.rotation.z = HALF * lie
            c.root.position.y += 0.22 * lie
            c.legL.rotation.x = -0.5 * lie
            c.armR.rotation.z = 2.4 * lie
          }
          if (t > 0.8 && t < 3.4) c.reach('L', 0.75 + Math.sin(t * 9) * 0.08).reach('R', 0.75 - Math.sin(t * 9) * 0.08)
          if (t > 4.2 && t < 6.6) {
            c.eyesClosed().squash(Math.sin(t * 3) * 0.05)
            // Two z rising in turn above the sleeper.
            for (const off of [0, 0.6]) {
              const u = wrap((t - 4.2) / 1.2 + off, 1)
              fx.mark('z', x - 0.45 + u * 0.35, 0.6 + u * 0.55, z)
            }
          }
          if (t >= 6.6 && t < 7.4) {
            c.hop(seg(6.6, 7.2, t), 0.35).armsOut(1)
            fx.markOver(c, '!')
          }
          if (t >= 7.4) {
            c.head.rotation.y = Math.sin(t * 5) * 0.8
            if (t > 7.8) c.armsUp(1)
          }
        },
      }
    },
  }
}

export function soloActs(L: Marks): Act[] {
  return [danceAlone(L), juggle(L), fireNap(L)]
}

function faceDance(L: Marks): Act {
  return {
    name: 'face à face',
    at(i, t) {
      const cx = L.speakers.x + (L.narrow ? 0.5 : 1.0)
      const cz = L.speakers.z + 0.4
      const sgn = i === 0 ? -1 : 1
      const facing = -sgn * HALF * 0.7
      if (t < 3)
        return stand(cx + sgn * 0.55, cz, facing, (c) => {
          c.stomp(t, 1)
          if (t > 1.5) c.armsUp(0.5 + 0.5 * Math.sin(t * 6 + i * Math.PI), camSide(facing))
        })
      if (t < 6.4) {
        const th = TAU * easeInOut(seg(3, 6.4, t))
        const p = ell(cx, cz, 0.6, 0.35, sgn * HALF + th)
        const q = ell(cx, cz, 0.6, 0.35, -sgn * HALF + th)
        return stand(p.x, p.z, yawAt(p.x, p.z, q.x, q.z, 0.3), (c) => c.walk(th * 0.6 * STRIDE, 0.6).armsOut(0.8).bounce(t, 1, 0.5))
      }
      if (t < 7.4) {
        // High five: one jumps, the other ducks. Miss.
        return stand(cx + sgn * 0.42, cz, facing, (c, fx) => {
          if (i === 0) {
            handsBusy(c.hop(seg(6.4, 7.0, t), 0.45).armsUp(1, camSide(facing)), 'high five', camSide(facing))
            if (t > 7.0) fx.markOver(c, '?')
          } else c.squash(0.25 * bump(6.4, 7.1, t)).lean(0.4 * bump(6.4, 7.1, t))
        })
      }
      if (t < 8.1)
        return stand(cx + sgn * 0.32, cz, facing, (c, fx) => {
          handsBusy(c.hop(seg(7.4, 8.0, t), 0.4).armsUp(1, camSide(facing)), 'high five', camSide(facing))
          if (i === 0 && t > 7.6) fx.mark('heart', cx, 1.95, cz)
        })
      return stand(cx + sgn * 0.32, cz, facing, (c) => c.bounce(t, 1.2).clap(t))
    },
  }
}

function clubs(L: Marks): Act {
  return {
    name: CLUB_ACT,
    at(i, t) {
      const d = L.narrow ? 0.85 : 1.2
      const A = { x: L.lawn.x - d, z: L.lawn.z }
      const B = { x: L.lawn.x + d, z: L.lawn.z }
      const yawA = HALF * 0.65
      const yawB = -HALF * 0.65
      const me = i === 0 ? A : B
      const yaw = i === 0 ? yawA : yawB
      const side = camSide(yaw)
      if (t < PASSES_END) {
        const m = Math.floor(t / PASS_S)
        const ph = t / PASS_S - m
        return stand(me.x, me.z, yaw, (c) => {
          const throwing = m % 2 === i
          c.reach(side, throwing ? 0.6 + 0.6 * bump(0, 0.25, ph) : 0.5 + 0.3 * bump(0.55, 0.85, ph))
          handsBusy(c, 'club passing', side).bounce(t, 1, 0.3)
        })
      }
      // Pass 5 goes too high: on A's head. A sits down hard, B covers its mouth and runs to help.
      if (i === 0) {
        const seat = t < 7.1 ? smoothstep(5.85, 6.0, t) : 1 - seg(7.2, 7.7, t)
        return {
          ...stand(A.x, A.z, yawA),
          seat,
          act: (c, fx) => {
            if (t < 5.9) {
              c.head.rotation.x = -0.5
              c.reach(side, 0.9)
            } else if (t < 7.6) {
              c.tilt(0.4 * Math.sin(t * 6))
              fx.markOver(c, t < 6.6 ? '!' : '?')
            } else handsBusy(c.armsUp(1, side), 'club passing', side).bounce(t, 1, 0.5)
          },
        }
      }
      if (t < 6.4)
        return stand(B.x, B.z, yawB, (c) => {
          if (t < 5.9) c.reach(side, 0.9).lean(0.2)
          else c.armsUp(0.55).reach('L', 0.9).reach('R', 0.9).lean(-0.2)
        })
      const helper = { x: A.x + 0.55, z: A.z }
      if (t < 7.1) return walking(B, helper, seg(6.4, 7.1, t), true)
      return stand(helper.x, helper.z, yawB, (c) => {
        if (t < 7.7) c.reach('R', 0.6).lean(0.4)
        else c.clap(t).bounce(t, 1, 0.5)
      })
    },
  }
}

function tea(L: Marks): Act {
  return {
    name: 'chai et câlin',
    at(i, t) {
      const sgn = i === 0 ? -1 : 1
      const cz = L.chai.z
      const d = t < 5.2 ? 0.42 : t < 7.6 ? lerp(0.42, 0.2, seg(5.2, 5.8, t)) : lerp(0.2, 0.42, seg(7.6, 8.1, t))
      const x = L.chai.x + sgn * d
      const toStall = -sgn * Math.PI * 0.8
      const toOther = -sgn * HALF * 0.6
      const yaw = t < 1.4 ? toStall : t < 1.9 ? lerp(toStall, toOther, seg(1.4, 1.9, t)) : t < 4.6 ? toOther : t < 5.2 ? toStall * 0.9 : toOther
      return stand(x, cz, yaw, (c, fx) => {
        if (t > 1.1 && t < 5.0) fx.cup(c)
        if (t < 1.4) cupReach(c, 0.8).reach('R', 0.8)
        else if (t < 2.8) cupReach(c, 0.4 + 0.5 * bump(1.9, 2.8, t))
        else if (t < 4.6) {
          // Sip; the first burns its tongue and fans its mouth.
          if (i === 0 && t > 3.4) {
            c.hop(seg(3.4, 3.9, t), 0.3).wave(t, 'R')
            fx.markOver(c, '!')
          } else {
            // The stall cup, or a chai wearer's own (it has no stall cup): at the lips.
            c.armL.rotation.x = -2.3
            c.head.rotation.x = -0.25
          }
          if (i === 1 && t > 3.5) c.bounce(t, 1.5).tilt(0.25)
        } else if (t < 5.2) cupReach(c, 0.7).lean(0.3)
        else if (t < 7.6) {
          handsBusy(c.armsOut(0.55).reach('L', 0.65).reach('R', 0.65), 'hug')
          c.root.rotation.z = Math.sin(t * 3) * 0.1
          if (i === 0 && t > 5.6) fx.mark('heart', L.chai.x, 1.85, cz)
        } else c.wave(t, camSide(yaw))
      })
    },
  }
}

export function duoActs(L: Marks): Act[] {
  return [faceDance(L), clubs(L), tea(L)]
}
