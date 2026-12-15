// Le camp, posing one character from its state (spike scenarios/camp.ts): the body moves of every
// pose layer of the acts and reactions. Absolute: the stage rests every character before each frame.
import { lerp, smoothstep } from '@/domain/motion'
import { otherSide, type Bounds, type Character, type Side } from '@/features/scenes/engine/scenario'
import { S } from '@/features/scenes/engine/scenery'
import type { Held, Pose, St } from './state'

/** Extra root height of a body lying in the hammock (on top of the lie-down's own lift). */
export const HAMMOCK_Y = 0.3
/** Root height of someone sitting on the hammock cloth. */
const SIT_Y = 0.3

/** Partial lie-down (k 0..1) at hammock height `hy`. */
export function lieAmount(c: Character, k: number, hy: number): void {
  c.root.rotation.x = (-Math.PI / 2) * k
  c.root.position.y += (0.13 * S + hy) * k
  if (k > 0.5) c.shadow.visible = false
}

/** Arms forward and wrapped inwards (hug). */
function wrapArms(c: Character, open = 0): void {
  c.armL.rotation.set(-1.3, 0, 0.55 - open)
  c.armR.rotation.set(-1.3, 0, -0.55 + open)
}

/** The whole group sways together (wobbly hug). */
function sway(c: Character, t: number, k = 1): void {
  c.root.rotation.z = Math.sin(t * 4.2) * 0.17 * k
  c.root.position.x += Math.sin(t * 4.2) * 0.07 * k
}

/**
 * Acts that use both hands without a prop (007 FR-011): a hand item is set aside for them; seated
 * still ones plant the totem beside the friend. The list is copied in SCENE.md "Outfit items".
 */
export const TWO_HAND_ACTS: readonly Pose['k'][] = ['drum', 'drumWatch', 'drumIdle', 'drumAll', 'hug', 'hugged', 'topple', 'selfHug', 'laughClap', 'laughSit', 'pet', 'flung']
const SEATED: readonly Pose['k'][] = ['drum', 'drumWatch', 'drumIdle', 'drumAll', 'laughClap', 'laughSit']

/** The camp cup a friend's own chai replaces (research R17), and the hand it is held in. */
export function ownCup(c: Character, st: St): { cup: Held; side: Side } | null {
  if (c.wear?.key !== 'chai') return null
  if (st.held?.includes('cup')) return { cup: 'cup', side: 'L' }
  if (st.held?.includes('cupR')) return { cup: 'cupR', side: 'R' }
  return null
}

/** A totem tilted out under the bars reaches this far (world) from its friend's feet. */
const TOTEM_REACH = 1.5

/**
 * Near a side of the stage the totem goes to the hand on the stage side: raised and tilted outwards
 * under the bars (engine, research R15) it would leave the stage from the outer hand.
 */
export function edgeHand(c: Character, b: Bounds): void {
  const x = c.root.position.x
  if (c.wear?.key !== 'totem' || Math.abs(x) < b.width / 2 - TOTEM_REACH) return
  // Facing the camera, the left hand is on the screen's left.
  c.busyHands((x < 0) === (Math.cos(c.root.rotation.y) > 0) ? 'L' : 'R')
}

/** Sit, slap the drum in front: lift 0..1 raises both hands high before the hit. True: a didgeridoo is played instead. */
function drumPose(c: Character, lift: number, t: number): boolean {
  c.sit().lean(0.3 - lift * 0.35)
  if (c.itemMoment('music', t)) return true
  const x = lerp(-0.8, -2.7, lift)
  c.armL.rotation.set(x, 0, -0.25)
  c.armR.rotation.set(x, 0, 0.25)
  return false
}

/** Both arms up, waving wildly: calling the friends. */
function call(c: Character, t: number): void {
  c.armsUp(0.95)
  c.armL.rotation.z -= Math.sin(t * 13) * 0.35
  c.armR.rotation.z += Math.sin(t * 13) * 0.35
  c.root.position.y += Math.abs(Math.sin(t * 8)) * 0.06
}

/**
 * Places `c` from its state and applies every pose layer at frame time `t`, then says which hands
 * are busy. Its own chai sits in the camp cup's hand: the other hand is the busy one, hugs included.
 */
export function applyState(c: Character, st: St, t: number): void {
  c.place(st.x, st.z).face(st.yaw)
  const own = ownCup(c, st)
  // Before the poses, so a sip moment takes the cup's hand.
  if (own) c.busyHands(otherSide(own.side))
  for (const p of st.poses) applyPose(c, p, t)
  for (const p of st.poses) if (TWO_HAND_ACTS.includes(p.k)) c.busyHands(own ? otherSide(own.side) : 'both', { plant: SEATED.includes(p.k) })
}

function applyPose(c: Character, p: Pose, t: number): void {
  switch (p.k) {
    case 'walk':
      c.walk(p.phase, p.run ? 1.3 : 1)
      if (p.run) c.lean(0.25)
      return
    case 'sweep':
      c.head.rotation.y = Math.sin(t * 2.6) * 0.55
      return
    case 'look':
      c.lookAt(p.at.x, p.at.z)
      return
    case 'greet':
      c.lookAt(p.at.x, p.at.z)
      c.wave(t + p.i * 0.3, c.root.rotation.y > 0 ? 'L' : 'R')
      return
    case 'peek':
      c.lean(p.lean)
      if (p.out !== undefined) c.armsOut(p.out)
      return
    case 'hop':
      c.hop(p.u, p.h)
      if (p.up !== undefined) c.armsUp(p.up)
      return
    case 'puzzled':
      c.head.rotation.y = p.head
      c.tilt(0.25).armsOut(0.3)
      return
    case 'pet':
      c.lean(0.55 * p.amount).squash(0.12 * p.amount)
      c.armR.rotation.set(-1.2 * p.amount + p.stroke, 0, 0.2)
      c.armL.rotation.set(-1.2 * p.amount - p.stroke, 0, -0.2)
      c.head.rotation.x = 0.3 * p.amount
      return
    case 'lie':
      lieAmount(c, p.amount, HAMMOCK_Y)
      c.root.position.y += p.lift
      return
    case 'sleep':
      lieAmount(c, 1, HAMMOCK_Y)
      c.eyesClosed().squash(Math.sin(t * 2.2) * 0.05)
      c.armsUp(0.15)
      return
    case 'stretch':
      c.armsUp(1).squash(-0.12 * p.s).tilt(0.3 * p.s)
      return
    default:
      duoPose(c, p, t)
  }
}

function duoPose(c: Character, p: Pose, t: number): void {
  switch (p.k) {
    case 'sitBounce':
      c.sit().bounce(t, 0.6, 0.5).lookAt(p.look.x, p.look.z)
      return
    case 'pour':
      c.reach('R', 0.6 + 0.5 * p.amount).lean(0.15)
      return
    case 'jerk':
      c.lean(-0.3).armsUp(0.75, 'R')
      c.squash(-0.1 * Math.sin(Math.PI * p.u))
      return
    case 'bounce':
      c.bounce(t + (p.offset ?? 0), p.speed, p.amount)
      return
    case 'clink':
      if (p.side === 'R') c.armR.rotation.set(-2.0, 0, 0.2)
      else c.armL.rotation.set(-2.0, 0, -0.2)
      if (p.hop >= 0) c.hop(p.hop, 0.12)
      return
    case 'hug':
      wrapArms(c)
      sway(c, t, p.sway)
      return
    case 'wriggle':
      lieAmount(c, 1, HAMMOCK_Y)
      c.body.rotation.y = Math.sin(t * 9) * 0.45
      c.armsUp(0.4 + 0.3 * Math.abs(Math.sin(t * 9)))
      return
    case 'kick':
      lieAmount(c, 1, HAMMOCK_Y)
      c.legL.rotation.x = -1.3 * p.amount
      c.legR.rotation.x = -1.3 * p.amount
      c.armsUp(0.6 * p.amount, 'R')
      return
    case 'laughLying':
      lieAmount(c, 1, HAMMOCK_Y)
      c.root.position.y += Math.abs(Math.sin(t * 9)) * 0.06
      c.armsUp(0.5 + 0.2 * Math.sin(t * 12))
      return
    case 'sitCup':
      c.sit().lookAt(p.look.x, p.look.z)
      c.armL.rotation.x = -0.9
      return
    case 'sitWave':
      c.sit()
      c.armL.rotation.x = -1.0
      c.wave(t, 'R')
      return
    case 'sitHold':
      // Not `reach`: that marks the hand busy, and a friend's own chai takes the camp cup's place there.
      c.sit()
      c.armL.rotation.set(-1.75, 0, -0.05)
      return
    case 'burnt':
      if (p.u < 0.35) c.sit()
      c.hop(p.u, 0.45).wave(t * 1.6, 'L')
      c.armR.rotation.z = 1.6
      return
    case 'shake':
      c.wave(t * 1.5, 'L').tilt(0.3)
      return
    case 'eye':
      c.lookAt(p.look.x, p.look.z).armsUp(0.4)
      return
    case 'plop':
      if (p.u > 0.5) c.sit()
      c.root.position.y += SIT_Y * smoothstep(0, 1, p.u) + Math.sin(Math.PI * p.u) * 0.3
      return
    case 'bounceSit':
      c.sit().armsUp(0.8)
      c.root.position.y += SIT_Y + Math.abs(Math.sin(t * 9)) * 0.07
      c.tilt(Math.sin(t * 9) * 0.15)
      return
    case 'flung':
      c.root.position.y += SIT_Y * (1 - p.u) + Math.sin(Math.PI * p.u) * 0.45
      c.root.rotation.z = -0.9 * Math.sin(Math.PI * p.u)
      if (p.u > 0.75) c.sit()
      c.armsUp(1)
      return
    case 'dazed':
      c.sit().tilt(0.35).armsOut(0.4)
      return
    case 'getUp':
      if (p.u < 0.3) c.sit()
      c.hop(p.u, p.h)
      return
    default:
      firePose(c, p, t)
  }
}

function firePose(c: Character, p: Pose, t: number): void {
  switch (p.k) {
    case 'drum':
      // A didgeridoo player stays seated: no rise, no slam.
      if (drumPose(c, p.lift, t)) return
      c.root.position.y += p.rise
      if (p.slam) c.squash(0.28)
      return
    case 'drumWatch':
      drumPose(c, p.lift, t)
      c.lean(p.lean)
      c.lookAt(p.look.x, p.look.z)
      return
    case 'drumIdle':
      drumPose(c, 0.08 * Math.abs(Math.sin(t * 7.5)), t)
      c.lookAt(p.look.x, p.look.z)
      return
    case 'drumAll':
      drumPose(c, p.lift, t)
      c.root.position.y += p.lift * 0.08
      c.root.rotation.z = p.roll
      c.head.rotation.x = 0.2 * p.lift
      return
    case 'poke':
      c.reach(p.side, 0.45 + 0.35 * p.amount).lean(0.15 + 0.3 * p.amount)
      return
    case 'jumpBack':
      c.hop(p.u, 0.45).armsUp(1)
      if (p.u > 0.75) c.sit()
      return
    case 'stunned':
      c.sit().lean(-0.3).tilt(0.4).armsOut(0.5)
      return
    case 'watchPoke':
      c.sit().lean(0.1)
      c.lookAt(p.look.x, p.look.z)
      c.armL.rotation.x = -0.7
      c.armR.rotation.x = -0.7
      if (p.bounce) c.bounce(t, 0.5, 0.4)
      return
    case 'whoa':
      c.sit().lean(-0.35).armsUp(p.up)
      return
    case 'laughClap':
      c.sit().clap(t, 1.3).lean(-0.15)
      c.root.position.y += Math.abs(Math.sin(t * 10)) * 0.04
      return
    case 'sip': {
      c.sit().bounce(t + p.i, 0.5, 0.4)
      const sip = smoothstep(0.3, 0.8, Math.sin(t * 2.1 + p.i * 1.9))
      c.armL.rotation.set(lerp(-0.9, -2.5, sip), 0, -0.2)
      c.head.rotation.x = -0.25 * sip
      return
    }
    case 'cheers':
      c.sit().lean(0.15)
      c.armL.rotation.set(-2.2, 0, -0.1)
      c.root.position.y += p.lift
      return
    case 'sitRelax':
      c.sit().lean(-0.2).bounce(t, 0.4, 0.3)
      if (!c.itemMoment('quiet', t)) c.armL.rotation.x = -0.6
      return
    default:
      searchPose(c, p, t)
  }
}

function searchPose(c: Character, p: Pose, t: number): void {
  switch (p.k) {
    case 'peekOut':
      // Peeks out sideways from behind the tree or the tent (the act moves the spot), then ducks back.
      c.body.rotation.z = -0.35 * p.lean
      c.head.rotation.z = -0.3 * p.lean
      return
    case 'waveBack':
      c.wave(t, 'R').tilt(0.3)
      return
    case 'hugged':
      c.armsUp(p.up).squash(p.squash + 0.04 * Math.sin(t * 8))
      sway(c, t)
      return
    case 'topple':
      if (p.u < 0.6) c.hop((p.u / 0.6) * 0.5 + 0.5, 0.35)
      else c.sit().squash(0.15 * (1 - p.u))
      c.root.rotation.z = 0.35 * Math.sin(Math.PI * Math.min(1, p.u * 1.4)) * p.dir
      c.armsUp(0.7)
      return
    case 'laughSit':
      c.sit().lean(-0.3).clap(t + p.i * 0.2, 1.4)
      c.root.position.y += Math.abs(Math.sin(t * 10 + p.i)) * 0.05
      return
    case 'chat':
      c.bounce(t + p.i * 0.3, 1, 0.7)
      if (!c.itemMoment('quiet', t)) c.armL.rotation.x = -1.0 - 0.6 * smoothstep(0.5, 0.9, Math.sin(t * 1.7 + p.i))
      if (p.i % 3 === 0) c.wave(t, 'R')
      return
    case 'wonder':
      c.head.rotation.y = Math.sin(t * 3 + p.i) * 0.8
      c.armsOut(0.35).tilt(0.2)
      return
    case 'scan':
      c.armR.rotation.set(-1.4, 0, 1.25)
      c.head.rotation.y = Math.sin(t * 2.4 + p.i) * 0.5
      return
    case 'point':
      c.reach(p.side, 1).hop(Math.min(1, p.u * 1.6), 0.3)
      return
    case 'armsUp':
      c.armsUp(p.amount)
      return
    default:
      clickPose(c, p, t)
  }
}

function clickPose(c: Character, p: Pose, t: number): void {
  switch (p.k) {
    case 'startle':
      lieAmount(c, 1, HAMMOCK_Y)
      c.root.position.y += Math.sin((Math.PI * p.u) / 0.35) * 0.45
      c.armsUp(1).squash(-0.15)
      return
    case 'fallOut':
      lieAmount(c, 1, HAMMOCK_Y * (1 - p.v * p.v))
      c.root.position.y += Math.sin(Math.PI * p.v) * 0.25
      c.armsUp(1)
      c.legL.rotation.x = -0.9 * Math.sin(Math.PI * p.v)
      if (p.v > 0.85) c.squash(0.2)
      return
    case 'dazedGround':
      c.sit().tilt(0.3 * Math.sin(t * 5)).armsOut(0.45)
      c.head.rotation.z = Math.sin(t * 7) * 0.25
      if (p.early) c.squash(0.18)
      return
    case 'call':
      call(c, t)
      return
    case 'lookRound':
      c.head.rotation.y = p.head
      return
    case 'shrug':
      c.armsOut(0.35 + 0.25 * p.v).tilt(0.35 * p.v).squash(0.1 * p.v)
      c.armL.rotation.x = -0.6 * p.v
      c.armR.rotation.x = -0.6 * p.v
      return
    case 'selfHug':
      // Nobody came: it hugs itself, swaying, very pleased.
      wrapArms(c, -0.35)
      sway(c, t, 0.8)
      c.squash(0.06 + 0.04 * Math.sin(t * 8))
      c.head.rotation.z = 0.25
      return
  }
}
