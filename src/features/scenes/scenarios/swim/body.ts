// La baignade, how a chibi takes a Pose (spike scenarios/swim/pose.ts `apply`): place, height, facing,
// legs hidden under the water, the judge's card, and the limbs of each act. Runs after the stage's
// rest(), so it sets everything rest() does not restore (leg visibility, the card).
import { clamp, smoothstep } from '@/domain/motion'
import type { Character } from '@/features/scenes/engine/scenario'
import type { Act, Pose } from './pose'

/** Arms' sideways spread while pushing. */
const ARM = 0.15
/** A rider sits this much higher than its root (character scale × hip height). */
const RIDE_SEAT = 0.15 * 1.55
/**
 * Acts that use both hands on land too (007 FR-011): a hand item is set aside on the body. Swimming
 * and flying use them always. SCENE.md "Outfit items" lists the same acts (a unit test compares).
 */
export const TWO_HAND_ACTS: readonly Act[] = ['climb', 'push', 'carry', 'ride', 'fan', 'throw', 'flinch', 'windmill', 'fall', 'slip', 'fallback', 'flop', 'dive', 'shower']

/** Poses `c` from `p`; `card` is the judge's card in its hand (none for leavers). */
export function applyPose(c: Character, p: Pose, time: number, card: { visible: boolean } | null): void {
  const r = c.root
  r.position.y = p.y
  c.place(p.x, p.z).face(p.yaw)
  r.visible = p.act !== 'hidden'
  // Legs hidden as soon as the feet are under the surface (a pitched fall would show them under the stage edge).
  const legs = (!p.wet && p.y > -0.3) || p.lie > 0.3
  c.legL.visible = legs
  c.legR.visible = legs
  if (card) card.visible = p.act === 'judge' && p.u < 0.62
  if (p.wet || p.air || TWO_HAND_ACTS.includes(p.act)) c.busyHands()
  if (p.lie > 0) r.rotation.x = (-Math.PI / 2) * p.lie
  limbs(c, p, time)
  c.shadow.visible = !p.wet && !p.air && p.lie === 0
}

/** Arms, legs, lean and wobble of each act. */
function limbs(c: Character, p: Pose, time: number): void {
  const r = c.root
  const u = p.u
  const s = Math.sin(Math.PI * clamp(u))
  switch (p.act) {
    case 'walk':
      c.walk(u)
      break
    case 'tiptoe':
      c.walk(u, 0.7).lean(0.25)
      c.armL.rotation.set(-0.6, 0, -0.5)
      c.armR.rotation.set(-0.6, 0, 0.5)
      r.position.y += 0.05
      break
    case 'run':
      c.walk(u, 1.25).lean(0.3)
      break
    case 'toe':
      if (u < 0.45) {
        const k = Math.sin((Math.PI * u) / 0.45)
        c.legR.rotation.x = -1.0 * k
        c.lean(-0.2 * k).armsOut(0.6 * k)
      } else {
        // Brrr.
        shiver(c, time, 0.07, 0.025)
        c.tilt(Math.sin(time * 31) * 0.12)
      }
      break
    case 'tuck':
      c.legL.rotation.x = -1.7
      c.legR.rotation.x = -1.7
      c.armL.rotation.set(-1.3, 0, 0.35)
      c.armR.rotation.set(-1.3, 0, -0.35)
      c.lean(0.5).squash(0.1)
      break
    case 'spin':
      c.armsOut(1)
      c.legL.rotation.z = -0.2
      c.legR.rotation.z = 0.2
      break
    case 'starjump':
      c.armsUp(0.8)
      c.legL.rotation.z = -0.6
      c.legR.rotation.z = 0.6
      break
    case 'superman':
      r.rotation.x = 1.25 * s
      c.armsUp(1)
      break
    case 'pencil':
      c.armsUp(1, 'R')
      c.armL.rotation.set(-2.2, 0, 0.55)
      c.squash(-0.08)
      break
    case 'tread':
      c.armL.rotation.z = -0.95 - Math.sin(time * 5 + p.x) * 0.25
      c.armR.rotation.z = 0.95 + Math.sin(time * 5 + p.x) * 0.25
      break
    case 'wade':
      c.armL.rotation.set(-0.5, 0, -0.9 - Math.sin(u) * 0.2)
      c.armR.rotation.set(-0.5, 0, 0.9 + Math.sin(u) * 0.2)
      r.position.y += Math.abs(Math.cos(u)) * 0.04
      break
    case 'swim':
      c.armL.rotation.x = -time * 7
      c.armR.rotation.x = -time * 7 - Math.PI
      c.lean(0.35)
      break
    case 'float':
      c.armsOut(0.85)
      c.armL.rotation.z -= Math.sin(time * 3) * 0.15
      c.armR.rotation.z += Math.sin(time * 3) * 0.15
      break
    case 'spit':
      c.head.rotation.x = -0.35
      c.armL.rotation.z = -0.9
      c.armR.rotation.z = 0.9
      break
    case 'throw': {
      const k = clamp((u - 0.2) / 0.35)
      c.armL.rotation.x = 0.5 - 2.2 * k
      c.armR.rotation.x = 0.5 - 2.2 * k
      c.lean(0.35 * s)
      break
    }
    case 'flinch':
      c.lean(-0.4 * s).armsUp(0.45 * s).tilt(0.25 * s).squash(0.08 * s)
      c.armL.rotation.x = -0.9 * s
      c.armR.rotation.x = -0.9 * s
      break
    case 'carry':
      c.armsUp(0.62)
      c.armL.rotation.x = -0.3
      c.armR.rotation.x = -0.3
      break
    case 'ride':
      c.sit()
      r.position.y += RIDE_SEAT
      c.armsUp(1)
      c.armL.rotation.z += Math.sin(time * 9) * 0.25
      c.armR.rotation.z += Math.sin(time * 9 + 1) * 0.25
      r.rotation.z = Math.sin(time * 3) * 0.12
      break
    case 'climb':
      c.armsUp(0.85).walk(time * 9, 0.6).lean(0.2)
      break
    case 'push': {
      const k = clamp(u / 0.5)
      c.armL.rotation.set(-1.5 * k, 0, -ARM)
      c.armR.rotation.set(-1.5 * k, 0, ARM)
      c.lean(0.4 * k)
      break
    }
    case 'laugh':
      c.lean(-0.3).clap(time, 1.4).bounce(time, 1.8, 0.8)
      c.head.rotation.x = -0.3
      break
    case 'judge':
      if (u < 0.62) c.armsUp(1)
      else c.clap(time, 1.5)
      break
    case 'cheer':
      // A totem (in the left hand, free on the bank) stays down at the side: raised high, the engine
      // tilts it far sideways under the bars, past the edge of a phone day (007 R15).
      c.armsUp(1, c.wear?.key === 'totem' ? 'R' : 'both')
      c.armL.rotation.z += Math.sin(time * 10) * 0.25
      c.armR.rotation.z -= Math.sin(time * 10) * 0.25
      break
    case 'legup':
      c.armsOut(0.85)
      c.legR.rotation.x = (-Math.PI / 2) * u
      break
    case 'fan':
      // u = +1 leans left, -1 leans right: arms up in a V, the row opens like a fan.
      c.armsUp(0.8)
      r.rotation.z = 0.28 * u
      break
    case 'windmill':
      c.armL.rotation.x = time * 15
      c.armR.rotation.x = time * 15 + Math.PI
      c.lean(0.35 + 0.15 * s)
      c.head.rotation.x = -0.2
      break
    case 'fall':
      r.rotation.x = 1.1 * s
      c.armL.rotation.x = time * 15
      c.armR.rotation.x = time * 15 + Math.PI
      break
    case 'slip': {
      const k = clamp(u / 0.6)
      c.legL.rotation.x = -1.3 * k
      c.legR.rotation.x = -1.1 * k
      c.lean(-0.45 * k).armsUp(0.9 * k)
      c.armL.rotation.z += Math.sin(time * 14) * 0.3
      c.armR.rotation.z += Math.sin(time * 14) * 0.3
      break
    }
    case 'fallback':
      // Tips back in the air, upright again as it hits the water: lying back that low hides it whole.
      r.rotation.x = -1.3 * smoothstep(0, 0.4, u) * (1 - smoothstep(0.75, 1, u))
      c.armsUp(1)
      c.legL.rotation.x = -0.9
      c.legR.rotation.x = -0.7
      break
    case 'flop':
      r.rotation.x = 1.45 * (1 - u)
      c.armsOut(1)
      c.legL.rotation.z = -0.35
      c.legR.rotation.z = 0.35
      break
    case 'shake':
      c.head.rotation.y = Math.sin(time * 22) * 0.6
      c.body.rotation.z = Math.sin(time * 22) * 0.08
      c.armsOut(0.35 + Math.sin(time * 22) * 0.1)
      c.squash(0.06)
      break
    case 'wave':
      c.wave(time + p.x, p.yaw > 0 ? 'L' : 'R')
      break
    case 'byewalk':
    case 'byewade':
      // Walks (or wades) off waving with the arm on the camera side.
      if (p.act === 'byewalk') c.walk(u, 1.1)
      else r.position.y += Math.abs(Math.cos(u)) * 0.04
      c.wave(time, p.yaw > 0 ? 'L' : 'R')
      break
    case 'shower':
      if (u < 0.18) shiver(c, time, 0.12, 0.03)
      else {
        // Then happy: arms up scrubbing the hair, face up in the water, swaying (lean in p.spray.x2).
        c.armsUp(0.95)
        c.armL.rotation.z += Math.sin(time * 11) * 0.35
        c.armR.rotation.z -= Math.sin(time * 11 + 1.2) * 0.35
        c.head.rotation.x = -0.3
        r.rotation.z = Math.sin(time * 4) * 0.12 + (p.spray ? p.spray.x2 * 0.18 : 0)
      }
      break
    case 'dive':
      r.rotation.x = 1.2 * u
      c.armsUp(1)
      break
    default:
      break
  }
}

/** Cold: hunched, arms hugged, shivering. */
function shiver(c: Character, time: number, squash: number, shake: number): void {
  c.armL.rotation.set(-1.25, 0, 0.55)
  c.armR.rotation.set(-1.25, 0, -0.55)
  c.squash(squash)
  c.body.position.x = Math.sin(time * 47) * shake
}
