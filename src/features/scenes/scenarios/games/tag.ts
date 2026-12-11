// La récré, three to five friends: scripted chat perché (spike scenarios/games.ts). Each leg of
// 2.7 s, "it" (a white "!") stamps, then chases one friend along a curve with a dodge; the tag lands
// at the end and the tagged one is "it" next. Meanwhile the others run to new spots, and about half
// of them, taking turns, jump on a free mushroom near them (safe) and taunt "it" from up there.
import { angleTo, clamp, easeInOut, lerp, seg, wrap, yawTo, type Spot } from '@/domain/motion'
import type { Rng } from '@/domain/seed'
import { camSide } from '@/features/scenes/engine/scenario'
import { perchAct, type Act, type Frame, type Plan } from './acts'
import { shroomFoot, Z_BACK, Z_FRONT, type Layout } from './layout'

/** Seconds of one leg of the chase. */
export const TAG_LEG = 2.7
/** How far a friend keeps from "it" at the tag. */
const TAG_GAP = 0.62

interface Tag {
  L: Layout
  n: number
  /** Order of "it": perm[k] chases perm[k + 1] in leg k. */
  perm: number[]
  /** spots[k][i]: where friend i stands at the start of leg k. */
  spots: Spot[][]
  offsets: number[]
  /** perchOf[k][i]: the mushroom friend i jumps on during leg k (-1: none). */
  perchOf: number[][]
}

/** 3-5 people: scripted tag. Leg k: "it" chases one target along fixed curves; the tag lands at the end. */
export function tagPlan(L: Layout, n: number, rng: Rng): Plan {
  const perm = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[perm[i], perm[j]] = [perm[j], perm[i]]
  }
  const xa = L.x0 + Math.min(0.3, L.hw / 3)
  const xb = L.x1 - Math.min(0.3, L.hw / 3)
  // Spots at each leg boundary: spread, each a short run from the previous one.
  const spots: Spot[][] = []
  for (let b = 0; b < n; b++) {
    const row: Spot[] = []
    for (let i = 0; i < n; i++) {
      let best: Spot = { x: 0, z: 0 }
      let bestD = -1
      for (let tries = 0; tries < 24; tries++) {
        const prev = b === 0 ? { x: lerp(xa, xb, (i + 0.5) / n), z: i % 2 ? -0.5 : 0.35 } : spots[b - 1][i]
        const cand = { x: clamp(prev.x + (rng() * 2 - 1) * 2.4, xa, xb), z: clamp(prev.z + (rng() * 2 - 1) * 0.9, Z_BACK, Z_FRONT - 0.1) }
        const dmin = row.reduce((m, o) => Math.min(m, Math.hypot(o.x - cand.x, (o.z - cand.z) * 0.8)), 9)
        if (dmin > bestD) {
          best = cand
          bestD = dmin
        }
        if (dmin > 1.0) break
      }
      row.push(best)
    }
    spots.push(row)
  }
  // The chaser of leg k ends next to its target: tag distance.
  const offsets: number[] = []
  for (let k = 0; k < n; k++) {
    const I = perm[k]
    const J = perm[(k + 1) % n]
    const b = (k + 1) % n
    let o = spots[k][I].x < spots[b][J].x ? -TAG_GAP : TAG_GAP
    if (spots[b][J].x + o < xa || spots[b][J].x + o > xb) o = -o
    offsets.push(o)
    spots[b][I] = { x: clamp(spots[b][J].x + o, L.x0, L.x1), z: spots[b][J].z + 0.05 }
  }
  // Chat perché: on every other leg a bystander runs to a free mushroom and stands on it (safe),
  // taunting "it"; its spot at the end of that leg is the mushroom's foot.
  const perchOf: number[][] = []
  for (let k = 0; k < n; k++) {
    const row = new Array<number>(n).fill(-1)
    const used = new Set<number>()
    for (let i = 0; i < n; i++) {
      if (i === perm[k] || i === perm[(k + 1) % n] || (k + i) % 2) continue
      const best = nearestFree(L, spots[k][i].x, used, 3.2)
      if (best < 0) continue
      used.add(best)
      row[i] = best
      spots[(k + 1) % n][i] = shroomFoot(L, best)
    }
    perchOf.push(row)
  }
  const T: Tag = { L, n, perm, spots, offsets, perchOf }
  return { frame: (time) => tagFrame(T, time) }
}

/** Nearest mushroom to x not in `used`, within `reach` (-1: none). */
export function nearestFree(L: Layout, x: number, used: ReadonlySet<number>, reach: number): number {
  let best = -1
  let bestD = reach
  L.shrooms.forEach((sx, m) => {
    const d = Math.abs(sx - x)
    if (!used.has(m) && d < bestD) {
      bestD = d
      best = m
    }
  })
  return best
}

/** Inside the play area (paths bend and dodge; a small stage has little room). */
const keepIn = (L: Layout, p: Spot): Spot => ({ x: clamp(p.x, L.x0, L.x1), z: clamp(p.z, Z_BACK - 0.15, Z_FRONT + 0.05) })

function targetPath(T: Tag, k: number, s: number): Spot {
  const J = T.perm[(k + 1) % T.n]
  const a = T.spots[k][J]
  const c = T.spots[(k + 1) % T.n][J]
  const u = easeInOut(seg(0.2, 2.3, s))
  // Juke: a bend out in depth and an overshoot in x (quadratic curve).
  const m = { x: (a.x + c.x) / 2 + (c.x > a.x ? 0.5 : -0.5), z: clamp((a.z + c.z) / 2 + (a.z > 0 ? -0.7 : 0.7), Z_BACK, Z_FRONT) }
  const w = 1 - u
  return keepIn(T.L, { x: w * w * a.x + 2 * w * u * m.x + u * u * c.x, z: w * w * a.z + 2 * w * u * m.z + u * u * c.z })
}

function chaserPath(T: Tag, k: number, s: number): Spot {
  const a = T.spots[k][T.perm[k]]
  const t = targetPath(T, k, s)
  const u = easeInOut(seg(0.55, 2.45, s))
  return keepIn(T.L, { x: lerp(a.x, t.x + T.offsets[k], u), z: lerp(a.z, t.z + 0.05, u) })
}

function otherPath(T: Tag, k: number, i: number, s: number): Spot {
  const a = T.spots[k][i]
  const c = T.spots[(k + 1) % T.n][i]
  const u = easeInOut(seg(0.15, 1.5, s))
  return keepIn(T.L, { x: lerp(a.x, c.x, u), z: lerp(a.z, c.z, u) + Math.sin(Math.PI * u) * (i % 2 ? 0.35 : -0.35) })
}

function at(T: Tag, k: number, i: number, s: number): Spot {
  if (i === T.perm[k]) return chaserPath(T, k, s)
  if (i === T.perm[(k + 1) % T.n]) return targetPath(T, k, s)
  return otherPath(T, k, i, s)
}

function tagFrame(T: Tag, time: number): Frame {
  const { n, perm } = T
  const all = wrap(time, TAG_LEG * n)
  const k = Math.min(n - 1, Math.floor(all / TAG_LEG))
  const s = all - k * TAG_LEG
  const I = perm[k]
  const J = perm[(k + 1) % n]
  const prevIt = perm[(k + n - 1) % n]
  const ch = chaserPath(T, k, s)
  const acts: Act[] = []
  for (let i = 0; i < n; i++) {
    const p = at(T, k, i, s)
    const q = at(T, k, i, s + 0.06)
    const moving = Math.hypot(q.x - p.x, q.z - p.z) > 0.012
    const vy = angleTo(p.x, p.z, q.x, q.z) * 0.8
    if (i === I) acts.push(chaser(T, k, s, p, vy, moving, time))
    else if (i === J) acts.push(target(s, p, ch, vy, moving, time))
    else if (T.perchOf[k][i] >= 0) acts.push(perchAct(T.L, T.perchOf[k][i], T.spots[k][i], s, 0.15, 0.9, 2.5, ch, time, i))
    else {
      const y = yawTo(p, ch, 0.35)
      if (i === prevIt && s < 0.35) acts.push({ ...p, yaw: y, pose: (c) => c.hop(s / 0.35, 0.3) })
      else if (moving) acts.push({ ...p, yaw: vy, moving, pose: (c) => c.walk(time * 16, 1).lean(0.2) })
      else acts.push({ ...p, yaw: y, pose: (c) => c.armsUp(0.6 + 0.35 * Math.sin(time * 10 + i), 'both').bounce(time, 1.8, 0.8) })
    }
  }
  return { acts, marks: [{ kind: '!', i: s < 2.45 ? I : J }] }
}

/** "It": stamps, runs arms out after the target, then tags it. */
function chaser(T: Tag, k: number, s: number, p: Spot, vy: number, moving: boolean, time: number): Act {
  if (s < 0.55) return { ...p, yaw: 0, pose: (c) => c.stomp(time, 1.4).armsUp(0.8 * Math.abs(Math.sin(time * 9))) }
  if (s > 2.25) {
    const y = yawTo(p, targetPath(T, k, s), 0.3)
    return { ...p, yaw: y, pose: (c) => c.reach(camSide(y), 1).lean(0.3) }
  }
  return { ...p, yaw: vy, moving, pose: (c) => c.walk(time * 17, 1).lean(0.3).reach('L', 0.9).reach('R', 0.9) }
}

/** The chased one: runs looking back, squashes at the tag. */
function target(s: number, p: Spot, ch: Spot, vy: number, moving: boolean, time: number): Act {
  if (s > 2.3) {
    const y = yawTo(p, ch, 0.3)
    return {
      ...p,
      yaw: y,
      pose: (c) => {
        if (s > 2.45) c.squash(0.2).armsOut(1)
        else c.lean(-0.2)
      },
    }
  }
  if (moving) return { ...p, yaw: vy, moving, pose: (c) => c.walk(time * 17, 1).lean(0.3).lookAt(ch.x, ch.z) }
  return { ...p, yaw: yawTo(p, ch, 0.35), pose: (c) => c.armsOut(0.6).bounce(time, 2, 0.8) }
}
