// Material order record, run with the pose record (`npm run poses`, not `npm run test`). three sorts
// opaque draws by material id and breaks transparent depth ties with it, so a module split or an
// import reorder that changes which material is created first changes the picture. This loads the
// scene engine as the app does and compares the materials created at load, in id order, with
// baseline/material-order.json (`npm run poses -- --write` writes it).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { expect, test } from 'vitest'

const FILE = path.resolve(import.meta.dirname, '../../../specs/020-codebase-tidy-up/baseline/material-order.json')

type Colored = THREE.Material & { color?: THREE.Color }

/** The first `src/` file on the stack, relative to `src/`, without line numbers (comments must not move it). */
function creatingFile(stack: string | undefined): string {
  return /\/src\/([^:)\s]+):\d+:\d+/.exec(stack ?? '')?.[1] ?? '?'
}

/** One line per material: id, creating file, type, colour and what moves it between the opaque and transparent lists. */
function describeMaterial(id: number, file: string, m: Colored): string {
  return `${id} ${file} ${m.type} ${m.color ? m.color.getHexString() : '-'} transparent=${m.transparent} opacity=${m.opacity} vertexColors=${m.vertexColors}`
}

/** Materials created while `load` runs: three numbers each one through `Object.defineProperty(this, 'id')`. */
async function materialsCreatedBy(load: () => Promise<unknown>): Promise<string[]> {
  const made: [number, string, Colored][] = []
  const define = Object.defineProperty
  Object.defineProperty = function <T>(o: T, p: PropertyKey, d: PropertyDescriptor & ThisType<unknown>): T {
    if (p === 'id' && o instanceof THREE.Material) made.push([d.value as number, creatingFile(new Error().stack), o])
    return define(o, p, d)
  }
  try {
    await load()
  } finally {
    Object.defineProperty = define
  }
  // Read after the load: type and colour are set after the id in each constructor.
  return made.map(([id, file, m]) => describeMaterial(id, file, m))
}

// Given the scene engine module, loaded the way the overlay's dynamic import loads it
// When the materials created at module evaluation are listed in creation order
// Then the list equals baseline/material-order.json (or is written there with --write)
test('material order: scene engine load', async () => {
  const order = await materialsCreatedBy(() => import('@/features/scenes/engine/scene-engine'))
  expect(order.length).toBeGreaterThan(0)
  if (process.env.POSES_WRITE === '1') return void writeFileSync(FILE, JSON.stringify(order, null, 1) + '\n')
  expect(existsSync(FILE), `${FILE} missing: run npm run poses -- --write on the baseline`).toBe(true)
  expect(order).toEqual(JSON.parse(readFileSync(FILE, 'utf8')))
})
