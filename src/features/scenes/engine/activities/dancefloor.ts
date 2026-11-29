// Dancefloor kind (003 R19 port of the mock-up's `A_stomper`, `A_armsUp`, `A_spinner`, `A_totem`,
// `A_dj` and its `buildScene` dance layout, plus T081's `waver`, `clapper` and `shuffler` so a
// 15-strong crowd does not repeat three moves): the crowd's moves, the DJ booth with its light beams,
// the props fanned around it and the `confetti` gag (T071). Speeds and phases come from
// `CharacterSpec`, every other draw from the stream the builder hands in, so a stage looks the same
// on every reload (FR-014).
import * as THREE from 'three'
import { INK, SAND, SCENE_OUTFITS, SCENE_PANTS, SUN, SUN_GLOW, TANGERINE, WHITE } from '@/domain/golden-hour'
import type { CharacterSpec, Prop, SceneSpec } from '@/domain/scene-spec'
import { mulberry32, pick, range, shuffle } from '@/domain/seed'
import type { Rng } from '@/domain/seed'
import { G, mesh, toon, type Chibi } from '../characters'
import { bakeStatic, flagBanner, flat, LIME, lycraFlower, lycraSail, mandala, PINK, speaker, starGeometry, stripedToon, VIOLET, WOOD, type KindStage, type Piece } from '../props'
import { GAG_S, registerGags, type GagNow } from './gags'

/** Shared by the crowd: the drop makes the whole floor jump at once. */
export interface Floor {
  drop: number
}

// Mock-up literals mapped to palette constants (pink, violet, lime from props.ts, cyan SCENE_OUTFITS[4]); the festival's bar colours become sun and tangerine (the builder has no bar colours).
const CYAN = SCENE_OUTFITS[4]
const PLUM = SCENE_PANTS[4]
const CANOPY = [SUN, PINK, TANGERINE, LIME, SUN, CYAN, TANGERINE] as const
const SAILS = [CYAN, LIME, PINK, SUN, VIOLET] as const
const FLAGS = [PINK, CYAN, LIME, TANGERINE] as const
const BEAMS = [SUN, PINK, CYAN, LIME] as const

const ledMat = new THREE.MeshBasicMaterial({ color: SUN })
const beamCache = new Map<string, THREE.MeshBasicMaterial>()

function beamMat(color: string): THREE.MeshBasicMaterial {
  const cached = beamCache.get(color)
  if (cached) return cached
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false })
  beamCache.set(color, material)
  return material
}

function stomper(c: Chibi, spec: CharacterSpec, floor: Floor): Piece {
  const f = 2.35 * spec.speed
  return {
    obj: c.root,
    update(t) {
      const b = t * f + spec.phase
      const s = Math.abs(Math.sin(b * Math.PI))
      c.root.position.y = s * 0.09 + floor.drop * Math.abs(Math.sin(b * Math.PI * 0.5)) * 0.35
      c.body.scale.set(1 + (1 - s) * 0.07, 1 - (1 - s) * 0.07, 1)
      // The mock-up swings the arms in x only, which reads as idle at our ~26 px: the fists also
      // pump up in turn (z), so a stomper reads as dancing from the front.
      const pump = Math.sin(b * Math.PI)
      c.armL.rotation.set(pump * 0.6 - 0.3, 0, -0.6 - Math.max(0, pump) * 1.7)
      c.armR.rotation.set(-pump * 0.6 - 0.3, 0, 0.6 + Math.max(0, -pump) * 1.7)
      c.legL.rotation.x = Math.sin(b * Math.PI) * 0.4
      c.legR.rotation.x = -Math.sin(b * Math.PI) * 0.4
      c.head.rotation.x = Math.sin(b * Math.PI * 2) * 0.12
      c.shadow.scale.setScalar(0.2 + (1 - s) * 0.05)
    },
  }
}

function armsUp(c: Chibi, spec: CharacterSpec, floor: Floor): Piece {
  const sp = spec.speed
  const ph = spec.phase
  return {
    obj: c.root,
    update(t) {
      c.body.rotation.z = Math.sin(t * 2.4 * sp + ph) * 0.18
      c.armL.rotation.z = -2.5 - Math.sin(t * 4.8 * sp + ph) * 0.25
      c.armR.rotation.z = 2.5 - Math.sin(t * 4.8 * sp + ph + 1) * 0.25
      const period = (((t * 0.33 * sp + ph) % 1) + 1) % 1
      const y = period < 0.18 ? Math.sin((period / 0.18) * Math.PI) * 0.32 : Math.abs(Math.sin(t * 4.8 * sp)) * 0.04
      c.root.position.y = y + floor.drop * 0.3
      c.legL.rotation.x = c.legR.rotation.x = -y * 1.5
      c.shadow.scale.setScalar(0.22 - y * 0.2)
    },
  }
}

function spinner(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const sp = range(rng, 1.6, 2.4) * (rng() < 0.5 ? -1 : 1)
  const ph = spec.phase
  const skirt = mesh(G.cone, toon(pick(rng, SCENE_OUTFITS)), 0, 0.16, 0)
  skirt.scale.set(0.2, 0.26, 0.2)
  c.root.add(skirt)
  c.legL.visible = c.legR.visible = false
  return {
    obj: c.root,
    update(t) {
      c.root.rotation.y = t * sp + ph
      c.armL.rotation.z = -1.45 - Math.sin(t * 3) * 0.1
      c.armR.rotation.z = 1.45 + Math.sin(t * 3) * 0.1
      const p = 1 + Math.sin(t * 6 + ph) * 0.12
      skirt.scale.set(0.2 * p * 1.25, 0.26 / p, 0.2 * p * 1.25)
      c.root.position.y = Math.abs(Math.sin(t * 3 + ph)) * 0.03
    },
  }
}

/** Both hands up in a V, swaying together over the heads like a festival crowd waving to the drop. */
function waver(c: Chibi, spec: CharacterSpec, floor: Floor): Piece {
  const sp = spec.speed
  const ph = spec.phase
  return {
    obj: c.root,
    update(t) {
      const sway = Math.sin(t * 2.2 * sp + ph)
      c.armL.rotation.set(0, 0, -2.55 + sway * 0.4)
      c.armR.rotation.set(0, 0, 2.55 + sway * 0.4)
      c.body.rotation.z = sway * 0.14
      c.head.rotation.z = -sway * 0.12
      const bob = Math.abs(Math.sin(t * 4.4 * sp + ph))
      c.root.position.y = bob * 0.04 + floor.drop * 0.32
      c.legL.rotation.x = bob * 0.2
      c.legR.rotation.x = -bob * 0.2
      c.shadow.scale.setScalar(0.22 - bob * 0.02)
    },
  }
}

/** Hops on the beat and claps overhead on each landing: the hands meet high, then spread wide. */
function clapper(c: Chibi, spec: CharacterSpec, floor: Floor): Piece {
  const f = 2.2 * spec.speed
  const ph = spec.phase
  return {
    obj: c.root,
    update(t) {
      const b = t * f + ph
      const hop = Math.abs(Math.sin(b * Math.PI))
      // Hands together at the top of the hop (|sin| = 1), apart on the way down.
      const open = 1 - hop
      c.armL.rotation.set(0, 0, -2.95 + open * 0.75)
      c.armR.rotation.set(0, 0, 2.95 - open * 0.75)
      c.root.position.y = hop * 0.12 + floor.drop * 0.3
      c.body.scale.set(1 + open * 0.05, 1 - open * 0.05, 1)
      c.legL.rotation.x = c.legR.rotation.x = -hop * 0.35
      c.head.rotation.x = -hop * 0.15
      c.shadow.scale.setScalar(0.22 - hop * 0.06)
    },
  }
}

/** The psytrance shuffle: kicks out one leg then the other, elbows pumping, leaning into each kick. */
function shuffler(c: Chibi, spec: CharacterSpec, floor: Floor): Piece {
  const f = 1.6 * spec.speed
  const ph = spec.phase
  return {
    obj: c.root,
    update(t) {
      const b = (t * f + ph) * Math.PI
      const kick = Math.sin(b)
      c.legL.rotation.set(Math.max(0, kick) * -0.5, 0, Math.max(0, kick) * -0.7)
      c.legR.rotation.set(Math.max(0, -kick) * -0.5, 0, Math.max(0, -kick) * 0.7)
      c.body.rotation.z = kick * 0.16
      // Bent arms pumping in turn: forward-up swing (x) with the elbows out (z).
      c.armL.rotation.set(-0.9 - Math.max(0, -kick) * 0.9, 0, -0.5)
      c.armR.rotation.set(-0.9 - Math.max(0, kick) * 0.9, 0, 0.5)
      const bounce = Math.abs(Math.sin(b * 2))
      c.root.position.y = bounce * 0.05 + floor.drop * 0.3
      c.head.rotation.z = -kick * 0.1
      c.shadow.scale.setScalar(0.22 - bounce * 0.02)
    },
  }
}

const STAR = starGeometry(0.19, 0.08)

/** Sun disc with rays, a five-point star or a smiley: the crowd's marker on a pole. */
function topper(rng: Rng): THREE.Group {
  const group = new THREE.Group()
  const kind = pick(rng, ['sun', 'star', 'smile'] as const)
  if (kind === 'sun') {
    const disc = mesh(G.circle, toon(SUN))
    disc.scale.setScalar(0.15)
    group.add(disc)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      const ray = mesh(G.cone, toon(TANGERINE), Math.cos(a) * 0.19, Math.sin(a) * 0.19, -0.01)
      ray.scale.set(0.03, 0.09, 0.01)
      ray.rotation.z = a - Math.PI / 2
      group.add(ray)
    }
  } else if (kind === 'star') {
    group.add(new THREE.Mesh(STAR, toon(PINK)))
  } else {
    const disc = mesh(G.circle, toon(SUN))
    disc.scale.setScalar(0.16)
    const smile = mesh(G.smile, toon(INK), 0, -0.02, 0.01)
    smile.rotation.z = Math.PI
    smile.scale.setScalar(1.5)
    group.add(disc, mesh(G.eye, toon(INK), -0.05, 0.04, 0.01), mesh(G.eye, toon(INK), 0.05, 0.04, 0.01), smile)
  }
  return group
}

function totem(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const ph = spec.phase
  const pole = new THREE.Group()
  const stick = mesh(G.cyl, toon(WOOD), 0, 0.5, 0)
  stick.scale.set(0.018, 1, 0.018)
  const head = topper(rng)
  head.position.y = 1.05
  const ribbon = mesh(G.box, toon(pick(rng, SCENE_OUTFITS)), 0.07, 0.92, 0)
  ribbon.scale.set(0.14, 0.03, 0.005)
  pole.add(stick, head, ribbon)
  c.root.add(pole)
  return {
    obj: c.root,
    update(t) {
      const a = t * 1.6 + ph
      pole.position.set(0.2 + Math.sin(a) * 0.05, 0.27, 0.05)
      pole.rotation.z = Math.sin(a) * 0.28
      pole.rotation.x = Math.sin(a * 2) * 0.1
      c.armR.rotation.z = 2.3 + Math.sin(a) * 0.2
      c.armL.rotation.z = -0.4 - Math.sin(t * 4.8) * 0.2
      c.root.position.y = Math.abs(Math.sin(t * 4.8 + ph)) * 0.05
      ribbon.rotation.z = Math.sin(t * 7) * 0.3
    },
  }
}

/** Fan of additive beams from behind the decks, sweeping slowly: the stage lights. */
function beams(): { group: THREE.Group; update(t: number): void } {
  const group = new THREE.Group()
  const pivots = BEAMS.map((color, i) => {
    const pivot = new THREE.Group()
    pivot.position.set(-0.3 + i * 0.2, 0.5, -0.3)
    // Unit cone turned apex-down and lifted, so the beam starts thin at the pivot.
    const beam = mesh(G.cone, beamMat(color), 0, 1, 0)
    beam.rotation.z = Math.PI
    beam.scale.set(0.24, 2, 0.02)
    pivot.add(beam)
    group.add(pivot)
    return pivot
  })
  return {
    group,
    update(t) {
      for (let i = 0; i < pivots.length; i++) pivots[i].rotation.z = (i - 1.5) * 0.38 + Math.sin(t * 0.9 + i * 1.7) * 0.22
    },
  }
}

/** The booth (stage, decks, blinking LEDs, beams) named `booth`, with the dj character inside. */
function dj(c: Chibi): Piece {
  const booth = new THREE.Group()
  booth.name = 'booth'
  const inner = new THREE.Group()
  inner.scale.setScalar(1.05)
  booth.add(inner)
  const stage = mesh(G.box, toon(PLUM), 0, 0.12, 0)
  stage.scale.set(1.25, 0.24, 0.7)
  const deck = mesh(G.box, toon(INK), 0, 0.42, 0.15)
  deck.scale.set(0.75, 0.2, 0.3)
  const front = mesh(G.box, toon(TANGERINE), 0, 0.42, 0.305)
  front.scale.set(0.7, 0.12, 0.01)
  inner.add(stage, deck, front)
  const leds = Array.from({ length: 5 }, (_, i) => {
    const led = mesh(G.box, ledMat, -0.24 + i * 0.12, 0.42, 0.312)
    led.scale.set(0.07, 0.05, 0.01)
    inner.add(led)
    return led
  })
  const lights = beams()
  inner.add(lights.group)
  c.root.position.set(0, 0.24, -0.12)
  inner.add(c.root)
  return {
    obj: booth,
    update(t) {
      const b = t * 2.4
      c.head.rotation.x = Math.abs(Math.sin(b * Math.PI)) * 0.3 - 0.1
      c.body.position.y = 0.2 + Math.abs(Math.sin(b * Math.PI)) * 0.02
      c.armL.rotation.set(-1.1 + Math.sin(t * 9) * 0.12, 0, -0.2)
      c.armR.rotation.set(0, 0, 2.6 + Math.sin((b * Math.PI) / 2) * 0.15)
      for (let i = 0; i < leds.length; i++) leds[i].visible = (Math.floor(b * 2) + i) % 3 !== 0
      lights.update(t)
    },
  }
}

/** The dancefloor move of one character; `rng` draws its props (skirt, totem topper, ribbon). */
export function dancefloorPiece(c: Chibi, spec: CharacterSpec, rng: Rng, floor: Floor): Piece {
  if (spec.activity === 'dj') return dj(c)
  const piece = crowdPiece(c, spec, rng, floor)
  // Mock-up rows: the front row is drawn larger, the back row smaller, so the floor reads deep.
  piece.scale = ROW_SCALE_FRONT - (ROW_SCALE_FRONT - ROW_SCALE_BACK) * Math.min(1, spec.depth / ROW_BACK)
  return piece
}

function crowdPiece(c: Chibi, spec: CharacterSpec, rng: Rng, floor: Floor): Piece {
  if (spec.activity === 'armsUp') return armsUp(c, spec, floor)
  if (spec.activity === 'spinner') return spinner(c, spec, rng)
  if (spec.activity === 'totem') return totem(c, spec, rng)
  if (spec.activity === 'waver') return waver(c, spec, floor)
  if (spec.activity === 'clapper') return clapper(c, spec, floor)
  if (spec.activity === 'shuffler') return shuffler(c, spec, floor)
  return stomper(c, spec, floor)
}

const ROW_SCALE_FRONT = 1.12
const ROW_SCALE_BACK = 0.84
// Depth of the back dancefloor row (scene-spec DANCE_ROWS): the scale reaches ROW_SCALE_BACK there.
const ROW_BACK = 0.62
// Crowd around the booth (scaled world units). The back row keeps CROWD_GAP from the booth centre
// so decks and DJ stay in view; the front row may stand right before the booth (CROWD_GAP_FRONT),
// half hiding it as in the mock-up. The cluster reaches CROWD_REACH, or CROWD_STEP per dancer when
// the crowd is bigger (T081), so 20 dancers read packed, not as a sparse line.
const CROWD_GAP = 1.25
const CROWD_GAP_FRONT = 0.4
const CROWD_REACH = 5.4
const CROWD_STEP = 0.36
// On a wide stage (1920 px, a long week) the party also fills at least this share of each side.
const CROWD_ROOM = 0.72
const DUST = 40

const dustMat = new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })

/** Sparkles drifting up over the floor: the one geometry a dancefloor stage owns. */
function dust(): { points: THREE.Points; seeds: Float64Array; update(t: number): void } {
  const geometry = new THREE.BufferGeometry()
  const positions = new THREE.BufferAttribute(new Float32Array(DUST * 3), 3)
  const colors = new THREE.BufferAttribute(new Float32Array(DUST * 3), 3)
  const color = new THREE.Color()
  for (let i = 0; i < DUST; i++) {
    color.set(i % 2 ? SAND : SUN_GLOW)
    colors.setXYZ(i, color.r, color.g, color.b)
  }
  geometry.setAttribute('position', positions).setAttribute('color', colors)
  const points = new THREE.Points(geometry, dustMat)
  points.frustumCulled = false
  // x, y, z, phase per sparkle, filled by the layout; typed (64-bit, same maths as before) so the frame loop reads it without iterators.
  const seeds = new Float64Array(DUST * 4)
  return {
    points,
    seeds,
    update(t) {
      for (let i = 0; i < DUST; i++) {
        const k = i * 4
        positions.setXYZ(i, seeds[k] + Math.sin(t * 0.3 + seeds[k + 3]) * 0.2, (seeds[k + 1] + t * 0.08) % 2.4, seeds[k + 2])
      }
      positions.needsUpdate = true
    },
  }
}

const CONFETTI = 120
const CONFETTI_COLORS = [PINK, CYAN, LIME, SUN, TANGERINE, VIOLET, SAND] as const
const CONFETTO = new THREE.PlaneGeometry(0.2, 0.12)
// White so the per-instance colours show as they are; double-sided, a confetto flips as it falls.
const confettoMat = new THREE.MeshBasicMaterial({ color: WHITE, side: THREE.DoubleSide })
// Linear drag: the burst slows fast and the confetti flutter down at ~DRIFT / DRAG world units/s.
const DRAG = 3
const DRIFT = 2.4
// Speaker box height (props.ts `speaker`), in the props' scale: the cannons sit on top.
const SPEAKER_TOP = 0.6

interface Confetto {
  side: number
  delay: number
  vx: number
  vy: number
  vz: number
  spin: number
  sway: number
}

/** Distance travelled after `t` s with linear drag (closed form, so any frame can be drawn alone). */
const dragged = (v: number, t: number) => (v * (1 - Math.exp(-DRAG * t))) / DRAG

/**
 * The `confetti` gag: a cannon pops up on each speaker, both fire a burst of confetti over the
 * floor, the crowd jumps with the bang, the confetti flutter down and settle (FR-031). The one
 * instanced mesh is owned by the stage (its matrices and colours), the rest is shared.
 */
function confettiGag(seed: number) {
  const rng = mulberry32(seed + 5)
  const group = new THREE.Group()
  group.name = 'gag-confetti'
  group.visible = false
  const pieces = new THREE.InstancedMesh(CONFETTO, confettoMat, CONFETTI)
  pieces.frustumCulled = false
  const color = new THREE.Color()
  const flight: Confetto[] = Array.from({ length: CONFETTI }, (_, i) => {
    pieces.setColorAt(i, color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]))
    return {
      // Each cannon throws over the floor, a third of its burst back over the crowd behind it.
      side: (i % 2 ? 1 : -1) * (i % 3 === 0 ? -1 : 1),
      // Two volleys a beat apart: one bang reads as a pop, two as a celebration.
      delay: (i % 4 < 2 ? 0 : 0.22) + rng() * 0.06,
      vx: range(rng, 0.6, 7),
      vy: range(rng, 2.8, 5),
      vz: range(rng, -0.9, 0.9),
      spin: range(rng, 6, 14),
      sway: rng() * Math.PI * 2,
    }
  })
  const cannons = [-1, 1].map((side) => {
    const cannon = new THREE.Group()
    const tube = mesh(G.cyl, stripedToon(TANGERINE, SUN, 4, false), 0, 0.12, 0)
    tube.scale.set(0.07, 0.24, 0.07)
    const puff = mesh(G.ball, flat(WHITE), 0, 0.26, 0)
    cannon.add(tube, puff)
    // Leans inward, over the floor.
    cannon.rotation.z = side * 0.45
    group.add(cannon)
    return { side, cannon, puff }
  })
  group.add(pieces)
  const at = new THREE.Vector3()
  const origin = [new THREE.Vector3(), new THREE.Vector3()]
  const placed = new THREE.Object3D()
  let half = 1
  return {
    group,
    /** Cannons on the speakers at `left` and `right` (world x), confetti kept within `edge`. */
    layout(left: number, right: number, z: number, scale: number, edge: number) {
      half = edge
      cannons.forEach(({ side, cannon }) => {
        cannon.position.set(side < 0 ? left : right, SPEAKER_TOP * scale, z)
        cannon.scale.setScalar(scale)
        origin[side < 0 ? 0 : 1].set(side < 0 ? left : right, (SPEAKER_TOP + 0.25) * scale, z + 0.1)
      })
    },
    update(now: GagNow | null) {
      group.visible = now?.kind === 'confetti'
      if (!now || !group.visible) return
      const t = now.u * GAG_S
      // Cannons pop up, recoil on each volley and drop away at the end.
      const show = Math.min(1, now.u / 0.05, (1 - now.u) / 0.08)
      cannons.forEach(({ cannon, puff }) => {
        const kick = Math.max(0, 1 - Math.abs(t - 0.04) / 0.12) + Math.max(0, 1 - Math.abs(t - 0.26) / 0.12)
        cannon.scale.y = cannon.scale.x * show * (1 - kick * 0.25)
        puff.visible = kick > 0
        puff.scale.setScalar(1 + kick * 3)
      })
      // Gone in the last tenth: the floor is clean again when the gag ends.
      const size = Math.min(1, (1 - now.u) / 0.1)
      flight.forEach((c, i) => {
        const s = Math.max(0, t - c.delay)
        const from = origin[i % 2]
        const x = THREE.MathUtils.clamp(from.x - c.side * dragged(c.vx, s) + Math.sin(s * 3 + c.sway) * 0.18 * Math.min(1, s), -half, half)
        const y = from.y + dragged(c.vy + DRIFT / DRAG, s) - (DRIFT / DRAG) * s
        const landed = y <= 0.02
        at.set(x, landed ? 0.02 : y, from.z + dragged(c.vz, s))
        placed.position.copy(at)
        // In the air a confetto tumbles; on the ground it lies flat.
        if (landed) placed.rotation.set(-Math.PI / 2, 0, c.sway)
        else placed.rotation.set(s * c.spin, s * c.spin * 0.7 + c.sway, c.sway)
        placed.scale.setScalar(s > 0 ? size : 0)
        placed.updateMatrix()
        pieces.setMatrixAt(i, placed.matrix)
      })
      pieces.instanceMatrix.needsUpdate = true
    },
    /** The bang, as a [0, 1] envelope the crowd jumps on (added to the floor's drop). */
    bang(now: GagNow | null) {
      if (now?.kind !== 'confetti') return 0
      const t = now.u * GAG_S
      return t < 0.7 ? Math.sin((t / 0.7) * Math.PI) : 0
    },
    dispose() {
      pieces.dispose()
    },
  }
}

/**
 * Booth behind the sun, canopy fanned behind it, speakers on its sides, sails along the back, flags
 * and the string-art mandala among them, dust in the air (mock-up dance layout). `scale` is the
 * characters' scale, so props keep their size relative to the crowd on small stages.
 */
export function dancefloorStage(
  scene: THREE.Object3D,
  spec: SceneSpec,
  groups: Map<Prop, THREE.Group>,
  seed: number,
  scale: number,
  boothZ: number,
  floor: Floor,
): KindStage {
  const air = dust()
  const confetti = confettiGag(seed)
  scene.add(air.points, confetti.group)
  let gag: GagNow | null = null
  let pieces: Piece[] = []
  // Baked rigid parts of the prop groups (G3): this stage owns them until the next layout.
  let baked: THREE.BufferGeometry[] = []
  let djX = 0
  const drop = (() => {
    const rng = mulberry32(seed + 1)
    const period = range(rng, 9, 13)
    return { period, phase: rng() * period }
  })()

  const add = (prop: Prop, piece: Piece | THREE.Object3D) => {
    const group = groups.get(prop)
    if (!group) return
    if (piece instanceof THREE.Object3D) group.add(piece)
    else {
      group.add(piece.obj)
      pieces.push(piece)
    }
  }

  const stage: KindStage = {
    sunX: spec.sunX,
    layout(width, usable) {
      const rng = mulberry32(seed)
      const edge = usable / 2
      djX = THREE.MathUtils.clamp((spec.sunX - 0.5) * width, -width * 0.2, width * 0.2)
      stage.sunX = djX / width + 0.5
      pieces = []
      for (const geometry of baked) geometry.dispose()
      for (const group of groups.values()) group.clear()

      const fan = lycraFlower(CANOPY, Math.min(2.1 * scale, width * 0.22))
      fan.obj.position.set(djX, 0.5 * scale, -1.7)
      add('canopy', fan)
      const speakerX = [-1, 1].map((side) => {
        const box = speaker()
        box.scale.setScalar(scale)
        box.position.set(THREE.MathUtils.clamp(djX + side * 0.95 * 1.05 * scale, -edge, edge), 0, boothZ - 0.08)
        add('speakers', box)
        return box.position.x
      })
      confetti.layout(speakerX[0], speakerX[1], boothZ - 0.08, scale, width / 2 - 0.1)
      // Mock-up spacing (2.6) scaled with the props, or a wide week reads as a strip of bunting.
      const nS = Math.max(3, Math.round(width / (2.6 * scale)))
      const sailColors = shuffle(rng, SAILS)
      for (let i = 0; i < nS; i++) {
        // The mock-up's sails overlap by a quarter; the outer ones are trimmed to the window.
        const from = Math.max(-edge, -width / 2 + ((i - 0.125) * width) / nS)
        const to = Math.min(edge, -width / 2 + ((i + 1.125) * width) / nS)
        const sw = to - from
        const x = (from + to) / 2
        // The canopy owns the centre; the draws are spent either way so the flags do not shift.
        const y = range(rng, 0.78, 0.9) * scale
        const h = range(rng, 0.42, 0.55) * scale
        // At most a sixth of the width: with three sails or more, the far one always stays.
        if (Math.abs(x - djX) < Math.min(1.2 * scale, width / 6)) continue
        const poleX = 0.1 - sw / 2
        const sail = lycraSail(sw, h, y, poleX, sailColors[i % sailColors.length])
        sail.obj.position.set(x, 0, -2.1 - (i % 2) * 0.1)
        sail.obj.rotation.z = i % 2 ? 0.06 : -0.06
        add('sails', sail)
      }
      const nF = Math.max(1, Math.floor(width / 4.5))
      for (let i = 0; i < nF; i++) {
        const flag = flagBanner(rng, pick(rng, FLAGS), SAND)
        const side = i % 2 ? 1 : -1
        const x = djX + side * (1.6 + Math.floor(i / 2) * 1.8 + rng() * 0.5) * scale
        flag.obj.scale.setScalar(scale)
        flag.obj.position.set(THREE.MathUtils.clamp(x, -edge, edge - 0.3 * scale), 0, -1.35)
        add('flags', flag)
      }
      // On the roomier side, between the first and second flag of that side.
      const radius = 0.42 * scale
      const side = djX > 0 ? -1 : 1
      const web = mandala(radius)
      web.obj.position.set(THREE.MathUtils.clamp(djX + side * 2.5 * scale, -edge + radius, edge - radius), 0, -1.55)
      add('mandala', web)

      // Same draw order as the seeds' former [x, y, z, phase] tuples.
      for (let i = 0; i < DUST * 4; i += 4) {
        air.seeds[i] = range(rng, -width / 2, width / 2)
        air.seeds[i + 1] = range(rng, 0, 2.4)
        air.seeds[i + 2] = range(rng, -1, 0.6)
        air.seeds[i + 3] = rng() * 6
      }
      baked = [...groups.values()].flatMap(bakeStatic)
    },
    characterX(character, usable) {
      if (character.activity === 'dj') return djX
      const side = character.x < 0.5 ? -1 : 1
      const room = side < 0 ? djX + usable / 2 : usable / 2 - djX
      const crowd = spec.characters.length - 1
      const reach = Math.max(0, Math.min(Math.max(Math.max(CROWD_REACH, CROWD_GAP + CROWD_STEP * crowd) * scale, room * CROWD_ROOM), room))
      const back = Math.min(1, character.depth / ROW_BACK)
      const gap = Math.min((CROWD_GAP_FRONT + (CROWD_GAP - CROWD_GAP_FRONT) * back) * scale, reach * 0.5)
      return djX + side * (gap + Math.abs(character.x - 0.5) * 2 * (reach - gap))
    },
    update(t) {
      const u = (t + drop.phase) % drop.period
      floor.drop = Math.min(1, (u < 1.4 ? Math.sin((u / 1.4) * Math.PI) : 0) + confetti.bang(gag))
      for (const piece of pieces) piece.update(t)
      air.update(t)
      confetti.update(gag)
    },
    dispose() {
      for (const geometry of baked) geometry.dispose()
      air.points.geometry.dispose()
      confetti.dispose()
    },
  }
  registerGags(groups.values(), {
    spec,
    set(now) {
      gag = now
    },
  })
  return stage
}
