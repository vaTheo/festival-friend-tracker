// 020 R3: the pose record, a refactor guard run on demand (`npm run poses`, not `npm run test`). Each of
// the seven scenes is played on a living stage (no renderer) for casts 1, 2, 5, 8 and the three
// ambiances, through settle, the loop, a click, a walk-in and a goodbye; every character's pose and the
// stage's drawn counts are rounded to 1e-4 and compared exactly with baseline/poses.json
// (`npm run poses -- --write` writes it). A changed easing or timing changes the record.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { expect, test } from 'vitest'
import type { Ambiance } from '@/domain/ambiance'
import { fnv1a } from '@/domain/seed'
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
/** Settle, the loop, a click reaction, a walk-in, a goodbye and after it. */
const TIMES = [1, 6, 12.6, 14, 21.5, 40.8, 42.5, 47]
const PARTS = ['body', 'head', 'armL', 'armR', 'legL', 'legR'] as const

type Numbers = number[]
type Sample = Record<string, Record<string, Numbers> | Numbers | string>

/** Rounded to 1e-4, -0 as 0: the same pose always prints the same digits. */
function r(v: number): number {
  const n = Math.round(v * 1e4) / 1e4
  return n === 0 ? 0 : n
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

/** Digest of every live node's transform and visibility: props, held and worn items, accents. */
function graph(view: LivingStage): string {
  const lines: string[] = []
  view.live.traverse((o) => lines.push(`${o.name}:${o.visible ? 1 : 0}:${local(o).join(',')}`))
  return fnv1a(lines.join('\n')).toString(16)
}

function sample(view: LivingStage): Sample {
  const out: Sample = { counts: counts(view), graph: graph(view) }
  for (const c of view.characters) out[c.id] = character(c.root)
  let k = 0
  view.live.traverse((o) => {
    if (o.name === 'character' && o.userData.leaver === true) out[`leaver-${k++}`] = character(o)
  })
  return out
}

/** One stage played through TIMES: a click on the first person, the last of n + 1 joins then leaves. */
function play(scenario: Scenario, n: number, ambiance: Ambiance, into: Record<string, Sample>) {
  const view = createLivingStage({ scenario, seed: 'fest-1', ambiance, castHere: true, cast: castOf(n) })
  view.layout(SIZES.medium)
  const events: [number, () => void][] = [
    [CLICK_AT, () => view.click('p0', CLICK_AT)],
    [JOIN_AT, () => view.setCast(castOf(n + 1), JOIN_AT)],
    [LEAVE_AT, () => view.setCast(castOf(n), LEAVE_AT)],
  ]
  for (const time of TIMES) {
    while (events.length > 0 && events[0][0] <= time) events.shift()?.[1]()
    view.pose(time)
    into[`${scenario.key}/${n}/${ambiance}/t=${time}`] = sample(view)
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

// Given the seven scenes, casts 1, 2, 5, 8 and the three ambiances on a 510 px stage, seed 'fest-1'
// When each is played through settle, loop, click, walk-in and goodbye
// Then the record equals baseline/poses.json exactly (or is written there with --write)
test('pose record', () => {
  const record: Record<string, Sample> = {}
  for (const scenario of SCENES) for (const n of CASTS) for (const ambiance of AMBIANCES) play(scenario, n, ambiance, record)
  // One line per number array: a changed pose is a one-line diff.
  const text = `${JSON.stringify(stable(record), null, 1).replace(/\[[^[\]{}"]*\]/g, (a) => a.replace(/\s+/g, ''))}\n`
  if (process.env.POSES_WRITE === '1') return writeFileSync(FILE, text)
  expect(existsSync(FILE), `${FILE} missing: run npm run poses -- --write on the baseline`).toBe(true)
  const found = differences(JSON.parse(readFileSync(FILE, 'utf8')), JSON.parse(text))
  if (found.length > 0) throw new Error(`poses: ${found.length} values differ\n${found.slice(0, 20).join('\n')}`)
})
