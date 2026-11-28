// Dancefloor kind (003 R19 port of the mock-up's `A_stomper`, `A_armsUp`, `A_spinner`, `A_totem`,
// `A_dj` and its `buildScene` dance layout): the crowd's moves, the DJ booth with its light beams,
// and the props fanned around it. Speeds and phases come from `CharacterSpec`, every other draw
// from the stream the builder hands in, so a stage looks the same on every reload (FR-014).
import * as THREE from 'three'
import { INK, SAND, SCENE_OUTFITS, SCENE_PANTS, SUN, SUN_GLOW, TANGERINE } from '@/domain/golden-hour'
import type { CharacterSpec, Prop, SceneSpec } from '@/domain/scene-spec'
import { mulberry32, pick, range, shuffle } from '@/domain/seed'
import type { Rng } from '@/domain/seed'
import { G, mesh, toon, type Chibi } from '../characters'
import { flagBanner, lycraFlower, lycraSail, mandala, speaker, WOOD, type KindStage, type Piece } from '../props'

/** Shared by the crowd: the drop makes the whole floor jump at once. */
export interface Floor {
  drop: number
}

// Mock-up literals mapped to palette constants (hot pink → SCENE_OUTFITS[0], cyan [4], lime [3],
// violet [1]); the festival's bar colours become sun and tangerine (the builder has no bar colours).
const PINK = SCENE_OUTFITS[0]
const VIOLET = SCENE_OUTFITS[1]
const LIME = SCENE_OUTFITS[3]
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

const STAR = (() => {
  const shape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const r = i % 2 ? 0.08 : 0.19
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  return new THREE.ShapeGeometry(shape)
})()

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
      pivots.forEach((pivot, i) => {
        pivot.rotation.z = (i - 1.5) * 0.38 + Math.sin(t * 0.9 + i * 1.7) * 0.22
      })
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
      leds.forEach((led, i) => (led.visible = (Math.floor(b * 2) + i) % 3 !== 0))
      lights.update(t)
    },
  }
}

/** The dancefloor move of one character; `rng` draws its props (skirt, totem topper, ribbon). */
export function dancefloorPiece(c: Chibi, spec: CharacterSpec, rng: Rng, floor: Floor): Piece {
  if (spec.activity === 'dj') return dj(c)
  if (spec.activity === 'armsUp') return armsUp(c, spec, floor)
  if (spec.activity === 'spinner') return spinner(c, spec, rng)
  if (spec.activity === 'totem') return totem(c, spec, rng)
  return stomper(c, spec, floor)
}

// Crowd flanks: the nearest dancer keeps CROWD_GAP from the booth centre so decks and DJ stay in
// view, the farthest at most CROWD_REACH (scaled world units): a cluster, not a sparse line.
const CROWD_GAP = 1.25
const CROWD_REACH = 5.4
const DUST = 40

const dustMat = new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })

/** Sparkles drifting up over the floor: the one geometry a dancefloor stage owns. */
function dust(): { points: THREE.Points; seeds: number[][]; update(t: number): void } {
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
  const seeds: number[][] = []
  return {
    points,
    seeds,
    update(t) {
      seeds.forEach(([x, y, z, ph], i) => positions.setXYZ(i, x + Math.sin(t * 0.3 + ph) * 0.2, (y + t * 0.08) % 2.4, z))
      positions.needsUpdate = true
    },
  }
}

/**
 * Booth behind the sun, canopy fanned behind it, speakers on its sides, sails along the back, flags
 * and the string-art mandala among them, dust in the air (mock-up dance layout). `scale` is the
 * characters' scale, so props keep their size relative to the crowd on small stages.
 */
export function dancefloorStage(
  scene: THREE.Scene,
  spec: SceneSpec,
  groups: Map<Prop, THREE.Group>,
  seed: number,
  scale: number,
  boothZ: number,
  floor: Floor,
): KindStage {
  const air = dust()
  scene.add(air.points)
  let pieces: Piece[] = []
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
      for (const group of groups.values()) group.clear()

      const fan = lycraFlower(CANOPY, Math.min(2.1 * scale, width * 0.22))
      fan.obj.position.set(djX, 0.5 * scale, -1.7)
      add('canopy', fan)
      for (const side of [-1, 1]) {
        const box = speaker()
        box.scale.setScalar(scale)
        box.position.set(THREE.MathUtils.clamp(djX + side * 0.95 * 1.05 * scale, -edge, edge), 0, boothZ - 0.08)
        add('speakers', box)
      }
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

      air.seeds.length = 0
      for (let i = 0; i < DUST; i++) air.seeds.push([range(rng, -width / 2, width / 2), range(rng, 0, 2.4), range(rng, -1, 0.6), rng() * 6])
    },
    characterX(character, usable) {
      if (character.activity === 'dj') return djX
      const side = character.x < 0.5 ? -1 : 1
      const room = side < 0 ? djX + usable / 2 : usable / 2 - djX
      const reach = Math.max(0, Math.min(CROWD_REACH * scale, room))
      const gap = Math.min(CROWD_GAP * scale, reach * 0.5)
      return djX + side * (gap + Math.abs(character.x - 0.5) * 2 * (reach - gap))
    },
    update(t) {
      const u = (t + drop.phase) % drop.period
      floor.drop = u < 1.4 ? Math.sin((u / 1.4) * Math.PI) : 0
      for (const piece of pieces) piece.update(t)
      air.update(t)
    },
    dispose() {
      air.points.geometry.dispose()
    },
  }
  return stage
}
