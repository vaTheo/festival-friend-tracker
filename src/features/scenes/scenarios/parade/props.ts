// La parade, what the characters carry (spike scenarios/parade.ts): the belly drum, the rolling drum,
// the baton, the dragon's head and tail and the colours of its poles and fabric links.
import * as THREE from 'three'
import { BUNTING_B, CORAL, INK, LAGOON, SAND, SUN, WHITE } from '@/domain/golden-hour'
import { WOOD } from '@/features/scenes/engine/props'
import type { Character, DecorContext } from '@/features/scenes/engine/scenario'
import { mergeStatic } from '@/features/scenes/engine/static-merge'

/** Radius of the fabric links between the pole tops (world units). */
export const FABRIC_R = 0.13
/** The dragon's head is drawn this much bigger than its modelled size. */
export const HEAD_SCALE = 1.6
/** Second teal of the fabric links (the spike's light teal, shared with the bunting). */
const FABRIC_B = BUNTING_B

/** Belly drum (axis towards the camera) on a character's body; its head faces out. */
export function bellyDrum(ctx: DecorContext, c: Character): THREE.Group {
  const g = new THREE.Group()
  g.position.set(0, 0.12, 0.18)
  const shell = ctx.mesh(ctx.G.cyl, ctx.toon(CORAL))
  shell.rotation.x = Math.PI / 2
  shell.scale.set(0.14, 0.12, 0.14)
  const skin = ctx.mesh(ctx.G.circle, ctx.toon(SAND), 0, 0, 0.062)
  skin.scale.setScalar(0.125)
  g.add(shell, skin)
  // The drum takes the waist: a flamingo ring hides while it is on the belly (007 R13).
  g.userData.slot = 'waist'
  c.body.add(g)
  return g
}

/** World rolling drum: shell, skin and an off-centre patch so the roll shows. Merged: 1-2 draws. */
export function rollingDrum(ctx: DecorContext, parent: THREE.Object3D): { group: THREE.Group; made: THREE.BufferGeometry[] } {
  const S = ctx.bounds.characterScale
  const group = new THREE.Group()
  group.name = 'rolling-drum'
  const shell = ctx.mesh(ctx.G.cyl, ctx.toon(CORAL))
  shell.rotation.x = Math.PI / 2
  shell.scale.set(0.14 * S, 0.12 * S, 0.14 * S)
  const skin = ctx.mesh(ctx.G.circle, ctx.toon(SAND), 0, 0, 0.062 * S)
  skin.scale.setScalar(0.125 * S)
  const patch = ctx.mesh(ctx.G.box, ctx.flat(INK), 0.11, 0.0, 0.062 * S + 0.004)
  patch.scale.set(0.07, 0.07, 0.006)
  group.add(shell, skin, patch)
  const made = mergeStatic(group)
  parent.add(group)
  return { group, made }
}

/** Baton: a yellow stick with white knobs, origin at its middle (held and spun there). */
export function baton(ctx: DecorContext): THREE.Group {
  const group = new THREE.Group()
  group.name = 'baton'
  const m = ctx.mesh(ctx.G.cyl, ctx.toon(SUN))
  m.scale.set(0.034, 0.44, 0.034)
  const knobA = ctx.mesh(ctx.G.ball, ctx.toon(WHITE), 0, 0.23, 0)
  const knobB = ctx.mesh(ctx.G.ball, ctx.toon(WHITE), 0, -0.23, 0)
  knobA.scale.setScalar(1.25)
  knobB.scale.setScalar(1.25)
  group.add(m, knobA, knobB)
  return group
}

function box(ctx: DecorContext, g: THREE.Group, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0) {
  const m = ctx.mesh(ctx.G.box, mat, x, y, z)
  m.scale.set(sx, sy, sz)
  m.rotation.x = rx
  g.add(m)
}

/** Teal head with big eyes, yellow horns, whiskers and spikes; faces +z, merged by the caller. */
export function dragonHead(ctx: DecorContext): THREE.Group {
  const g = new THREE.Group()
  const body = ctx.toon(LAGOON)
  box(ctx, g, body, 0, 0.06, 0.06, 0.28, 0.2, 0.3)
  box(ctx, g, body, 0, 0.03, 0.28, 0.2, 0.11, 0.2)
  box(ctx, g, ctx.toon(CORAL), 0, -0.07, 0.26, 0.18, 0.05, 0.17, 0.3)
  for (const s of [-1, 1]) {
    const eye = ctx.mesh(ctx.G.ball, ctx.flat(WHITE), s * 0.1, 0.15, 0.18)
    eye.scale.setScalar(1.25)
    const pupil = ctx.mesh(ctx.G.ball, ctx.flat(INK), s * 0.105, 0.155, 0.235)
    pupil.scale.setScalar(0.55)
    const horn = ctx.mesh(ctx.G.cone, ctx.toon(SUN), s * 0.09, 0.22, -0.02)
    horn.scale.set(0.03, 0.15, 0.03)
    horn.rotation.x = -0.55
    const whisker = ctx.mesh(ctx.G.cyl, ctx.toon(SUN), s * 0.16, 0.0, 0.33)
    whisker.scale.set(0.008, 0.16, 0.008)
    whisker.rotation.z = s * 1.1
    g.add(eye, pupil, horn, whisker)
  }
  for (let k = 0; k < 3; k++) {
    const spike = ctx.mesh(ctx.G.cone, ctx.toon(SUN), 0, 0.15 - k * 0.02, -0.06 - k * 0.07)
    spike.scale.set(0.03, 0.09, 0.03)
    spike.rotation.x = -0.9
    g.add(spike)
  }
  g.rotation.order = 'YXZ'
  return g
}

/** Pointed tail with a yellow tuft, along +y (aimed with a quaternion). */
export function dragonTail(ctx: DecorContext): THREE.Group {
  const g = new THREE.Group()
  const cone = ctx.mesh(ctx.G.cone, ctx.toon(LAGOON), 0, 0.17, 0)
  cone.scale.set(FABRIC_R * 0.9, 0.34, FABRIC_R * 0.9)
  const tuft = ctx.mesh(ctx.G.ball, ctx.toon(SUN), 0, 0.35, 0)
  tuft.scale.set(1.2, 1.8, 1.2)
  g.add(cone, tuft)
  return g
}

/**
 * Poles and fabric links of a dragon of `poles` carriers in ONE instanced draw: `2 poles + 1`
 * instances, poles first (and the spare last one, the pole a leaver lets go), then the links in two teals.
 */
export function fabricMesh(ctx: DecorContext, poles: number): THREE.InstancedMesh {
  const count = 2 * poles + 1
  const mesh = new THREE.InstancedMesh(ctx.G.cyl, ctx.toon(WHITE), count)
  const c = new THREE.Color()
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0)
  for (let i = 0; i < count; i++) {
    mesh.setColorAt(i, c.set(i < poles || i === 2 * poles ? WOOD : (i - poles) % 2 === 0 ? LAGOON : FABRIC_B))
    // Hidden until posed: an instance never set would draw a unit cylinder at the origin.
    mesh.setMatrixAt(i, hidden)
  }
  mesh.frustumCulled = false
  return mesh
}
