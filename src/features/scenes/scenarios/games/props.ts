// La récré, what the characters play with (spike scenarios/games.ts): the frisbee, the limbo pole,
// the bubbles (one instanced draw) and the wand, the ribbon trail, comic marks and the signs of
// rock-paper-scissors over the heads. Built once per stage, posed from a Frame every update.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CORAL, INK, LAGOON, MAGENTA, SUN, WATER_B, WHITE } from '@/domain/golden-hour'
import { arc, clamp, TAU } from '@/domain/motion'
import { frisbee as frisbeeMesh } from '@/features/scenes/engine/hand-props'
import { swarm, type Swarm } from '@/features/scenes/engine/kit'
import { mark, markMaterial, MARKS } from '@/features/scenes/engine/marks'
import type { Bounds, Character, ScenarioContext } from '@/features/scenes/engine/scenario'
import type { End, Frame, MarkKind } from './acts'

/** Most bubbles in flight at once. */
const BUBBLES = 6
const RIBBON_SEGMENTS = 14

function rect(x0: number, y0: number, x1: number, y1: number): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(x0, y0)
  s.lineTo(x1, y0)
  s.lineTo(x1, y1)
  s.lineTo(x0, y1)
  s.closePath()
  return s
}

/** One stroke of the scissors' V. */
function blade(sign: number): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(0, 0.05)
  s.lineTo(sign * 0.12, 0.05)
  s.lineTo(sign * 0.5, 0.95)
  s.lineTo(sign * 0.32, 0.95)
  s.closePath()
  return s
}

function rockShape(): THREE.Shape {
  const s = new THREE.Shape()
  s.absarc(0, 0.5, 0.45, 0, TAU, false)
  return s
}

/** Rock (a round), paper (a square), scissors (a V): hands are 2 px, the sign is the throw. */
const SIGNS = [new THREE.ShapeGeometry(rockShape(), 10), new THREE.ShapeGeometry(rect(-0.4, 0.1, 0.4, 0.9)), new THREE.ShapeGeometry([blade(-1), blade(1)])]
/** Dark outline of each sign (same shape, 1.35 × about its centre), drawn under the white fill. */
const SIGN_OUTLINES = SIGNS.map((g) => g.clone().translate(0, -0.5, 0).scale(1.35, 1.3, 1).translate(0, 0.5, 0))
const HEART_OUTLINE = MARKS.heart.clone().translate(0, -0.5, 0).scale(1.3, 1.3, 1).translate(0, 0.5, 0)

function bare(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.deleteAttribute('uv')
  return g
}

/** Bubble wand: stick and ring, one geometry (chibi local units, origin at the grip). */
const WAND = mergeGeometries([bare(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 5).translate(0, -0.11, 0)), bare(new THREE.TorusGeometry(0.06, 0.014, 5, 14).translate(0, -0.28, 0))]) ?? new THREE.BufferGeometry()

interface Sign {
  g: THREE.Group
  outline: THREE.Mesh
  fill: THREE.Mesh
}

export interface Props {
  bounds: Bounds
  characters: readonly Character[]
  frisbee: THREE.Mesh
  pole: THREE.Mesh
  bubbles: Swarm
  bubbleMaterial: THREE.MeshBasicMaterial
  wand: THREE.Mesh | null
  ribbon: THREE.Mesh
  ribbonPos: Float32Array
  ribbonAttr: THREE.BufferAttribute
  marks: Record<MarkKind, THREE.Mesh[]>
  signs: Sign[]
  stretch: ScenarioContext['stretch']
}

export function createProps(ctx: ScenarioContext, characters: readonly Character[]): Props {
  const { root, bounds } = ctx
  const frisbee = frisbeeMesh(LAGOON)
  frisbee.scale.setScalar(bounds.characterScale * 1.7)
  const pole = ctx.mesh(ctx.G.cyl, ctx.toon(WHITE))
  pole.name = 'games-pole'
  const bubbleMaterial = new THREE.MeshBasicMaterial({ color: WATER_B, transparent: true, opacity: 0.8 })
  const bubbles = swarm(BUBBLES, bubbleMaterial)
  const wand = characters.length === 1 ? characters[0].hold(new THREE.Mesh(WAND, ctx.toon(SUN)), 'R') : null
  const ribbonPos = new Float32Array((RIBBON_SEGMENTS + 1) * 2 * 3)
  const ribbonGeo = new THREE.BufferGeometry()
  const ribbonAttr = new THREE.BufferAttribute(ribbonPos, 3)
  ribbonAttr.setUsage(THREE.DynamicDrawUsage)
  ribbonGeo.setAttribute('position', ribbonAttr)
  const index: number[] = []
  for (let q = 0; q < RIBBON_SEGMENTS; q++) index.push(q * 2, q * 2 + 1, q * 2 + 3, q * 2, q * 2 + 3, q * 2 + 2)
  ribbonGeo.setIndex(index)
  const ribbon = new THREE.Mesh(ribbonGeo, new THREE.MeshBasicMaterial({ color: MAGENTA, side: THREE.DoubleSide }))
  ribbon.name = 'games-ribbon'
  ribbon.frustumCulled = false
  const marks: Record<MarkKind, THREE.Mesh[]> = { '!': [mark('!', WHITE), mark('!', WHITE)], '?': [mark('?', WHITE)], heart: [mark('heart', CORAL)] }
  // The coral heart vanished on the pink sky: a dark outline under it (like the throw signs).
  const heartLine = new THREE.Mesh(HEART_OUTLINE, markMaterial(INK))
  heartLine.renderOrder = 9
  marks.heart[0].add(heartLine)
  const signs = [0, 1].map((): Sign => {
    const outline = new THREE.Mesh(SIGN_OUTLINES[0], markMaterial(INK))
    outline.renderOrder = 10
    const fill = new THREE.Mesh(SIGNS[0], markMaterial(WHITE))
    fill.renderOrder = 11
    const g = new THREE.Group()
    g.name = 'games-sign'
    g.add(outline, fill)
    g.scale.setScalar(0.48)
    return { g, outline, fill }
  })
  root.add(frisbee, pole, bubbles.object, ribbon, ...signs.map((s) => s.g))
  for (const list of Object.values(marks)) {
    for (const mk of list) {
      mk.scale.setScalar(0.42)
      root.add(mk)
    }
  }
  return { bounds, characters, frisbee, pole, bubbles, bubbleMaterial, wand, ribbon, ribbonPos, ribbonAttr, marks, signs, stretch: ctx.stretch }
}

export function disposeProps(P: Props) {
  P.bubbles.dispose()
  P.bubbleMaterial.dispose()
  P.ribbon.geometry.dispose()
  if (P.ribbon.material instanceof THREE.Material) P.ribbon.material.dispose()
}

const v1 = new THREE.Vector3()
const v2 = new THREE.Vector3()
const v3 = new THREE.Vector3()

function resolve(P: Props, e: End, out: THREE.Vector3): THREE.Vector3 {
  if ('i' in e) return P.characters[e.i].handWorld(e.side, out)
  if ('p' in e) return out.set(e.p[0], e.p[1], e.p[2])
  const a = resolve(P, e.from, new THREE.Vector3())
  const b = resolve(P, e.to, new THREE.Vector3())
  return out.lerpVectors(a, b, clamp(e.u))
}

/** Base of a mark over head i; its top (`height` tall) stays under the bars. */
function above(P: Props, i: number, out: THREE.Vector3, lift: number, height = 0.44): THREE.Vector3 {
  P.characters[i].headWorld(out)
  out.y = Math.min(out.y + lift, P.bounds.ceiling(out.z) - height - 0.04)
  return out
}

/** Poses every prop of frame f (characters already posed). */
export function drawProps(P: Props, f: Frame, time: number) {
  P.frisbee.visible = !!f.frisbee
  if (f.frisbee) {
    resolve(P, f.frisbee.a, v1)
    resolve(P, f.frisbee.b, v2)
    arc(P.frisbee.position, v1, v2, f.frisbee.h, f.frisbee.u)
    P.frisbee.rotation.set(f.frisbee.spin ? 0.25 : 0, f.frisbee.spin ? time * 20 : 0, 0)
  }
  // Limbo pole between the holders' hands (a little longer than the gap).
  P.pole.visible = !!f.pole
  if (f.pole) {
    resolve(P, f.pole.a, v1)
    resolve(P, f.pole.b, v2)
    v3.subVectors(v2, v1).normalize().multiplyScalar(0.12)
    v1.sub(v3)
    v2.add(v3)
    P.stretch(P.pole, v1, v2, 0.05)
  }
  P.bubbles.clear()
  f.bubbles?.forEach((b, k) => P.bubbles.set(k, b.x, b.y, b.z, b.s * 2.9))
  if (P.wand) P.wand.visible = !f.ribbon || f.ribbon.r < 0
  P.ribbon.visible = !!f.ribbon
  if (f.ribbon) drawRibbon(P, f.ribbon.i, f.ribbon.r)
  const used: Record<MarkKind, number> = { '!': 0, '?': 0, heart: 0 }
  for (const list of Object.values(P.marks)) for (const mk of list) mk.visible = false
  for (const m of f.marks) {
    const mk = P.marks[m.kind][used[m.kind]++]
    if (!mk) continue
    mk.visible = true
    above(P, m.i, mk.position, 0.45)
  }
  P.signs.forEach((sign, k) => {
    const r = f.rps?.[k]
    sign.g.visible = !!r
    if (!r) return
    sign.fill.geometry = SIGNS[r.kind]
    sign.outline.geometry = SIGN_OUTLINES[r.kind]
    above(P, r.i, sign.g.position, 0.42, 0.6)
  })
}

/** Tip of the ribbon at its time t (before 0: hanging down). Writes into `out`. */
function ribbonTip(t: number, out: THREE.Vector3): THREE.Vector3 {
  const th = Math.max(0, t) * TAU * 1.25 + Math.PI / 2
  return out.set(0.5 * Math.sin(th), 0.2 * Math.sin(th * 2) - (t < 0 ? -t * 1.2 : 0), 0.3 * Math.cos(th))
}

/** The ribbon: a trail of the hand's past circle. */
function drawRibbon(P: Props, i: number, r: number) {
  P.characters[i].handWorld('R', v1)
  ribbonTip(r, v2)
  for (let q = 0; q <= RIBBON_SEGMENTS; q++) {
    const u = q / RIBBON_SEGMENTS
    ribbonTip(r - u * 0.55, v3).sub(v2)
    const x = v1.x + v3.x * 1.4
    const y = Math.max(0.05, v1.y + v3.y - u * 0.25)
    const z = v1.z + v3.z
    const w = 0.05 * (1 - u * 0.6)
    P.ribbonPos.set([x, y + w, z, x, y - w, z], q * 6)
  }
  P.ribbonAttr.needsUpdate = true
}
