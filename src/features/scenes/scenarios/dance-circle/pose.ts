// Le cercle, posing one character from its Actor (spike scenarios/dance-circle.ts): the body moves of
// every pose of the acts, a walk cycle from the measured speed, and arms aimed at held hands (rubber
// arms that get thinner when long). Absolute: the stage rests every character before each frame.
// Outfit items (007): the acts below tell the engine which hands they use; solos and the conga
// leader let a poi or a totem join in (`itemMoment`).
import * as THREE from 'three'
import { clamp, easeInOut, smoothstep, TAU, type Spot, type Vec3 } from '@/domain/motion'
import { STRIDE } from '@/features/scenes/engine/kit'
import type { Bounds, Character, Side } from '@/features/scenes/engine/scenario'
import type { Actor, Pose } from './acts'
import { DOG_BEAT } from './layout'

/** Hand centre distance from the shoulder pivot, chibi local units. */
const ARM = 0.2
/** Height of a standing character with arms up and a hat (world), to keep a jump under the bars. */
const JUMP_TOP = 1.9
/** Room (chibi units) between the feet and the stage edge under which the back-to-back lurch leans less. */
const B2B_ROOM = 0.35

/**
 * Acts that use both hands, or one, with nothing of the scene's in them (FR-011): a hand item goes
 * to the free hand or is set aside on the body. SCENE.md "Outfit items" lists the same names.
 */
export const TWO_HAND_ACTS = ['ring', 'arm-wave', 'conga', 'clap', 'seated-clap'] as const
export const ONE_HAND_ACTS = ['high-five', 'search'] as const

/** Head towards a spot, but the face stays visible: body yaw + head yaw within ±limit (a profile shows only hair). */
function glance(c: Character, look: Spot, limit = 0.95) {
  c.lookAt(look.x, look.z)
  const total = clamp(c.root.rotation.y + c.head.rotation.y, -limit, limit)
  c.head.rotation.y = total - c.root.rotation.y
}

function applause(c: Character, t: number) {
  // Chibi arms are shorter than the head is tall: a clap over the head would hide behind it. Hands
  // swing from out to up and in front of the face, twice a second: reads as cheering applause.
  c.busyHands()
  const k = 0.5 + 0.5 * Math.cos(t * TAU * 2)
  c.armR.rotation.set(-0.6, 0, 1.1 + 1.3 * k)
  c.armL.rotation.set(-0.6, 0, -(1.1 + 1.3 * k))
}

function crouch(c: Character, u: number, t: number) {
  const k = smoothstep(0, 1, u)
  c.legL.rotation.x = -1.25 * k
  c.legR.rotation.x = -1.25 * k
  c.legL.rotation.z = -0.25 * k
  c.legR.rotation.z = 0.25 * k
  const drop = 0.2 * (1 - Math.cos(1.25 * k)) * 1.25
  c.root.position.y -= drop * c.root.scale.y
  c.shadow.position.y += drop
  c.squash(0.22 * k)
  c.lean(0.4 * k)
  c.head.rotation.x = 0.25 * k + 0.05 * Math.sin(t * 9) * k
  c.armL.rotation.set(-0.5 * k, 0, -0.15 - 0.55 * k)
  c.armR.rotation.set(-0.5 * k, 0, 0.15 + 0.55 * k)
}

function jump(c: Character, u: number, height: number) {
  const s = Math.sin(Math.PI * u)
  c.hop(u, height)
  c.armsUp(1)
  c.legL.rotation.z = -0.55 * s
  c.legR.rotation.z = 0.55 * s
}

function stride(c: Character, t: number, speed: number, phase: number, amount: number) {
  c.walk(t * clamp(speed, 0.7, 3.6) * STRIDE + phase, amount)
}

function solo(c: Character, p: Extract<Pose, { k: 'solo' }>, t: number) {
  const dizzy = p.dizzy && p.u >= 1
  // A poi spins, a totem is swung high: the engine poses the arms, the legs and the leap stay the solo's.
  const item = !dizzy && c.itemMoment('solo', t)
  if (p.u < 0.6) {
    const v = p.u / 0.6
    c.face(TAU * 1.5 * easeInOut(v))
    if (!item) c.armsOut(1)
    c.legR.rotation.z = 0.7 * Math.sin(Math.PI * v)
    c.root.position.y += 0.12 * Math.sin(Math.PI * v)
  } else {
    const v = (p.u - 0.6) / 0.4
    const s = Math.sin(Math.PI * v)
    c.face(0).hop(v, 1.0)
    c.legL.rotation.x = -1.1 * s
    c.legR.rotation.x = 1.0 * s
    if (!item) c.armsUp(1, 'L').armsUp(0.7, 'R')
  }
  if (dizzy) {
    c.tilt(0.4 * Math.sin(t * 5)).lean(0.15)
    c.body.rotation.z = 0.25 * Math.sin(t * 5)
    c.armsOut(0.6)
  }
}

function mirror(c: Character, p: Extract<Pose, { k: 'mirror' }>, t: number) {
  const amt = Math.min(1, Math.sin(Math.PI * p.u) * 1.8)
  const other: Side = p.cam === 'L' ? 'R' : 'L'
  const lean = p.cam === 'L' ? 1 : -1
  c.bounce(t, 1, 0.6)
  if (p.move === 0) {
    c.armsUp(amt, p.cam)
    c.body.rotation.z = -lean * 0.25 * amt
  } else if (p.move === 1) {
    c.armsUp(amt, other)
    c.body.rotation.z = lean * 0.25 * amt
  } else if (p.move === 2) {
    c.hop(p.u, 0.3)
    c.armsOut(amt)
  } else {
    c.armsUp(amt)
    c.lean(-0.35 * amt)
  }
}

/** Search: hand over the brow, leaning forward, head turned far to one side. */
function search(c: Character, a: Actor, look: Spot) {
  c.lean(0.12)
  glance(c, look, 0.75)
  c.armR.rotation.set(-1.0, 0, 2.2)
  c.armL.rotation.set(-1.0, 0, -2.2)
  if (look.x < a.x) c.armL.rotation.set(0, 0, -0.15)
  else c.armR.rotation.set(0, 0, 0.15)
  c.busyHands(look.x < a.x ? 'R' : 'L')
}

/**
 * Poses `c` for actor `a` at scene time `t`. `speed` and `moveYaw` are measured from the actor a
 * moment earlier; `phase` keeps friends off each other's beat.
 */
export function applyPose(c: Character, a: Actor, t: number, speed: number, moveYaw: number, phase: number, b: Bounds) {
  c.place(a.x, a.z).face(a.yaw)
  // Held hands, shoulders in the conga, the high five: the arms are aimed there after the pose.
  for (const h of a.hands ?? []) c.busyHands(h.side)
  const moving = speed > 0.12
  if (a.walking && moving && a.pose.k !== 'walk') stride(c, t, speed, phase, clamp(speed / 1.4, 0.35, 0.9))
  const p = a.pose
  switch (p.k) {
    case 'stand':
      c.bounce(t + phase, 1, 0.5)
      break
    case 'walk':
      if (moving) {
        c.face(moveYaw)
        stride(c, t, speed, phase, 1)
        c.bounce(t, 1.4, 0.4)
      } else c.bounce(t + phase, 1, 0.6)
      break
    case 'stomp': {
      c.stomp(t + phase * 0.1, 1)
      if (p.pump) {
        const beat = t * 1.2
        c.armsUp(0.55 + 0.4 * Math.abs(Math.sin(Math.PI * beat)), Math.floor(beat) % 2 ? 'L' : 'R')
      }
      break
    }
    case 'search':
      search(c, a, p.look)
      break
    case 'shrug': {
      const k = Math.sin(Math.PI * clamp(p.u * 1.3))
      c.armsOut(0.5 * k + 0.1)
      c.armL.rotation.x = -0.7 * k
      c.armR.rotation.x = -0.7 * k
      c.body.position.y += 0.03 * k
      c.tilt(0.35 * k)
      c.squash(-0.06 * k)
      break
    }
    case 'mirror':
      mirror(c, p, t)
      break
    case 'groove':
      c.bounce(t + phase, 1.2, 1)
      c.armsUp(0.35 + 0.3 * Math.sin(t * 5), 'L').armsUp(0.35 + 0.3 * Math.sin(t * 5 + Math.PI), 'R')
      glance(c, p.look)
      break
    case 'b2b': {
      // On the smallest stages the bumped one stands at the stage edge: a full lean took its head
      // (and its hat) off the stage.
      const room = b.width / 2 - Math.abs(c.root.position.x)
      c.bounce(t, 1, 0.5)
      c.lean(-0.6 * p.push + 0.6 * p.lurch * clamp((room / c.root.scale.y - B2B_ROOM) / 0.4))
      c.armsOut(0.25 + 0.7 * p.lurch)
      c.head.rotation.y = (p.look.x > c.root.position.x ? 1 : -1) * 0.7
      break
    }
    case 'crouch':
      crouch(c, p.u, t)
      break
    case 'jump':
      // Back-row hats poked 1-2 px into the bars band at the top of the drop jump: lower jump at the back.
      jump(c, p.u, clamp(b.ceiling(a.z) - JUMP_TOP, 0.4, 0.7))
      break
    case 'cheer':
      c.bounce(t + phase, 1.4, 1.2)
      c.armsUp(0.75 + 0.25 * Math.sin(t * 9 + phase), 'L').armsUp(0.75 + 0.25 * Math.sin(t * 9 + phase + 1.5), 'R')
      break
    case 'ring':
      // Skip-step; the arms are aimed at the neighbours afterwards.
      c.root.position.y += Math.abs(Math.sin(t * 4.2 + phase * 0.2)) * 0.05
      c.lean(-0.12 * p.up)
      if (p.late) c.tilt(0.4)
      break
    case 'seat':
      c.sit()
      c.root.position.y += Math.abs(Math.sin(t * 4 + phase)) * 0.03
      if (p.clap) applause(c, t + phase * 0.05)
      else {
        c.armsUp(0.15 + 0.85 * p.up)
        c.armL.rotation.x = 0
        c.armR.rotation.x = 0
      }
      break
    case 'waveup':
      c.stomp(t, 1)
      c.armsUp(0.15 + 0.85 * p.up)
      c.armL.rotation.x = 0
      c.armR.rotation.x = 0
      break
    case 'clap':
      c.bounce(t + phase, 1.2, 0.7)
      applause(c, t + phase * 0.05)
      glance(c, p.look)
      break
    case 'solo':
      solo(c, p, t)
      break
    case 'tada':
      c.armsUp(0.7)
      c.legL.rotation.z = -0.35
      c.legR.rotation.z = 0.35
      c.lean(-0.2)
      break
    case 'bow': {
      const k = Math.sin(Math.PI * p.u)
      c.lean(0.9 * k)
      c.head.rotation.x = 0.4 * k
      c.armR.rotation.set(-1.1 * k, 0, 0.15)
      c.armsUp(0.5 * k, 'L')
      break
    }
    case 'lookaround':
      c.head.rotation.y = 1.0 * Math.sin(TAU * p.u * 1.5)
      c.armsUp(0.25)
      break
    case 'conga':
      if (p.lead && !c.itemMoment('lead', t)) c.armsUp(0.75 + 0.25 * Math.sin(t * 8), 'L').armsUp(0.75 + 0.25 * Math.sin(t * 8 + Math.PI), 'R')
      if (p.kick !== 0) {
        if (p.kick > 0) c.legR.rotation.z = 1.0 * p.kick
        else c.legL.rotation.z = 1.0 * p.kick
        c.legL.rotation.x = 0
        c.legR.rotation.x = 0
        c.root.position.y += 0.08 * Math.abs(p.kick)
      }
      if (p.lost) c.lean(0.35)
      break
    case 'nod':
      // Head-bangs with the dog (same beat as the dog accent's nod), fists pumping in turn.
      c.stomp(t, 1)
      glance(c, p.look)
      c.head.rotation.x = 0.3 * Math.sin((t / DOG_BEAT) * TAU)
      c.armsUp(0.5 + 0.4 * Math.max(0, Math.sin((t / DOG_BEAT) * TAU)), Math.floor(t / DOG_BEAT) % 2 ? 'L' : 'R')
      break
    case 'greet':
      c.bounce(t + phase, 1, 0.5)
      c.wave(t + phase, c.root.rotation.y > 0 ? 'L' : 'R')
      glance(c, p.look)
      break
    case 'copy':
      // A seated copycat (group photo) bounces up from its seat: standing up first was a snap.
      if (p.seated) c.sit()
      c.hop(p.u, 0.35)
      c.armsUp(0.8)
      c.body.rotation.z = 0.5 * p.u
      break
    case 'fallen':
      // On the bum, legs in the air, arms flung out.
      c.sit()
      c.legL.rotation.x = -2.1
      c.legR.rotation.x = -1.8
      c.lean(-0.6)
      c.armsUp(0.7)
      c.tilt(0.35)
      break
  }
}

/** Points the arm of `side` at world point `p` and stretches it so the hand lands there (capped at `max`). */
export function aimArm(c: Character, side: Side, p: Vec3, max: number, tmp: THREE.Vector3) {
  c.root.updateWorldMatrix(true, true)
  const local = c.body.worldToLocal(tmp.set(p.x, p.y, p.z))
  const arm = side === 'L' ? c.armL : c.armR
  const dx = local.x - arm.position.x
  const dy = local.y - arm.position.y
  const dz = local.z - arm.position.z
  const len = Math.max(1e-6, Math.hypot(dx, dy, dz))
  arm.rotation.set(Math.atan2(-dz / len, -dy / len), 0, Math.asin(clamp(dx / len, -1, 1)))
  const stretch = clamp(len / ARM, 0.75, max)
  // A stretched arm gets thinner (rubber), so a long reach reads as a link, not a log.
  const thin = clamp(1 / Math.sqrt(stretch), 0.55, 1)
  arm.scale.set(thin, stretch, thin)
}
