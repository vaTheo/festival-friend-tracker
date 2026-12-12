// La parade, posing the one-person band and the baton duo (spike scenarios/parade.ts updateSolo and
// updateDuo): the states of band.ts on the characters, the drum, cymbals and baton, and the marks.
import * as THREE from 'three'
import { bump, easeInOut, TAU, timeline, type TimedClick } from '@/domain/motion'
import type { Character } from '@/features/scenes/engine/scenario'
import { duoState, MARCH_CADENCE, SOLO_CRASH, soloBase, soloState } from './band'
import { showMark, type IndexedClick } from './common'
import { grow, settle, WALK_S } from './group'
import type { BandProps, ParadeState } from './state'

const v = new THREE.Vector3()

/** Drumming arms (cymbals beating the belly drum), the solo and the duo drummer. */
function drumArms(c: Character, t: number) {
  const beat = Math.sin(t * TAU * 3.2)
  c.armL.rotation.x = -1.0 + 0.3 * beat
  c.armR.rotation.x = -1.0 - 0.3 * beat
  c.armL.rotation.z = 0.15
  c.armR.rotation.z = -0.15
}

const drumGrow = (state: ParadeState, band: BandProps, t: number) => (band.keepsDrum ? 1 : grow(state.g, t))

export function poseSolo(state: ParadeState, band: BandProps, time: number, clicks: readonly IndexedClick[], all: readonly TimedClick[]) {
  const { b, marks } = state
  const c = state.characters[0]
  const st = soloState(b, time, clicks)
  const p = settle(state.g, 0, st.place, time, all)
  c.place(p.x, p.z).face(p.face)
  const base = soloBase(b, time)
  if (st.phase === 'march' || st.phase === 'back') {
    if (p.moving) c.walk(p.stride, p.amount)
    else if (st.phase === 'back') c.walk(st.stride, 1)
    else c.walk(time * MARCH_CADENCE, 0.5 + 0.5 * Math.abs(base.v))
    const tl = timeline(time, SOLO_CRASH)
    if (tl.index === 0) drumArms(c, time)
    else if (tl.index === 1) {
      c.armL.rotation.x = 0
      c.armR.rotation.x = 0
      c.armsOut(0.95 * easeInOut(tl.u))
    } else {
      c.hop(tl.u, 0.42 * st.crash)
      c.armL.rotation.x = 0
      c.armR.rotation.x = 0
      c.armsUp(0.97)
      c.head.rotation.x = -0.25 * bump(0, 1, tl.u)
      if (tl.u < 0.85) showMark(marks.bang, b, c.headWorld(v))
    }
  } else if (st.phase === 'startle') {
    // A crash hop under way when clicked lands smoothly (weight), then arms up in surprise.
    const tl = timeline(time, SOLO_CRASH)
    if (tl.index === 2) c.hop(tl.u, 0.42 * st.crash)
    c.armsUp(0.9).squash(-0.08)
    showMark(marks.bang, b, c.headWorld(v))
  } else if (st.phase === 'run') {
    c.walk(st.stride, 1).lean(0.25)
    c.reach('L', 0.8).reach('R', 0.8)
    if (st.drum) c.lookAt(st.drum.x, st.drum.z + 0.5)
  } else {
    const u = (st.tau - 2.35) / 0.45
    c.lean(0.75 * bump(0, 1, u))
    c.armL.rotation.x = -1.3
    c.armR.rotation.x = -1.3
  }
  const g = drumGrow(state, band, time)
  band.drum.scale.setScalar(g)
  for (const cymbal of band.cymbals) cymbal.scale.setScalar(1.5 * g)
  band.drum.visible = st.drum === null
  if (band.roller) {
    band.roller.visible = st.drum !== null
    if (st.drum) {
      band.roller.position.set(st.drum.x, st.drum.y, st.drum.z)
      band.roller.rotation.set(0, 0, st.drum.rot)
    }
  }
}

/** The duo's click reaction: the drummer crashes or looks up then claps; the thrower catches and bows. */
function poseReaction(state: ParadeState, react: NonNullable<ReturnType<typeof duoState>['react']>, time: number, thrower: { x: number; z: number }) {
  const { b, marks } = state
  const [d, th] = state.characters
  const { tau, kind, catchAt } = react
  if (kind === 'bang' && tau < 0.45) d.armsUp(0.97)
  else if (tau > 1.1 && tau < 3.0) d.clap(time)
  else if (tau < catchAt) d.lookAt(thrower.x, thrower.z)
  // Thrower: catches (by accident in a hop after the bang), shows it, bows.
  if (kind === 'bang' && tau > 0.25 && tau < 0.85) th.hop((tau - 0.25) / 0.6, 0.35)
  if (tau < 1.2) {
    th.armsUp(0.5, 'L')
    th.head.rotation.x = tau < catchAt ? -0.3 : 0
  } else if (tau < 2.8) {
    const k = (tau - 1.2) / 1.6
    th.lean(0.8 * bump(0, 1, k))
    th.armL.rotation.x = -0.6 * bump(0, 1, k)
    showMark(marks.heart, b, th.headWorld(v), 0.75, 0.3)
  }
  if (kind === 'bang' && tau > 0.15 && tau < 0.8) showMark(marks.bang, b, th.headWorld(v))
}

/** One step of the duo's gag; returns the baton's spin. */
function poseGag(state: ParadeState, step: number, u: number, since: number, spin: number, time: number, drummer: { x: number; z: number }): number {
  const { b, marks } = state
  const [d, th] = state.characters
  switch (step) {
    case 1:
      drumArms(d, time)
      th.squash(0.12 * bump(0, 1, u))
      return spin
    case 2:
      drumArms(d, time)
      th.armsUp(0.8, 'L')
      th.head.rotation.x = u < 0.65 ? -0.35 : 0
      if (u >= 0.65) th.lookAt(drummer.x, drummer.z)
      return Math.PI / 2 + 3 + (since - 1.2) * 11
    case 3:
      d.squash(0.3 * bump(0, 1, u)).tilt(0.3 * bump(0, 1, u)).armsOut(0.6)
      showMark(marks.bang, b, d.headWorld(v), 0.35)
      th.armL.rotation.x = -2.2
      th.armR.rotation.x = -2.2
      th.armL.rotation.z = 0.3
      th.armR.rotation.z = -0.3
      return Math.PI / 2 + 3 * (1 - u)
    case 4: {
      d.armsOut(0.35).lean(0.15).tilt(0.15)
      if (u < 0.7) showMark(marks.huh, b, d.headWorld(v), 0.35)
      th.head.rotation.x = -0.3
      th.tilt(0.15 * Math.sin(time * 4))
      th.armL.rotation.x = 0.55
      th.armR.rotation.x = 0.55
      th.headWorld(v)
      const k = (since * 1.4) % 1
      showMark(marks.note, b, v.setX(v.x + 0.15 + 0.12 * Math.sin(k * TAU)), 0.5 + 0.3 * k, 0.24)
      return Math.PI / 2
    }
    case 5: {
      const pick = u / 0.35
      if (u < 0.35) d.lean(0.7 * bump(0, 1, pick)).reach('R', 0.6 * bump(0, 1, pick))
      else d.armsUp(0.75 * bump(0.35, 1, u), 'R')
      return Math.PI / 2 + Math.max(0, u - 0.35) * 14
    }
    default:
      drumArms(d, time)
      return spin
  }
}

export function poseDuo(state: ParadeState, band: BandProps, time: number, clicks: readonly IndexedClick[], all: readonly TimedClick[]) {
  const { b, g } = state
  const S = b.characterScale
  // Right after a change of act the newcomers are still walking in: that lap's gag is skipped.
  const st = duoState(b, time, clicks, S, g.actChanged && g.change ? g.change.at + WALK_S : -Infinity)
  const [d, th] = state.characters
  const pd = settle(g, 0, st.places[0], time, all)
  const pt = settle(g, 1, st.places[1], time, all)
  d.place(pd.x, pd.z).face(pd.face)
  th.place(pt.x, pt.z).face(pt.face)
  // The baton is a world prop at the right hand, unseen by the outfit pass: that hand stays the baton's
  // for the whole act, even with the baton in the air (an item would pop in and out at every throw).
  th.busyHands('R')
  const marching = st.step === 0 && st.marching
  const cadence = time * MARCH_CADENCE
  if (pd.moving) d.walk(pd.stride, pd.amount)
  else if (marching) d.walk(cadence, 0.5 + 0.5 * Math.abs(st.march))
  if (pt.moving) th.walk(pt.stride, pt.amount)
  else if (marching) th.walk(cadence + Math.PI, 0.5 + 0.5 * Math.abs(st.march))
  let spin = st.spin
  if (st.react) poseReaction(state, st.react, time, pt)
  else spin = poseGag(state, st.step, st.u, st.since, spin, time, pd)
  // The baton arm last (after hops), blended at every change so the baton in hand never jumps.
  if (st.arm) {
    th.armsUp(st.arm.raise, 'R')
    th.armR.rotation.x = st.arm.x
  }
  const k = drumGrow(state, band, time)
  band.drum.scale.setScalar(k)
  // The drummer's click: a huge crash, the cymbals swell over its head for a moment.
  const crash = st.react?.kind === 'bang' ? 1 + 1.2 * bump(0, 0.5, st.react.tau) : 1
  for (const cymbal of band.cymbals) cymbal.scale.setScalar(1.5 * crash * k)
  band.drum.visible = true
  if (band.stick) {
    band.stick.scale.setScalar(S * grow(g, time))
    if (st.baton) band.stick.position.copy(st.baton)
    else band.stick.position.copy(th.handWorld('R', v))
    band.stick.rotation.set(0, 0, spin)
  }
}
