// La baignade, the water drawn from the poses (spike scenarios/swim/effects.ts): splashes (a crown of
// drops and a flat ring), fountains spat from the mouth, water swept at a friend, drops shaken off a
// head, waterfall drops on a head, the ring over a diver. Two instanced draws in all (drops, rings),
// every drop a pure function of time.
import * as THREE from 'three'
import { WHITE } from '@/domain/golden-hour'
import { wrap } from '@/domain/motion'
import { swarm, type Swarm } from '@/features/scenes/engine/kit'
import type { ScenarioContext } from '@/features/scenes/engine/scenario'
import type { Pose, Splash, Spray } from './pose'

const DROPS = 220
const RINGS = 32
const SPLASH_S = 0.9
/** Gravity of the drops (world units / s²). */
const GRAVITY = 6

export interface Effects {
  objects: THREE.Object3D[]
  draw(time: number, poses: readonly Pose[]): void
  dispose(): void
}

/** The two swarms and how many of each this frame has used. */
interface Pen {
  drops: Swarm
  rings: Swarm
  d: number
  r: number
}

export function effects(ctx: ScenarioContext): Effects {
  const drops = swarm(DROPS, ctx.flat(WHITE))
  const ringGeometry = new THREE.TorusGeometry(1, 0.07, 3, 20).rotateX(Math.PI / 2)
  const rings = swarm(RINGS, ctx.flat(WHITE), ringGeometry)
  drops.object.name = 'swim-drops'
  rings.object.name = 'swim-rings'
  return {
    objects: [drops.object, rings.object],
    draw(time, poses) {
      drops.clear()
      rings.clear()
      const pen: Pen = { drops, rings, d: 0, r: 0 }
      for (const p of poses) {
        if (p.splash && time >= p.splash.t0 && time - p.splash.t0 < SPLASH_S) splash(pen, p.splash, time)
        if (p.ring && pen.r < RINGS) rings.set(pen.r++, p.ring.x, 0.03, p.ring.z, p.ring.r)
        if (p.spray) spray(pen, p.spray, time)
      }
    },
    dispose() {
      drops.dispose()
      rings.dispose()
      ringGeometry.dispose()
    },
  }
}

function drop(pen: Pen, x: number, y: number, z: number, s: number) {
  pen.drops.set(pen.d++, x, y, z, s)
}

/** A crown of drops thrown up and falling back, a tall jet for big ones, a widening ring. */
function splash(pen: Pen, sp: Splash, time: number) {
  const a = time - sp.t0
  const fade = 1 - (a / SPLASH_S) * 0.45
  const n = sp.size > 1.3 ? 9 : 7
  for (let k = 0; k < n; k++) {
    const ang = (k / (n - 1) - 0.5) * 2.3
    const vx = Math.sin(ang) * 1.2 * sp.size
    const vy = (2.1 + 0.5 * Math.cos(k * 1.7)) * Math.sqrt(sp.size)
    const y = vy * a - GRAVITY * a * a
    if (y >= -0.02) drop(pen, sp.x + vx * a, y, sp.z + ((k % 3) - 1) * 0.12, (1.5 + sp.size * 0.6) * fade)
  }
  if (sp.size > 1.3) {
    const y = 3.2 * a - GRAVITY * a * a
    if (y > 0) drop(pen, sp.x, y, sp.z + 0.05, 2.6 * fade)
  }
  if (pen.r < RINGS) pen.rings.set(pen.r++, sp.x, 0.03, sp.z, 0.15 + a * 0.75 * sp.size)
}

function spray(pen: Pen, s: Spray, time: number) {
  if (s.kind === 'fountain') {
    for (let k = 0; k < 5; k++) {
      const ph = wrap(time * 1.5 + k / 5, 1)
      drop(pen, s.x + s.x2 * 0.32 * ph, s.y + 1.5 * ph - 1.8 * ph * ph, s.z + 0.05, 1.7 * (1 - ph * 0.4))
    }
  } else if (s.kind === 'arc') {
    for (let k = 0; k < 5; k++) {
      const v = s.u - k * 0.07
      if (v > 0 && v < 1) drop(pen, s.x + (s.x2 - s.x) * v, s.y + (s.y2 - s.y) * v + 4 * 0.35 * v * (1 - v), s.z + (s.z2 - s.z) * v, 2.0)
    }
  } else if (s.kind === 'rain') {
    // Waterfall drops landing on the head and bouncing off to both sides.
    for (let k = 0; k < 7; k++) {
      const ph = wrap(time * 2.2 + k / 7, 1)
      const dx = ((k % 3) - 1) * 0.16 + Math.sin(k * 2.3) * 0.05
      drop(pen, s.x + dx, s.y + (s.y2 - s.y) * ph, s.z + 0.08, 1.5)
    }
    for (let k = 0; k < 4; k++) {
      const ph = wrap(time * 2.6 + k / 4, 1)
      const side = k % 2 ? 1 : -1
      drop(pen, s.x + side * (0.25 + 0.4 * ph), s.y2 + 0.15 + 0.5 * ph - 1.4 * ph * ph, s.z + 0.08, 1.4 * (1 - ph * 0.5))
    }
  } else {
    for (let k = 0; k < 6; k++) {
      const ph = wrap(time * 2.6 + k / 6, 1)
      const ang = k * 1.05 + 0.3
      drop(pen, s.x + Math.cos(ang) * 0.5 * ph, s.y + Math.sin(ang) * 0.3 * ph + 0.1 - 0.4 * ph * ph, s.z + 0.05, 1.6 * (1 - ph * 0.6))
    }
  }
}
