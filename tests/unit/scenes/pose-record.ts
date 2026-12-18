// 020 R3: the pose record, a refactor guard run on demand (`npm run poses`, not `npm run test`). Each of
// the seven scenes is played on a living stage (no renderer) at 170, 510 and 1190 px for casts 1, 2, 5, 8
// and the three ambiances (and once with the multi-draw batch), through settle, the loop, a click, a
// walk-in and a goodbye. Character poses, instance buffers, the live graph and the still decor are
// rounded to 1e-4 and compared exactly with baseline/poses.json (`npm run poses -- --write` writes it).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { afterAll, expect, test } from 'vitest'
import type { Ambiance } from '@/domain/ambiance'
import type { StageSize } from '@/features/scenes/engine/background'
import { createLivingStage, type LivingStage } from '@/features/scenes/engine/living-stage'
import type { Scenario } from '@/features/scenes/engine/scenario'
import { camp } from '@/features/scenes/scenarios/camp'
import { danceCircle } from '@/features/scenes/scenarios/dance-circle'
import { games } from '@/features/scenes/scenarios/games'
import { livingFestival } from '@/features/scenes/scenarios/living-festival'
import { parade } from '@/features/scenes/scenarios/parade'
import { spinJam } from '@/features/scenes/scenarios/spin-jam'
import { swim } from '@/features/scenes/scenarios/swim'
import { castOf, SIZES } from './swim-harness'

const FILE = path.resolve(import.meta.dirname, '../../../specs/020-codebase-tidy-up/baseline/poses.json')
// The scenes of SCENARIOS in scene-engine.ts, without the portrait (the people-screen preview, not a stage).
const SCENES: readonly Scenario[] = [camp, danceCircle, games, livingFestival, parade, spinJam, swim]
const CASTS = [1, 2, 5, 8]
const AMBIANCES: readonly Ambiance[] = ['before', 'during', 'after']
const CLICK_AT = 12
const JOIN_AT = 20
const LEAVE_AT = 40
/** Settle, the loop, a click reaction, a walk-in, a goodbye and after it (510 px). */
const TIMES = [1, 6, 12.6, 14, 21.5, 40.8, 42.5, 47]
/** The loop, the click, the walk-in and the goodbye: the narrow and wide stages (record size). */
const SHORT_TIMES = [6, 12.6, 21.5, 40.8]
/** Width classes the scenes branch on (rows, one-day lake, conga length): narrow, medium, wide. */
const WIDTHS: readonly [StageSize, readonly number[]][] = [
  [SIZES.narrow, SHORT_TIMES],
  [SIZES.medium, TIMES],
  [SIZES.wide, SHORT_TIMES],
]
/** Cast size played a second time with the multi-draw batch (510 px). */
const MULTI_CAST = 5
const PARTS = ['body', 'head', 'armL', 'armR', 'legL', 'legR'] as const

type Numbers = number[]
type Sample = Record<string, Record<string, Numbers | string> | Numbers>
type Rendered = THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>

/** Rounded to 1e-4, -0 as 0: the same pose always prints the same digits. */
function r(v: number): number {
  const n = Math.round(v * 1e4) / 1e4
  return n === 0 ? 0 : n
}

/** FNV-1a step over one value rounded to 1e-4 (or a string's char codes). */
function mix(h: number, v: number | string): number {
  if (typeof v === 'string') {
    for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v.charCodeAt(i), 16777619) >>> 0
    return h
  }
  return Math.imul(h ^ (Math.round(v * 1e4) | 0), 16777619) >>> 0
}

function digest(values: ArrayLike<number>, h = 2166136261): number {
  for (let i = 0; i < values.length; i++) h = mix(h, values[i])
  return h
}

/** Local position, Euler rotation (the node's own order; a character root: YXZ) and scale, rounded. */
function local(o: THREE.Object3D): Numbers {
  return [...o.position.toArray(), o.rotation.x, o.rotation.y, o.rotation.z, ...o.scale.toArray()].map(r)
}

/** Root: world position, local rotation and scale, visibility; then each limb group (chibi structure). */
function character(root: THREE.Object3D): Record<string, Numbers> {
  const [body, legL, legR] = root.children
  const [, head, armL, armR] = body.children
  const parts: Record<(typeof PARTS)[number], THREE.Object3D> = { body, head, armL, armR, legL, legR }
  const world = root.getWorldPosition(new THREE.Vector3())
  const out: Record<string, Numbers> = { root: [...world.toArray().map(r), ...local(root).slice(3), root.visible ? 1 : 0] }
  for (const name of PARTS) out[name] = local(parts[name])
  return out
}

/** Meshes and instanced meshes in the stage graph; triangles drawn (visible, on the camera's layers). */
function counts(view: LivingStage): Numbers {
  let meshes = 0
  let instanced = 0
  let triangles = 0
  for (const root of [view.still, view.live]) {
    root.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) instanced++
      else if ((o as THREE.Mesh).isMesh) meshes++
    })
    root.traverseVisible((o) => {
      const m = o as THREE.InstancedMesh
      if (!m.isMesh || !o.layers.test(view.camera.layers)) return
      const g = m.geometry
      const tris = (g.index ? g.index.count : g.attributes.position.count) / 3
      triangles += tris * (m.isInstancedMesh ? m.count : 1)
    })
  }
  return [meshes, instanced, triangles]
}

/** Every node under `root` with its path (`index:name` from `root` down): stable while the graph is built the same way. */
function walk(root: THREE.Object3D, visit: (o: THREE.Object3D, at: string) => void, at = '') {
  root.children.forEach((child, i) => {
    const here = `${at}/${i}:${child.name}`
    visit(child, here)
    walk(child, visit, here)
  })
}

/** Digest of `o` and everything under it: name, visibility, transform (and each mesh's look, below). */
function subtree(o: THREE.Object3D): string {
  let h = digest(local(o), mix(2166136261, `${o.name}:${o.visible ? 1 : 0}`))
  walk(o, (child) => {
    h = digest(local(child), mix(h, `${child.name}:${child.visible ? 1 : 0}`))
    if ((child as THREE.Mesh).isMesh) h = mix(h, look(child as Rendered))
  })
  return h.toString(16)
}

// Geometry digests by attribute and version: merged decor is large and changes only on a rebuild.
const attributeDigests = new WeakMap<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, [number, number]>()

function attributeDigest(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined): number {
  if (!attribute) return 0
  const version = (attribute as THREE.BufferAttribute).version ?? 0
  const known = attributeDigests.get(attribute)
  if (known && known[0] === version) return known[1]
  const values: number[] = []
  for (let i = 0; i < attribute.count; i++) for (let k = 0; k < attribute.itemSize; k++) values.push(attribute.getComponent(i, k))
  const h = digest(values)
  attributeDigests.set(attribute, [version, h])
  return h
}

/** A mesh's look: geometry positions and vertex colours, material type and colour. */
function look(m: Rendered): string {
  const materials = Array.isArray(m.material) ? m.material : [m.material]
  const colours = materials.map((mat) => `${mat.type}:${(mat as THREE.MeshBasicMaterial).color?.getHexString() ?? '-'}`)
  return `${attributeDigest(m.geometry.attributes.position).toString(16)}:${attributeDigest(m.geometry.attributes.color).toString(16)}:${colours.join(',')}`
}

/** Per top-level child of `root`: a reorder of add() calls shows as moved keys, a real change as a new digest. */
function parts(root: THREE.Object3D): Record<string, string> {
  return Object.fromEntries(root.children.map((child, i) => [`${i}:${child.name}`, subtree(child)]))
}

/** What the GPU draws for the cast: each instanced mesh's matrices and colours, each batch's instances. */
function instances(view: LivingStage): Record<string, string> {
  const out: Record<string, string> = {}
  const matrix = new THREE.Matrix4()
  const colour = new THREE.Vector4()
  walk(view.live, (o, at) => {
    const instanced = o as THREE.InstancedMesh
    const batch = o as THREE.BatchedMesh
    if (instanced.isInstancedMesh) {
      const h = digest(instanced.instanceMatrix.array.subarray(0, instanced.count * 16), mix(2166136261, instanced.count))
      out[at] = digest(instanced.instanceColor?.array.subarray(0, instanced.count * 3) ?? [], h).toString(16)
    } else if (batch.isBatchedMesh) {
      let h = mix(2166136261, batch.instanceCount)
      for (let i = 0; i < batch.instanceCount; i++) {
        h = mix(h, batch.getVisibleAt(i) ? 1 : 0)
        h = digest(batch.getMatrixAt(i, matrix).elements, h)
        h = digest(batch.getColorAt(i, colour).toArray(), h)
      }
      out[at] = h.toString(16)
    }
  })
  return out
}

/** Every still mesh (background, merged backdrop, frozen accents) by path: its look and world placement. */
function stillMeshes(view: LivingStage): Record<string, string> {
  const out: Record<string, string> = {}
  view.still.updateMatrixWorld()
  walk(view.still, (o, at) => {
    if ((o as THREE.Mesh).isMesh) out[at] = digest(o.matrixWorld.elements, mix(2166136261, `${look(o as Rendered)}:${o.visible ? 1 : 0}`)).toString(16)
  })
  return out
}

function sample(view: LivingStage): Sample {
  const out: Sample = { counts: counts(view), live: parts(view.live), still: parts(view.still), instances: instances(view) }
  for (const c of view.characters) out[c.id] = character(c.root)
  let k = 0
  view.live.traverse((o) => {
    if (o.name === 'character' && o.userData.leaver === true) out[`leaver-${k++}`] = character(o)
  })
  return out
}

/** One stage played through `times`: a click on the first person, the last of n + 1 joins then leaves. */
function play(scenario: Scenario, size: StageSize, times: readonly number[], n: number, ambiance: Ambiance, multiDraw: boolean, into: Record<string, Sample>) {
  const view = createLivingStage({ scenario, seed: 'fest-1', ambiance, castHere: true, cast: castOf(n), multiDraw })
  view.layout(size)
  const events: [number, () => void][] = [
    [CLICK_AT, () => view.click('p0', CLICK_AT)],
    [JOIN_AT, () => view.setCast(castOf(n + 1), JOIN_AT)],
    [LEAVE_AT, () => view.setCast(castOf(n), LEAVE_AT)],
  ]
  const at = `${scenario.key}/${size.width}`
  for (const time of times) {
    while (events.length > 0 && events[0][0] <= time) events.shift()?.[1]()
    view.pose(time)
    into[`${at}/${n}/${ambiance}${multiDraw ? '/multi' : ''}/t=${time}`] = sample(view)
    // The decor does not depend on the cast: its meshes in detail once per scene and ambiance, at 510 px
    // (the other widths through the per-child `still` digests of each sample; record size).
    if (n === CASTS[0] && !multiDraw && size === SIZES.medium && time === times[0]) into[`${at}/${ambiance}/still`] = { meshes: stillMeshes(view) }
  }
  view.dispose()
}

/** JSON with sorted keys at every level (arrays keep their order). */
function stable(value: unknown): unknown {
  if (Array.isArray(value) || value === null || typeof value !== 'object') return value
  const o = value as Record<string, unknown>
  return Object.fromEntries(
    Object.keys(o)
      .sort()
      .map((k) => [k, stable(o[k])]),
  )
}

/** Leaf path → printed value. */
function leaves(value: unknown, at: string, out: Map<string, string>): Map<string, string> {
  if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) leaves(v, at ? `${at}.${k}` : k, out)
  } else out.set(at, JSON.stringify(value))
  return out
}

function differences(before: unknown, after: unknown): string[] {
  const a = leaves(before, '', new Map())
  const b = leaves(after, '', new Map())
  const keys = [...new Set([...a.keys(), ...b.keys()])].sort()
  return keys.filter((k) => a.get(k) !== b.get(k)).map((k) => `${k}: ${a.get(k) ?? '(none)'} -> ${b.get(k) ?? '(none)'}`)
}

const written: Record<string, Sample> = {}

/** JSON text of the record: sorted keys, one line per number array (a changed pose is a one-line diff). */
function print(record: Record<string, Sample>): string {
  return `${JSON.stringify(stable(record), null, 1).replace(/\[[^[\]{}"]*\]/g, (a) => a.replace(/\s+/g, ''))}\n`
}

afterAll(() => {
  if (process.env.POSES_WRITE === '1') writeFileSync(FILE, print(written))
})

// Given one scene at three widths, casts 1, 2, 5, 8 and the three ambiances, seed 'fest-1'
// When each is played through settle, loop, click, walk-in and goodbye (and cast 5 with multi-draw)
// Then its part of the record equals baseline/poses.json exactly (or is written there with --write)
test.each(SCENES.map((s) => [s.key, s] as const))('pose record: %s', (key, scenario) => {
  const record: Record<string, Sample> = {}
  for (const [size, times] of WIDTHS) for (const n of CASTS) for (const ambiance of AMBIANCES) play(scenario, size, times, n, ambiance, false, record)
  for (const ambiance of AMBIANCES) play(scenario, SIZES.medium, TIMES, MULTI_CAST, ambiance, true, record)
  if (process.env.POSES_WRITE === '1') return void Object.assign(written, record)
  expect(existsSync(FILE), `${FILE} missing: run npm run poses -- --write on the baseline`).toBe(true)
  const baseline = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, unknown>
  const mine = Object.fromEntries(Object.entries(baseline).filter(([k]) => k.startsWith(`${key}/`)))
  const found = differences(mine, JSON.parse(print(record)))
  if (found.length > 0) throw new Error(`poses: ${found.length} values differ in ${key}\n${found.slice(0, 20).join('\n')}`)
})
