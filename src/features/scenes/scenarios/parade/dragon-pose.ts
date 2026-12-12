// La parade, posing the dragon (spike scenarios/parade.ts updateDragon, drawDragon and foldOld): the
// carriers on the path of dragon.ts with their wave, trip, snack and bite; then the poles, fabric
// links, joints, head and tail from their hands; and a dragon nobody carries any more folding away.
import * as THREE from 'three'
import { clamp, easeInOut, lerp, smoothstep, TAU, type TimedClick } from '@/domain/motion'
import { changeProgress } from '@/domain/scene-people'
import { STRIDE } from '@/features/scenes/engine/kit'
import type { Bounds, Side } from '@/features/scenes/engine/scenario'
import { handPoint, showMark, type IndexedClick, type Place } from './common'
import { carrierPlace, carrierS, dropAt, headAt, SPEED, tripAt, tripWeight, type Loop } from './dragon'
import { clicksBefore, grow, placeAt, settle, WALK_S, type Group } from './group'
import { FABRIC_R, HEAD_SCALE } from './props'
import type { Dragon, LiveDragon, ParadeState } from './state'

/** Height of the travelling wave along the pole tops. */
const AMP = 0.13
/** Pole radius and the drop of a pole that is let go or pulled up into the fabric. */
const POLE_R = 0.022
const UP = new THREE.Vector3(0, 1, 0)
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
const m4 = new THREE.Matrix4()
const q = new THREE.Quaternion()
const sc = new THREE.Vector3()
const mid = new THREE.Vector3()
const dir = new THREE.Vector3()
const v = new THREE.Vector3()
const w = new THREE.Vector3()

/** Pole-top height of a dragon on `loop`: its head and the wave stay under the bars. */
export function dragonHeight(b: Bounds, loop: Loop): number {
  return Math.min(1.98, b.ceiling(loop.zc - loop.r * 1.1 - loop.weave) - AMP - 0.24 * HEAD_SCALE - 0.05)
}

/** A cylinder instance from a to z of radius r (hidden when too short or thin). */
function setTube(mesh: THREE.InstancedMesh, k: number, a: THREE.Vector3, z: THREE.Vector3, r: number) {
  dir.subVectors(z, a)
  const len = dir.length()
  if (len < 1e-4 || r <= 0) return mesh.setMatrixAt(k, ZERO)
  mid.addVectors(a, z).multiplyScalar(0.5)
  q.setFromUnitVectors(UP, dir.normalize())
  mesh.setMatrixAt(k, m4.compose(mid, q, sc.set(r, len, r)))
}

/** Pole hand of carrier i: they alternate so the poles do not all stand on one side. */
const poleSide = (i: number): Side => (i % 2 === 0 ? 'L' : 'R')
const freeSide = (i: number): Side => (i % 2 === 0 ? 'R' : 'L')

function tipOf(b: Bounds, H: number, p: Place, i: number, s: number, t: number, out: THREE.Vector3) {
  handPoint(out, p.x, 0, p.z, p.face, poleSide(i), 0.95, b.characterScale)
  out.y = H + AMP * Math.sin((TAU * s) / 2.4 - 2.6 * t)
  return out
}

/** Snack stop (3-5): how far the head dips into the stall (0..1) and the seconds into the stop. */
function snackOf(loop: Loop, time: number) {
  const h = headAt(loop, time)
  if (h.snack < 0) return { dip: 0, tau: -1 }
  const tau = h.snack
  return { dip: smoothstep(0.25, 0.7, tau) * (1 - smoothstep(0.9, 1.3, tau)), tau }
}

interface DragonPose {
  places: Place[]
  ss: number[]
  snack: { dip: number; tau: number }
  bite: boolean
}

export function poseCarriers(state: ParadeState, dragon: LiveDragon, time: number, clicks: readonly IndexedClick[], all: readonly TimedClick[]): DragonPose {
  const { b, g, characters, marks } = state
  const { loop } = dragon
  const n = characters.length
  const h = headAt(loop, time)
  const snack = snackOf(loop, time)
  const bite = loop.chase && loop.zig === 0
  const places: Place[] = []
  const ss: number[] = []
  characters.forEach((c, i) => {
    const cp = carrierPlace(loop, b, n, i, time, clicks)
    const p = settle(g, i, cp, time, all)
    places.push(p)
    ss.push(cp.s)
    c.place(p.x, p.z).face(p.face)
    const wave = (TAU * cp.s) / 2.4 - 2.6 * time
    if (p.moving) c.walk(p.stride, p.amount)
    else {
      const speed = (cp.s - carrierS(loop, n, i, time - 0.08, clicks)) / 0.08
      c.walk(cp.s * STRIDE, clamp(Math.abs(speed) / SPEED, 0, 1.3))
    }
    c.root.position.y += 0.035 * (1 + Math.sin(wave))
    c.armL.rotation.x = 0
    c.armR.rotation.x = 0
    const side = poleSide(i)
    const free = freeSide(i)
    // The pole is a world instance: the outfit pass is told its hand (a totem goes to the free one).
    c.armsUp(0.95, side).armsUp(0.5, free).busyHands(side)
    // The head carrier leans in while the head dips into the stall.
    if (i === 0 && snack.dip > 0) c.lean(0.3 * snack.dip).armsUp(0.95 - 0.3 * snack.dip, side)
    const trip = tripWeight(i, time, clicks)
    if (trip > 0) {
      c.lean(0.6 * trip).squash(0.1 * trip)
      c.armsUp(0.5 + trip * 0.4 * Math.sin(time * 13), free)
    }
    if (loop.zig > 0 && h.knot > 0) c.head.rotation.y = h.knot * 0.9 * Math.sin(time * 3.2 + i * 1.7)
  })
  // Snack: the others watch the head munch.
  if (snack.tau > 0.4 && snack.tau < 2.7) characters.forEach((c, i) => i > 0 && c.lookAt(places[0].x, places[0].z))
  // The bite: the tail carrier jumps ('!') and looks back at the head; the others stare at it.
  if (bite && (h.step === 2 || (h.step === 1 && h.u > 0.9))) {
    const tc = characters[n - 1]
    const u = h.step === 2 ? h.u : 0
    tc.hop(clamp(u / 0.4), 0.45).armsUp(0.95, freeSide(n - 1))
    tc.lookAt(places[0].x, places[0].z)
    if (h.step === 2 && u < 0.85) showMark(marks.bang2, b, tc.headWorld(v), 0.75, 0.38)
    // The jolt runs down the dragon from the head: each carrier hops in turn, then stares at the tail.
    characters.forEach((c, i) => {
      if (i === n - 1) return
      c.hop(clamp((u - 0.25 - (0.35 * i) / n) / 0.25), 0.2)
      if (i > 0) c.lookAt(places[n - 1].x, places[n - 1].z)
    })
  }
  if (bite && h.step === 3 && h.u < 0.5) showMark(marks.huh, b, characters[Math.floor(n / 2)].headWorld(v), 0.5, 0.3)
  // Marks: '!' over the latest tripping carrier, '?' over two carriers while the zigzag bunches.
  const last = clicks.findLast((c) => c.index < n && c.time <= time)
  if (last) {
    const trip = tripAt(last.index, time, clicks)
    if (trip !== null && trip < 0.8) showMark(marks.bang, b, characters[last.index].headWorld(v), 0.72, 0.34)
  }
  if (loop.zig > 0 && (h.step === 2 || (h.step === 1 && h.u > 0.6))) {
    showMark(marks.huh, b, characters[Math.floor(n / 3)].headWorld(v), 0.5, 0.3)
    showMark(marks.huh2, b, characters[Math.floor((2 * n) / 3)].headWorld(v), 0.5, 0.3)
  }
  return { places, ss, snack, bite: bite && h.step === 2 }
}

/** Where a leaver's pole was (old place at the change, clicks included). */
function oldTip(g: Group, H: number, was: number, all: readonly TimedClick[]): THREE.Vector3 {
  const tip = new THREE.Vector3()
  if (!g.change || !g.prev) return tip
  const at = g.change.at
  tipOf(g.b, H, placeAt(g.prev, was, at, clicksBefore(g, all)), was, 0, at, tip)
  tip.y = H
  return tip
}

/** Poles, fabric links, joints, head and tail from the carriers' hands (after every overlay). */
export function drawDragon(state: ParadeState, dragon: LiveDragon, time: number, clicks: readonly IndexedClick[], all: readonly TimedClick[], pose: DragonPose) {
  const { b, g, characters } = state
  const { fabric, joints, head, tail, fruit, H } = dragon
  const n = characters.length
  const { places, ss, snack } = pose
  const gr = grow(g, time)
  const r = FABRIC_R * gr
  const tips = places.map((p, i) => {
    const tip = tipOf(b, H, p, i, ss[i], time, new THREE.Vector3())
    tip.y -= 0.35 * tripWeight(i, time, clicks)
    return tip
  })
  // The head dives ahead of its carrier into the stall behind (forward, back and down to the counter).
  if (snack.dip > 0) {
    const f = places[0].face
    tips[0].x += Math.sin(f) * 0.55 * snack.dip
    tips[0].z += (Math.cos(f) * 0.55 - 0.5) * snack.dip
    tips[0].y = lerp(tips[0].y, 1.0, snack.dip)
  }
  const u = changeProgress(g.change, time, WALK_S)
  const uJoin = changeProgress(g.change, time, g.walkFor[n - 1])
  const joining = g.diff.newcomers.includes(n - 1) && uJoin < 1
  // A carrier who left lets go of its pole: the last one's link shrinks and the tail slides forward;
  // anyone else's pole is pulled up into the fabric that now joins its two neighbours.
  const leaver = g.keepOld && state.leavers.length > 0 && u < 1 ? state.leavers[0] : null
  const leftLast = leaver !== null && g.prev !== null && leaver.was === g.prev.n - 1
  // Poles: from just under the holding hand up to the tip.
  characters.forEach((c, i) => {
    c.handWorld(poleSide(i), v)
    v.y -= 0.15
    setTube(fabric, i, v, tips[i], POLE_R * Math.max(gr, 0.3))
  })
  // Links tip to tip; the link in front of a tripping carrier drops its rear end to the ground.
  let tailAt = tips[n - 1]
  for (let i = 0; i < n - 1; i++) {
    let end = tips[i + 1]
    const drop = dropAt(n, i + 1, time, clicks)
    if (drop > 0) {
      dir.subVectors(tips[i + 1], tips[i]).setY(0)
      if (dir.lengthSq() < 1e-6) dir.set(-1, 0, 0)
      w.copy(tips[i]).addScaledVector(dir.normalize(), 0.5).setY(0.12)
      end = end.clone().lerp(w, drop)
    }
    if (joining && i === n - 2) {
      end = tips[i].clone().lerp(tips[i + 1], easeInOut(uJoin))
      tailAt = end
    }
    setTube(fabric, n + i, tips[i], end, r)
  }
  const e = easeInOut(u)
  if (leaver && leftLast) {
    tailAt = oldTip(g, H, leaver.was, all).lerp(tips[n - 1], e)
    setTube(fabric, 2 * n - 1, tips[n - 1], tailAt, r)
    w.copy(tailAt).setY(tailAt.y - 0.9 * (1 - e))
    setTube(fabric, 2 * n, w, tailAt, POLE_R * (1 - e))
  } else if (leaver) {
    // New index of the carrier who walked behind the leaver: the pole hangs from the joining link.
    const j = g.diff.previousIndex.filter((k) => k >= 0 && k < leaver.was).length
    const at = j === 0 ? tips[0].clone() : tips[j - 1].clone().lerp(tips[j], 0.5)
    fabric.setMatrixAt(2 * n - 1, ZERO)
    w.copy(at).setY(at.y - 0.9 * (1 - e))
    setTube(fabric, 2 * n, w, at, POLE_R * (1 - e))
  } else {
    fabric.setMatrixAt(2 * n - 1, ZERO)
    fabric.setMatrixAt(2 * n, ZERO)
  }
  tips.forEach((tip, i) => joints.setMatrixAt(i, m4.makeScale(2.5 * gr, 2.5 * gr, 2.5 * gr).setPosition(tip)))
  joints.setMatrixAt(n, m4.makeScale(2.2 * gr, 2.2 * gr, 2.2 * gr).setPosition(tailAt))
  fabric.instanceMatrix.needsUpdate = true
  joints.instanceMatrix.needsUpdate = true
  // Head ahead of the first tip, facing the way (3/4 to the camera); tail behind the last one.
  const p0 = places[0]
  const munch = snack.tau > 1.2 && snack.tau < 2.7 ? 0.22 * Math.abs(Math.sin((snack.tau - 1.2) * 9)) : 0
  head.position.set(tips[0].x + Math.sin(p0.face) * 0.08, tips[0].y - 0.06 * HEAD_SCALE, tips[0].z + Math.cos(p0.face) * 0.08)
  head.rotation.set(0.75 * snack.dip - munch, p0.face, pose.bite ? 0.22 * Math.sin(time * 17) : Math.sin(time * 3) * 0.08)
  head.scale.setScalar(HEAD_SCALE * gr)
  // The fruit it took: in its mouth from the top of the dip, eaten bite by bite.
  if (fruit) fruit.visible = snack.tau > 0.75 && snack.tau < 2.7
  if (fruit?.visible) {
    head.updateMatrixWorld()
    head.localToWorld(fruit.position.set(0, -0.05, 0.44))
    fruit.scale.setScalar(3 * (1 - 0.75 * smoothstep(1.3, 2.6, snack.tau)))
    head.getWorldPosition(v)
    if (snack.tau > 1.4 && snack.tau < 2.6) showMark(state.marks.heart, b, v, 0.45, 0.26)
  }
  const prev = n >= 2 ? tips[n - 2] : tips[0]
  dir.subVectors(tailAt, prev).setY(0)
  if (dir.lengthSq() < 1e-6) dir.set(-1, 0, 0)
  // Bitten, the tail flaps fast.
  dir.normalize().setY(pose.bite ? 0.35 + 0.35 * Math.sin(time * 15) : 0.1 + 0.2 * Math.sin(time * 4))
  tail.position.copy(tailAt)
  tail.quaternion.setFromUnitVectors(UP, dir.normalize())
  tail.scale.setScalar(gr)
}

/** The old act's props after a change of act: band props shrink on their owners; a dropped dragon falls and folds away. */
export function foldOld(state: ParadeState, time: number, all: readonly TimedClick[]) {
  const { b, g } = state
  const e = grow(g, time)
  for (const { o, s: k } of state.oldBand) {
    o.visible = e < 1
    o.scale.setScalar(k * (1 - e))
  }
  const dropped = state.dropped
  if (!dropped || !g.change || !g.prev) return
  const show = e < 1
  dropped.fabric.visible = dropped.head.visible = dropped.tail.visible = show
  if (!show) return
  foldDragon(dropped, g.prev, b, e, g.change.at, clicksBefore(g, all))
}

/** The old dragon at its old carriers' hands at the change, `e` (0..1) of the way down and folded. */
function foldDragon(dropped: Dragon, prev: Group, b: Bounds, e: number, at: number, old: readonly TimedClick[]) {
  const prevN = prev.n
  const fall = e * e
  const shrink = 1 - smoothstep(0.55, 1, e)
  const places = Array.from({ length: prevN }, (_, i) => placeAt(prev, i, at, old))
  const tips = places.map((p, i) => {
    const tip = handPoint(new THREE.Vector3(), p.x, 0, p.z, p.face, poleSide(i), 0.95, b.characterScale)
    tip.y = lerp(dropped.H, 0.14, fall)
    return tip
  })
  tips.forEach((tip, i) => {
    w.copy(tip).setY(Math.max(0, tip.y - 0.95 * (1 - e)))
    setTube(dropped.fabric, i, w, tip, POLE_R * (1 - e))
    if (i > 0) setTube(dropped.fabric, prevN + i - 1, tips[i - 1], tip, FABRIC_R * shrink)
  })
  dropped.fabric.instanceMatrix.needsUpdate = true
  dropped.head.position.copy(tips[0]).setY(tips[0].y - 0.06 * HEAD_SCALE * shrink)
  dropped.head.rotation.set(0.5 * fall, places[0].face, 0)
  dropped.head.scale.setScalar(HEAD_SCALE * shrink)
  dir.subVectors(tips[prevN - 1], tips[Math.max(0, prevN - 2)]).setY(0)
  if (dir.lengthSq() < 1e-6) dir.set(-1, 0, 0)
  dropped.tail.position.copy(tips[prevN - 1])
  dropped.tail.quaternion.setFromUnitVectors(UP, dir.normalize().setY(0.1).normalize())
  dropped.tail.scale.setScalar(shrink)
}
