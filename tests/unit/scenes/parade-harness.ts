// Harness of the La parade unit test (parade.test.ts): the scenario built as a living stage would
// build it, without the backdrop, plus the casts, changes and checks the test describes share.
import * as THREE from 'three'
import { SCENE_SKIES } from '@/domain/golden-hour'
import type { TimedClick } from '@/domain/motion'
import type { ItemKey } from '@/domain/outfit'
import { PERSON_COLORS } from '@/domain/palette'
import { castMember, peopleChange, type CastMember, type PeopleChange } from '@/domain/scene-people'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { createBackground, type StageSize } from '@/features/scenes/engine/background'
import { makeBounds, SIDE_MARGIN } from '@/features/scenes/engine/bounds'
import { createCharacter, G, mesh, stretch, toon } from '@/features/scenes/engine/characters'
import { dress } from '@/features/scenes/engine/dress'
import { flat } from '@/features/scenes/engine/props'
import { STILL_TIME, type Bounds, type Character, type ScenarioContext, type Side } from '@/features/scenes/engine/scenario'
import { parade } from '@/features/scenes/scenarios/parade'
import { overBars } from './outfit-checks'

const HEIGHT = { height: 150, freeHeight: 95 }
/** A phone one-day cell is about 90 px at the cast minimum; 170 px was the spike's one day. */
export const SIZES: Record<'tiny' | 'narrow' | 'medium' | 'wide' | 'card', StageSize> = {
  tiny: { width: 90, ...HEIGHT },
  narrow: { width: 170, ...HEIGHT },
  medium: { width: 510, ...HEIGHT },
  wide: { width: 1190, ...HEIGHT },
  card: { width: 343, height: 220, freeHeight: 160 },
}

/** Loop lengths of the acts (s): the dragon's chase lap is 13.4 s, the duo's gag 8.05 s. */
export const LOOP = 27

export function castOf(n: number): CastMember[] {
  // More than 12 people: colours repeat (R4), ids never do.
  return Array.from({ length: n }, (_, i) => castMember({ id: `p${i}`, color: PERSON_COLORS[i % PERSON_COLORS.length], name: `P${i}` }))
}

export const ids = (cast: readonly CastMember[]) => cast.map((m) => m.personId)

export interface Direct {
  bounds: Bounds
  root: THREE.Group
  characters: readonly Character[]
  leavers: Character[]
  pose(time: number, clicks?: readonly TimedClick[]): void
}

/**
 * The scenario built as a living stage would build it, without the backdrop (fast enough for 60 Hz
 * sampling). With `item`, everyone (leavers too) wears it and each pose ends with the stage's `dress` pass.
 */
export function direct(cast: readonly CastMember[], size: StageSize, change: PeopleChange | null = null, previous: readonly CastMember[] = [], item: ItemKey | null = null): Direct {
  const background = createBackground(new THREE.Group(), 'circus', SCENE_SKIES.parade)
  const bounds = makeBounds(background.camera, background.fit(size).near, size)
  const root = new THREE.Group()
  const made: Character[] = []
  const leavers: Character[] = []
  const leaving = change ? previous.filter((m) => change.left.includes(m.personId)) : []
  const ctx: ScenarioContext = {
    key: 'parade',
    seed: 'fest-1',
    bounds,
    ambiance: 'during',
    castHere: true,
    rng: (label) => mulberry32(fnv1a(`parade:fest-1:${label}`)),
    toon,
    flat,
    G,
    mesh,
    stretch,
    stillTime: STILL_TIME,
    cast,
    leavers: leaving,
    change,
    root,
    makeCharacter(person, options = {}) {
      const leaver = options.leaver === true
      const index = leaver ? (change?.previous.indexOf(person.personId) ?? -1) : cast.findIndex((m) => m.personId === person.personId)
      const c = createCharacter(person, index, item ? { ...options, outfit: { shirt: person.colour, item, skin: null, hair: null } } : options)
      made.push(c)
      if (leaver) leavers.push(c)
      root.add(c.root)
      return c
    },
  }
  const stage = parade.build(ctx)
  return {
    bounds,
    root,
    characters: stage.characters,
    leavers,
    pose(time, clicks = []) {
      for (const c of made) c.rest()
      stage.update(
        time,
        clicks.filter((c) => c.time <= time),
      )
      root.updateMatrixWorld(true)
      for (const c of made) dress(c, { time, bounds, water: false })
    },
  }
}

/** Cast of n + 1 where the person at `k` leaves at `at`. */
export function leaving(n: number, k: number, at: number) {
  const previous = castOf(n + 1)
  const cast = previous.filter((_, i) => i !== k)
  return { previous, cast, change: peopleChange(ids(previous), ids(cast), at) }
}

/** Cast of n where the last person joins at `at`. */
export function joining(n: number, at: number) {
  const cast = castOf(n)
  const previous = cast.slice(0, n - 1)
  return { previous, cast, change: peopleChange(ids(previous), ids(cast), at) }
}

export function spots(characters: readonly Character[]) {
  return characters.map((c) => ({ x: c.root.position.x, y: c.root.position.y, z: c.root.position.z, yaw: c.root.rotation.y, visible: c.root.visible }))
}

/** Visible objects named `name` under the scene root. */
export function shown(root: THREE.Object3D, name: string): THREE.Object3D[] {
  const found: THREE.Object3D[] = []
  root.traverse((o) => {
    if (o.name === name && o.visible) found.push(o)
  })
  return found
}

const point = new THREE.Vector3()
const box = new THREE.Box3()
const EDGE_PX = 2

/** Problems of the current pose: feet off stage or off the rows, a head top or a mark in the bars band, NaN. */
export function problems(d: Direct, time: number, tag: string, feet = true): string[] {
  const found: string[] = []
  const b = d.bounds
  d.characters.forEach((c, i) => {
    const { x, z } = c.root.position
    if (!Number.isFinite(x) || !Number.isFinite(z)) found.push(`${tag} t=${time.toFixed(2)} #${i} not a number`)
    if (feet && (x < b.left - 0.05 || x > b.right + 0.05)) found.push(`${tag} t=${time.toFixed(2)} #${i} x ${x.toFixed(2)} off [${b.left.toFixed(2)}, ${b.right.toFixed(2)}]`)
    if (feet && (z < b.back - 0.1 || z > b.front + 0.15)) found.push(`${tag} t=${time.toFixed(2)} #${i} z ${z.toFixed(2)}`)
    found.push(...overBars(c, b, `${tag} t=${time.toFixed(2)} #${i}`))
  })
  for (const name of ['mark-!', 'mark-?', 'mark-heart', 'mark-note', 'dragon-head', 'baton']) {
    for (const o of shown(d.root, name)) {
      o.getWorldPosition(point)
      if (point.y > b.ceiling(point.z) + 0.02) found.push(`${tag} t=${time.toFixed(2)} ${name} at ${point.y.toFixed(2)} over ${b.ceiling(point.z).toFixed(2)}`)
    }
  }
  return found
}

/** Visible all the way up: hidden copies and copies under a hidden character are not drawn. */
function drawn(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (!n.visible) return false
  return true
}

/** A visible scene prop (not an outfit item) in that hand's grip, as `dress` reads it. */
function gripHolds(c: Character, side: Side): boolean {
  const grip = (side === 'L' ? c.armL : c.armR).getObjectByName(`grip-${side}`)
  return grip !== undefined && grip.children.some((prop) => prop.visible && prop.userData.outfit === undefined)
}

/**
 * 007 R28 (4) and (2): no visible hand item in a busy hand, a two-hand item set aside as soon as one
 * hand is busy, and the worn item's box inside the stage's side margins while its wearer stands on it.
 * Leavers are checked too (after the cast in the numbering): a leaving drummer keeps its cymbals.
 */
export function outfitProblems(d: Direct, time: number, tag: string): string[] {
  const found: string[] = []
  const b = d.bounds
  ;[...d.characters, ...d.leavers].forEach((c, i) => {
    const worn = c.wear
    if (!worn || !c.root.visible) return
    const at = `${tag} t=${time.toFixed(2)} #${i} ${worn.key}`
    const busy = { L: c.dressing.L || gripHolds(c, 'L'), R: c.dressing.R || gripHolds(c, 'R') }
    const held = worn.copies.filter((k) => (k.role === 'L' || k.role === 'R') && drawn(k.node))
    for (const k of held) if (busy[k.role as Side]) found.push(`${at} held in busy hand ${k.role}`)
    if (worn.hands === 2 && held.length > 0 && (busy.L || busy.R)) found.push(`${at} two-hand item held with a busy hand`)
    const { x, z } = c.root.position
    if (x < b.left || x > b.right) return
    // The stage's edge, with the 2 px of antialiasing slack the bar-band check leaves (outfit-checks.ts).
    const slack = EDGE_PX / (b.project(1, 0, z).x - b.project(0, 0, z).x)
    for (const k of worn.copies) {
      if (!drawn(k.node)) continue
      box.setFromObject(k.node)
      if (box.min.x < b.left - SIDE_MARGIN - slack || box.max.x > b.right + SIDE_MARGIN + slack) found.push(`${at} off stage [${box.min.x.toFixed(2)}, ${box.max.x.toFixed(2)}]`)
    }
  })
  return found
}

/** Horizontal step of every visible cast member between frames 1/60 s apart, over [from, to]. */
export function jumps(d: Direct, from: number, to: number, tag: string, clicks: readonly TimedClick[] = []): string[] {
  const found: string[] = []
  let last: ReturnType<typeof spots> | null = null
  for (let k = 0; from + k / 60 <= to; k++) {
    const t = from + k / 60
    d.pose(t, clicks)
    const now = spots(d.characters)
    if (last) {
      now.forEach((p, i) => {
        const q = last?.[i]
        if (q && p.visible && q.visible && Math.hypot(p.x - q.x, p.z - q.z) > 0.2) found.push(`${tag} #${i} t=${t.toFixed(3)} by ${Math.hypot(p.x - q.x, p.z - q.z).toFixed(2)}`)
      })
    }
    last = now
  }
  return found
}
