// Shared "before" and "after" acts (006 T123, FR-024, scenes.md "The scene follows the calendar"),
// built instead of a scene's own acts outside the festival's dates, in its decor through its spot list
// (`Scenario.ambianceSpots`). Before: the friends walk in with backpacks, drop them, pitch small
// tents in pairs, wave, then sit and chat; at the loop's end they strike camp and walk off, to arrive
// again. After: they sleep in a pile with floating "z". Every pose is a pure function of (time, cast,
// change, clicks, bounds) like the scenes' (FR-014); a cast change moves everyone to the new layout.
import * as THREE from 'three'
import { SAND } from '@/domain/golden-hour'
import { bump, clamp, easeInOut, lerp, lerpAngle, seg, wrap, type TimedClick } from '@/domain/motion'
import { pick } from '@/domain/seed'
import { apply, bend, BEFORE_LOOP, camp, camperPose, GET_UP_S, MOVE_S, reaction, sleeperPose, stagePose, STILL, tentHeight, topple, yawn, yawnCurve, YAWN_S, type Act, type Pose } from './ambiance-acts'
import { LYING_TOP, pileSlots, roomy, SIT_TOP, TENT_SCALE } from './ambiance-layout'
import { handProp } from './hand-props'
import { goodbye } from './kit'
import { mark } from './marks'
import type { AmbianceSpots, Character, ScenarioContext, Stage } from './scenario'
import { domeTent, QUIET_CLOTH } from './scenery'

/** Headroom kept for the tallest worn items (007) by a sleeper sitting up in a yawn. */
const ITEM_ROOM = 0.25
const Z_MARKS = 3
const Z_PERIOD = 2.4

/** The "before" or "after" act of `ctx` in its scene's decor (`spots`), built instead of the scene's own. */
export function ambianceStage(ctx: ScenarioContext, spots: AmbianceSpots): Stage {
  const b = ctx.bounds
  const S = b.characterScale
  const body = b.characterHeight
  const ground = roomy(spots.ground, b, body)
  // They come in by the side nearest their ground and leave by the other.
  const from: -1 | 1 = (ground.x0 + ground.x1) / 2 > 0 ? 1 : -1
  const before = ctx.ambiance === 'before'
  const ids = ctx.cast.map((m) => m.personId)
  const previous = ctx.change?.previous ?? ids
  const camps = before ? { now: camp(ids, ground, b, from, ctx.rng), was: camp(previous, ground, b, from, ctx.rng) } : null
  // Room above the pile: its top lying head or sitter stays under the festival bars.
  const room = b.ceiling(spots.pile.z) - 0.05
  const half = b.width / 2 - 0.15
  // The heads' side is drawn once per festival: piles differ between festivals, not between frames.
  const headSide: -1 | 1 = ctx.rng('pile-heads')() < 0.5 ? -1 : 1
  // The pile may have its own, narrower ground (the lagoon's cliff); the tents keep the scene's.
  const bed = spots.pileGround ? roomy(spots.pileGround, b, body) : ground
  const piles = { now: pileSlots(bed, spots.pile, ids.length, body, room, half, headSide), was: pileSlots(bed, spots.pile, previous.length, body, room, half, headSide) }
  const act: Act = {
    pose(id, time, was) {
      if (camps) {
        const c = (was ? camps.was : camps.now).campers.get(id)
        return c ? camperPose(c, time) : STILL
      }
      const slot = was ? piles.was[previous.indexOf(id)] : piles.now[ids.indexOf(id)]
      return slot ? sleeperPose(slot, body) : STILL
    },
  }
  const phases = new Map([...ctx.cast, ...ctx.leavers].map((m) => [m.personId, ctx.rng(`phase:${m.personId}`)() * 6]))
  // Each sleeper's own cuddle (013), drawn once: which touches it adds to the shared sleep.
  const touches = new Map(ctx.cast.map((m) => [m.personId, ctx.rng(`sleep:${m.personId}`)()]))
  const characters = ctx.cast.map((m) => ctx.makeCharacter(m))
  const leavers = ctx.leavers.map((m) => ctx.makeCharacter(m, { leaver: true }))
  const packs = new Map<string, { worn: THREE.Mesh; dropped: THREE.Mesh }>()
  if (before) {
    for (const c of [...characters, ...leavers]) {
      const colour = pick(ctx.rng(`pack:${c.id}`), QUIET_CLOTH)
      const worn = handProp('backpack', colour)
      worn.position.set(0, 0.03, -0.12)
      c.body.add(worn)
      const dropped = handProp('backpack', colour)
      dropped.name = 'ambiance-pack'
      dropped.scale.setScalar(S)
      ctx.root.add(dropped)
      packs.set(c.id, { worn, dropped })
    }
  }
  const tentCount = camps ? Math.max(camps.now.tents.length, camps.was.tents.length) : 0
  const tents = Array.from({ length: tentCount }, (_, k) => {
    const g = new THREE.Group()
    g.name = 'ambiance-tent'
    g.add(domeTent(ctx.rng(`tent:${k}`)))
    ctx.root.add(g)
    return g
  })
  const zs = before ? [] : Array.from({ length: Z_MARKS }, () => mark('z', SAND))
  for (const z of zs) ctx.root.add(z)
  const head = new THREE.Vector3()

  function packsFor(c: Character, p: Pose, toppled: boolean) {
    const pack = packs.get(c.id)
    if (!pack) return
    pack.worn.visible = p.worn || toppled
    pack.dropped.visible = p.visible && p.dropped && !toppled
    const side = c.index % 2 === 0 ? -1 : 1
    pack.dropped.position.set(p.x + side * 0.32, 0.1 * S, p.z - 0.12)
    pack.dropped.rotation.y = side * 0.5
  }

  function poseTents(time: number) {
    if (!camps) return
    const k = ctx.change ? easeInOut(clamp((time - ctx.change.at) / MOVE_S)) : 1
    const u = wrap(time, BEFORE_LOOP)
    tents.forEach((g, j) => {
      const now = camps.now.tents[j]
      const was = camps.was.tents[j]
      const tent = now ?? was
      const spot = now && was ? { x: lerp(was.spot.x, now.spot.x, k), z: lerp(was.spot.z, now.spot.z, k) } : tent.spot
      const presence = now && was ? 1 : now ? k : 1 - k
      const h = tentHeight(u, tent.at) * presence
      g.visible = h > 0.01
      g.position.set(spot.x, 0, spot.z)
      g.scale.set(TENT_SCALE * Math.max(presence, 0.01), TENT_SCALE * Math.max(h, 0.01), TENT_SCALE * Math.max(presence, 0.01))
    })
  }

  function poseZs(time: number) {
    zs.forEach((z, j) => {
      const t = time + j * (Z_PERIOD / Z_MARKS)
      const u = wrap(t, Z_PERIOD) / Z_PERIOD
      const sleeper = characters.length ? characters[(Math.floor(t / Z_PERIOD) * 7 + j * 3) % characters.length] : null
      z.visible = false
      if (!sleeper || !sleeper.root.visible || sleeper.root.rotation.x > -0.9) return
      sleeper.headWorld(head)
      const size = 0.24 * Math.sin(Math.PI * u)
      if (size < 0.02) return
      const zz = head.z + 0.3
      z.visible = true
      z.scale.setScalar(size)
      z.position.set(head.x + 0.2 + 0.25 * u, Math.min(head.y + 0.25 + 0.55 * u, b.ceiling(zz) - size - 0.05), zz)
    })
  }

  function update(time: number, clicks: readonly TimedClick[]) {
    characters.forEach((c) => {
      const phase = phases.get(c.id) ?? 0
      let p = stagePose(act, ctx.change, c.id, time, b, from)
      const sitter = p.sit > 0.9
      // A sleeper sits up only as far as the bars allow (013); one on the legs is already partly up.
      if (!before) {
        const up = p.pitch / (Math.PI / 2)
        p = yawn(c, p, clicks, time, S, clamp((clamp((room - ITEM_ROOM * body - LYING_TOP * body) / ((SIT_TOP - LYING_TOP) * body)) - up) / (1 - up)))
      }
      apply(c, p, time, phase, S)
      if (before) {
        const toppled = p.visible && topple(c, p, clicks, time)
        packsFor(c, p, toppled)
        // The chat by the tents is a quiet moment: a chai cup is sipped (FR-010); a topple flails instead.
        if (!toppled && p.chat > 0.5) c.itemMoment('quiet', time)
      } else sleep(c, p, clicks, time, phase, sitter)
    })
    for (const c of leavers) farewell(c, time)
    poseTents(time)
    poseZs(time)
  }

  /** A sleeper breathes and cuddles (an arm over the one in front, an arm over the head, a bent leg); a leg kicks in a dream; a sitter dozes behind. */
  function sleep(c: Character, p: Pose, clicks: readonly TimedClick[], time: number, phase: number, sitter: boolean) {
    const stretch = reaction(clicks, c.id, time, YAWN_S, yawnCurve)
    if (stretch > 0) {
      // Up on the legs or sitting, arms stretch out, not up: raised arms would reach the bars.
      if (sitter || p.pitch > 0.05) c.armsOut(0.9 * stretch)
      else c.armsUp(0.95 * stretch)
      if (!sitter) c.head.rotation.x = -0.35 * stretch
      c.squash(-0.08 * stretch)
      return
    }
    const touch = touches.get(c.id) ?? 0
    if (sitter) {
      c.eyesClosed()
      // A sitter dozes behind the spoons, bent over them, head nodding, tilted onto its neighbour (013).
      c.squash(0.03 * Math.sin(time * 1.7 + phase))
      // A light doze: dropped further, the head would show its hair, not its face.
      c.head.rotation.x += 0.25
      c.lean(0.2)
      c.tilt(-Math.sign(p.yaw) * 0.3)
      ;(touch < 0.5 ? c.armL : c.armR).rotation.x = -0.9
      return
    }
    if (p.lie < 0.9) return
    c.eyesClosed()
    c.squash(0.04 * Math.sin(time * 1.7 + phase))
    // Spoons: the arm on the camera side goes over the one lying in front (whichever way the heads point).
    const inFront = p.yaw > 0 ? 'L' : 'R'
    if (touch < 0.75) {
      if (inFront === 'L') c.armL.rotation.z = -1.35
      else c.armR.rotation.z = 1.35
    }
    const other = inFront === 'L' ? 'R' : 'L'
    if (touch >= 0.75 || phase > 4) c.armsUp(0.85, other)
    // No head tilt lying: a hat would swing onto the next face of the staircase.
    if (touch > 0.4) c.legR.rotation.x -= 0.6
    const dream = bump(0, 0.6, wrap(time + phase * 2, 9))
    c.legL.rotation.x -= 0.5 * dream
  }

  /** A leaver gets up from where it was (sitting or asleep), then waves and walks off (the kit's goodbye). */
  function farewell(c: Character, time: number) {
    const change = ctx.change
    if (!change) return
    const was = act.pose(c.id, change.at, true)
    goodbye(c, { x: was.x, z: was.z }, time, change, b, { waveS: GET_UP_S + 0.3 })
    const k = 1 - easeInOut(seg(0, GET_UP_S, time - change.at))
    if (k > 0) {
      c.face(lerpAngle(c.root.rotation.y, was.yaw, k))
      bend(c, { ...STILL, sit: was.sit * k, lie: was.lie * k, y: was.y * k, pitch: was.pitch }, S)
    }
    if (!was.visible) c.root.visible = false
    const pack = packs.get(c.id)
    if (pack) {
      pack.worn.visible = true
      pack.dropped.visible = false
    }
  }

  return { characters, update }
}
