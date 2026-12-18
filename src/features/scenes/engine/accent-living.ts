// Living accents: a swaying flower and a small animal, each baked to one draw and moved whole.
import * as THREE from 'three'
import { ANIMAL_COLOURS, FLOWER_COLOURS } from '@/domain/golden-hour'
import { lerp, smoothstep } from '@/domain/motion'
import { fnv1a, mulberry32 } from '@/domain/seed'
import { oneDraw } from './accent-helpers'
import { animal, type AnimalKind } from './animals'
import { flower, type FlowerKind } from './flowers'
import type { Accent } from './scenario'

interface SwayingFlowerOptions {
  /** Ground spot of the stem's foot (world units). */
  x: number
  z: number
  /** Flower height (default 0.45: a little taller than the patches, so the sway reads). */
  height?: number
  /** Head colour (default the first FLOWER_COLOURS). */
  colour?: string
  kind?: FlowerKind
  /** Several flowers in one clump swaying together (default 1), spread over `spread` world units. */
  count?: number
  spread?: number
  /** Sway angle in radians each side (default 0.22), speed in radians/s (default 1.8), phase. */
  amount?: number
  speed?: number
  phase?: number
}

/** ONE flower (or a small clump) swaying from its foot: whole-mesh roll, 1 draw. Readable at 12 fps. */
export function swayingFlower(options: SwayingFlowerOptions): Accent {
  const { x, z, height = 0.45, colour = FLOWER_COLOURS[0], kind = 'daisy', count = 1, spread = 0.16, amount = 0.22, speed = 1.8, phase = 0 } = options
  const rng = mulberry32(fnv1a(`sway:${x}:${z}:${colour}`))
  const first = FLOWER_COLOURS.findIndex((c) => c === colour)
  const group = new THREE.Group()
  for (let i = 0; i < count; i++) {
    const f = flower(rng, kind, i === 0 ? colour : FLOWER_COLOURS[(first + i * 2 + FLOWER_COLOURS.length) % FLOWER_COLOURS.length], height * (1 - i * 0.12), true)
    f.position.x = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread
    group.add(f)
  }
  const object = oneDraw(group, 'accent-flower')
  object.position.set(x, 0, z)
  return {
    object,
    update(time) {
      object.rotation.z = Math.sin(time * speed + phase) * amount
    },
    dispose() {
      object.geometry.dispose()
    },
  }
}

/** Whole-body moves an animal accent may make (several at once is fine). */
type AnimalMotion = 'slide' | 'bob' | 'rock' | 'turn'

interface AnimalAccentOptions {
  kind: AnimalKind
  /** Ground spot (world units); `y` lifts it (a bird on a fence top, a duck on the water at 0.02). */
  x: number
  z: number
  y?: number
  colour?: string
  /** Size factor (default 1). */
  scale?: number
  /** Yaw at rest (0: profile facing right, π: facing left). */
  turn?: number
  /**
   * 'slide': back and forth from x to `x1` (turning round at each end); 'bob': up and down by `bob`;
   * 'rock': roll by `rock` rad; 'turn': looks round by `look` rad. Default ['bob'].
   */
  motion?: AnimalMotion | readonly AnimalMotion[]
  x1?: number
  /** Seconds for one slide leg (default 6), bob / rock / turn period (default 1.2 / 1.6 / 5). */
  slideS?: number
  period?: number
  bob?: number
  rock?: number
  look?: number
  phase?: number
}

/** Seconds an animal takes to turn round at the end of a slide leg. */
const SLIDE_TURN_S = 0.4

/** x and yaw of an animal sliding out from `x` to `x1` and back, `slideS` per leg, at time `t`. */
function slide(x: number, x1: number, slideS: number, t: number): { x: number; yaw: number } {
  const leg = Math.floor(t / slideS)
  const u = t / slideS - leg
  const out = leg % 2 === 0
  const k = smoothstep(0, 1, u)
  const dir = (out ? x1 - x : x - x1) > 0 ? 0 : Math.PI
  const back = dir === 0 ? Math.PI : 0
  return { x: out ? lerp(x, x1, k) : lerp(x1, x, k), yaw: lerp(back, dir, smoothstep(0, 1, (u * slideS) / SLIDE_TURN_S)) }
}

/**
 * A small animal as ONE moving accent (1 draw): only whole-body moves (slide, bob, rock, turn), all
 * pure in time: a duck sliding along the river, a bird bobbing on a fence, an owl turning round.
 */
export function animalAccent(options: AnimalAccentOptions): Accent {
  const { kind, x, z, y = 0, scale = 1, turn = 0, x1 = x, slideS = 6, phase = 0 } = options
  const motions = new Set<AnimalMotion>(typeof options.motion === 'string' ? [options.motion] : (options.motion ?? ['bob']))
  const period = options.period ?? (motions.has('bob') ? 1.2 : motions.has('rock') ? 1.6 : 5)
  const bob = options.bob ?? 0.05
  const rock = options.rock ?? 0.18
  const look = options.look ?? 0.9
  const object = oneDraw(animal(kind, options.colour ?? ANIMAL_COLOURS[kind]), `accent-${kind}`)
  object.scale.setScalar(scale)
  object.rotation.order = 'YXZ'
  return {
    object,
    update(time) {
      const t = time + phase
      const sliding = motions.has('slide') && x1 !== x ? slide(x, x1, slideS, t) : { x, yaw: turn }
      const yaw = sliding.yaw + (motions.has('turn') ? Math.sin((t / period) * Math.PI * 2) * look : 0)
      object.position.set(sliding.x, y + (motions.has('bob') ? Math.abs(Math.sin((t / period) * Math.PI)) * bob : 0), z)
      object.rotation.y = yaw
      object.rotation.z = motions.has('rock') ? Math.sin((t / period) * Math.PI * 2) * rock : 0
    },
    dispose() {
      object.geometry.dispose()
    },
  }
}
