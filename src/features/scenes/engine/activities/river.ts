// River and camping kind (003 R19 port of the mock-up's `campfire` use, `A_guitar`, `A_hammock`,
// `tree`, `A_tent`, `A_swimmer`, `A_sup`, `A_cannonball` and its river layout): a meadow of tipis at
// the back, campers on the sand bank, swimmers and a paddler on the lagoon in front. Each camper's
// gear is a group named after its activity. Speeds and phases come from `CharacterSpec`, other draws
// from the builder's streams (FR-014). The `cannonballSplash` gag (T071) is a guest's belly-flop-sized
// cannonball into the lagoon.
import * as THREE from 'three'
import { CORAL, DUSK, INK, LAGOON, MANGO, OLIVE, OLIVE_DEEP, SAND, SCENE_HAIR, SUN, TANGERINE, WATER_B, WHITE } from '@/domain/golden-hour'
import type { Activity, CharacterSpec, Prop, SceneSpec } from '@/domain/scene-spec'
import { mulberry32, pick, range } from '@/domain/seed'
import type { Rng } from '@/domain/seed'
import { G, mesh, stretch, toon, type Chibi } from '../characters'
import { arc, bakeStatic, bush, campfire, flat, guestChibi, jetty, LIME, PINK, stripedToon, tipi, VIOLET, WOOD, type KindStage, type Piece, type StageFrame } from '../props'
import { waterMaterial } from '../shaders'
import { GAG_S, registerGags, type GagNow } from './gags'

// Ground z of the bank edge: water from here to the stage bottom. In-water acts (depth 0–0.2) float
// in front of it, land acts (depth 0.45–0.75) stand behind it with their gear clear of the water.
const BANK_Z = -0.3
const waterZ = (depth: number) => 0.9 - depth * 1.5
const landZ = (depth: number) => -0.65 - (depth - 0.45) * 1.2

// Half the width an act sweeps (local units at its own piece scale): a swimmer's drift, the
// jetty's run and landing, the hammock's trees. Layout keeps that room on each side.
const REACH: Partial<Record<Activity, number>> = {
  swimmer: 0.75,
  paddle: 0.7,
  // The tucked jump lands ≈ 0.85 out on the jetty side (T081: a 10-camper week put one on a 72 px stage).
  cannonball: 0.9,
  hammock: 0.72,
  tent: 0.55,
  guitar: 0.55,
}
const reach = (activity: Activity) => REACH[activity] ?? 0.4

// The cannonball's jetty, shrunk so the landing stays above the stage bottom; turned so the
// walkway reads in the low camera (mock-up).
const JUMP_SCALE = 0.75
const JETTY_TURN = 0.55
const JETTY_Z = BANK_Z - 0.25
const JETTY_END = 0.98
const JETTY_LAND = 1.55
// Guitarist's fire beside it (mock-up), in its local units.
const FIRE_AT = new THREE.Vector3(0.32, 0, 0.1)

const smooth = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x))

function gear(activity: Activity): THREE.Group {
  const group = new THREE.Group()
  group.name = activity
  return group
}

/**
 * Which camper uses a prop of the spec instead of its own: the first cannonball jumps from the
 * `jetty` prop, the first guitarist plays by the `campfire` prop, so a scene never shows two.
 */
function sharedProps(spec: SceneSpec): Map<CharacterSpec, Prop> {
  const shared = new Map<CharacterSpec, Prop>()
  const first = (activity: Activity, prop: Prop) => {
    const character = spec.characters.find((c) => c.activity === activity)
    if (character && spec.props.includes(prop)) shared.set(character, prop)
  }
  first('cannonball', 'jetty')
  first('guitar', 'campfire')
  return shared
}

/** Swimmer in a striped ring; the inner float drifts while the wrapper keeps the builder's x. */
function swimmer(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const wrapper = gear('swimmer')
  const float = new THREE.Group()
  wrapper.add(float)
  c.legL.visible = c.legR.visible = false
  c.shadow.visible = false
  const ring = mesh(G.torus, stripedToon(pick(rng, [PINK, TANGERINE, SUN]), SAND, 8, true), 0, 0.02, 0)
  ring.scale.set(0.22, 0.22, 0.2)
  ring.rotation.x = Math.PI / 2
  c.root.position.y = -0.24
  float.add(ring, c.root)
  const ph = spec.phase
  const sp = range(rng, 0.7, 1.1) * spec.speed
  const drift = range(rng, 0.15, 0.35)
  return {
    obj: wrapper,
    z: waterZ(spec.depth),
    update(t) {
      float.position.y = Math.sin(t * 2 * sp + ph) * 0.03
      float.rotation.z = Math.sin(t * 1.6 + ph) * 0.1
      float.position.x = Math.sin(t * 0.25 * sp + ph) * drift
      c.armR.rotation.z = 2.4 + Math.sin(t * 8 + ph) * 0.4
      c.armL.rotation.z = -1.3
      c.head.rotation.z = Math.sin(t * 2 + ph) * 0.1
    },
  }
}

/** Stand-up paddle: the board drifts and rocks, the paddle sweeps from side to side. */
function paddle(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const wrapper = gear('paddle')
  const boat = new THREE.Group()
  wrapper.add(boat)
  const board = mesh(G.box, toon(pick(rng, [SUN, SAND, CORAL])), 0, 0.02, 0)
  board.scale.set(0.75, 0.04, 0.2)
  c.root.position.y = 0.04
  c.shadow.visible = false
  boat.add(board, c.root)
  const shaft = mesh(G.cyl, toon(DUSK))
  shaft.scale.set(0.012, 0.8, 0.012)
  const blade = mesh(G.box, toon(TANGERINE))
  blade.scale.set(0.07, 0.14, 0.01)
  c.body.add(shaft, blade)
  const ph = spec.phase
  const sp = spec.speed
  return {
    obj: wrapper,
    z: waterZ(spec.depth),
    update(t) {
      const a = Math.sin(t * 1.8 * sp + ph)
      boat.position.x = Math.sin(t * 0.2 + ph) * 0.3
      boat.position.y = Math.sin(t * 2 + ph) * 0.02
      boat.rotation.z = Math.sin(t * 1.7 + ph) * 0.04
      shaft.position.set(a * 0.18, 0.1, 0.15)
      shaft.rotation.z = a * 0.5
      blade.position.set(a * 0.18 + Math.sin(a * 0.5) * 0.2, -0.25, 0.15)
      blade.rotation.z = a * 0.5
      c.armL.rotation.set(-0.9, 0, -0.4 + a * 0.3)
      c.armR.rotation.set(-0.9, 0, 0.4 + a * 0.3)
      c.body.rotation.z = -a * 0.08
    },
  }
}

const DROPS = 12

/**
 * Hop at the end of the jetty, tucked cannonball, splash, pop up and wave. The jetty is the spec's
 * `jetty` prop when it has one (placed here by the stage), else the act's own.
 */
function cannonball(c: Chibi, spec: CharacterSpec, rng: Rng, ownJetty: boolean): Piece {
  const wrapper = gear('cannonball')
  wrapper.rotation.y = JETTY_TURN
  if (ownJetty) wrapper.add(jetty())
  wrapper.add(c.root)
  const drops = Array.from({ length: DROPS }, () => {
    const drop = mesh(G.ball, flat(WHITE))
    drop.scale.setScalar(0.6)
    wrapper.add(drop)
    return { drop, seed: [range(rng, -1, 1), range(rng, 0.9, 1.9), range(rng, -0.4, 0.6)] }
  })
  const period = range(rng, 6.5, 8.5)
  const ph = (spec.phase / (2 * Math.PI)) * period
  return {
    obj: wrapper,
    scale: JUMP_SCALE,
    z: JETTY_Z,
    update(t) {
      const u = (((t + ph) % period) + period) % period
      c.root.visible = true
      c.root.scale.setScalar(1)
      c.root.rotation.set(0, 0, 0)
      // Under the surface nothing hides the camper beyond the water's edge at the stage bottom, so
      // it vanishes as it goes in and wades with no legs (they poked out under small stages).
      c.legL.visible = c.legR.visible = u < 2.35
      if (u < 1.6) {
        const hop = Math.abs(Math.sin(u * 7)) * 0.07
        c.root.position.set(0, 0.12 + hop, JETTY_END - 0.1)
        c.armL.rotation.set(0, 0, -2.6 + Math.sin(u * 14) * 0.2)
        c.armR.rotation.set(0, 0, 2.6 - Math.sin(u * 14) * 0.2)
        c.legL.rotation.x = c.legR.rotation.x = 0
        if (u < 0.25) c.root.scale.setScalar(smooth(u / 0.25))
      } else if (u < 2.35) {
        const k = (u - 1.6) / 0.75
        c.root.position.set(k * 0.1, 0.12 + Math.sin(k * Math.PI) * 0.7 - k * k * 0.55, JETTY_END - 0.1 + k * (JETTY_LAND - JETTY_END + 0.1))
        c.root.rotation.x = k * 4
        // Upside down at the end of the tuck the head hangs ≈ 0.6 below the feet: gone before it dips.
        c.root.visible = k < 0.5 || c.root.position.y > 0.35
        c.armL.rotation.set(-2.2, 0, -0.2)
        c.armR.rotation.set(-2.2, 0, 0.2)
        c.legL.rotation.x = c.legR.rotation.x = -1.6
      } else if (u < 4.6) {
        const k = u - 2.35
        c.root.position.set(0.1, -0.55 + Math.min(1, Math.max(0, (k - 0.7) * 2)) * 0.3, JETTY_LAND)
        c.root.visible = c.root.position.y > -0.35
        c.armR.rotation.set(0, 0, 2.5 + Math.sin(u * 10) * 0.4)
        c.armL.rotation.set(0, 0, -0.3)
        c.legL.rotation.x = c.legR.rotation.x = 0
      } else c.root.visible = false
      c.shadow.visible = u < 1.6
      const sk = u - 2.35
      for (const { drop, seed } of drops) {
        drop.visible = sk > 0 && sk < 0.9
        if (drop.visible) drop.position.set(0.1 + seed[0] * 0.35 * sk * 1.6, 0.02 + seed[1] * sk - 2.6 * sk * sk, JETTY_LAND + seed[2] * 0.2)
      }
    },
  }
}

// Olive crowns (owner's call over the mock-up's autumn golds), a mango one now and then for warmth.
const FOLIAGE = [OLIVE, OLIVE_DEEP, OLIVE, MANGO] as const

function tree(rng: Rng): THREE.Group {
  const group = new THREE.Group()
  const trunk = mesh(G.cyl, toon(WOOD), 0, 0.45, 0)
  trunk.scale.set(0.05, 0.9, 0.05)
  group.add(trunk)
  for (let i = 0; i < 3; i++) {
    const crown = mesh(G.blob, toon(pick(rng, FOLIAGE)), (i - 1) * 0.18, 1.0 + (i === 1 ? 0.12 : 0), 0)
    crown.scale.setScalar(range(rng, 1.25, 1.55))
    group.add(crown)
  }
  return group
}

const HAMMOCK_HALF = 0.62
// Crescent sling facing the camera: the napper lies inside it, head and one arm poke out.
const SLING = (() => {
  const shape = new THREE.Shape()
  shape.moveTo(-HAMMOCK_HALF + 0.06, 0.12)
  shape.quadraticCurveTo(0, -0.08, HAMMOCK_HALF - 0.06, 0.12)
  shape.quadraticCurveTo(0, -0.62, -HAMMOCK_HALF + 0.06, 0.12)
  return new THREE.ShapeGeometry(shape, 12)
})()

/** Napper swinging in a striped hammock between two trees. */
function hammock(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const wrapper = gear('hammock')
  for (const side of [-1, 1]) {
    const trunk = tree(rng)
    trunk.position.x = side * HAMMOCK_HALF
    wrapper.add(trunk)
  }
  const swing = new THREE.Group()
  swing.position.y = 0.62
  wrapper.add(swing)
  const sling = mesh(SLING, stripedToon(pick(rng, [CORAL, LAGOON, VIOLET]), SAND, 10, true), 0, -0.08, 0.12)
  swing.add(sling)
  for (const side of [-1, 1]) {
    const cord = mesh(G.cyl, flat(DUSK))
    stretch(cord, new THREE.Vector3(side * (HAMMOCK_HALF - 0.06), 0.04, 0.12), new THREE.Vector3(side * HAMMOCK_HALF, 0.12, 0), 0.006)
    swing.add(cord)
  }
  c.root.rotation.z = -Math.PI / 2 + 0.12
  c.root.position.set(-0.38, -0.2, 0)
  c.shadow.visible = false
  swing.add(c.root)
  c.head.rotation.z = 0.5
  c.armR.rotation.set(0, 0, -1.2)
  c.armL.rotation.set(0, 0, -0.3)
  const ph = spec.phase
  return {
    obj: wrapper,
    // Trees reach ≈ 1.3 local units: shrunk so their crowns stay under the bars.
    scale: 0.8,
    z: landZ(spec.depth),
    update(t) {
      swing.rotation.x = Math.sin(t * 1.3 * spec.speed + ph) * 0.28
    },
  }
}

const PRISM = new THREE.CylinderGeometry(0.44, 0.44, 0.8, 3, 1)
const DOOR = new THREE.CircleGeometry(0.24, 3)
const FLAP = new THREE.CircleGeometry(0.13, 3)
const TENT_COLORS = [TANGERINE, LAGOON, SUN, VIOLET, CORAL, LIME] as const

/** A-frame tent: a camper pokes out of the dark doorway, looks around, waves, goes back in. */
function tent(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const wrapper = gear('tent')
  const prism = mesh(PRISM, toon(pick(rng, TENT_COLORS)), 0, 0.22, 0)
  prism.rotation.x = -Math.PI / 2
  const ridge = mesh(G.cyl, toon(SAND), 0, 0.66, 0)
  ridge.scale.set(0.02, 0.84, 0.02)
  ridge.rotation.x = Math.PI / 2
  const door = mesh(DOOR, flat(INK), 0, 0.12, 0.405)
  door.rotation.z = Math.PI / 2
  wrapper.add(prism, ridge, door)
  // The mock-up lightens the tent colour for the flaps; sand keeps them within the palette.
  for (const side of [-1, 1]) {
    const flap = mesh(FLAP, toon(SAND), side * 0.2, 0.1, 0.41)
    flap.rotation.z = side > 0 ? 0 : Math.PI
    wrapper.add(flap)
  }
  for (const z of [-0.42, 0.42]) {
    const rope = mesh(G.cyl, flat(DUSK))
    stretch(rope, new THREE.Vector3(0, 0.66, z), new THREE.Vector3(0, 0, z * 1.6), 0.005)
    wrapper.add(rope)
  }
  // The camper is smaller than the tent it crawls out of (it hid the whole tent at 0.8).
  c.root.scale.setScalar(0.65)
  c.shadow.visible = false
  wrapper.add(c.root)
  const period = range(rng, 4.5, 6.5)
  const ph = (spec.phase / (2 * Math.PI)) * period
  return {
    obj: wrapper,
    scale: 1.15,
    // Further back than the other campers: the prism is 0.8 deep and must stay clear of the water.
    z: landZ(spec.depth) - 0.45,
    update(t) {
      const u = ((((t + ph) % period) + period) % period) / period
      const out = u < 0.15 ? smooth(u / 0.15) : u < 0.7 ? 1 : 1 - smooth((u - 0.7) / 0.12)
      c.root.position.set(0, -0.04, 0.05 + out * 0.42)
      c.body.rotation.x = 0.25 * (1 - out)
      c.head.rotation.y = u > 0.2 && u < 0.65 ? Math.sin((u - 0.2) * 22) * 0.7 : 0
      c.armR.rotation.z = u > 0.35 && u < 0.55 ? 2.6 + Math.sin(t * 14) * 0.3 : 0.2
    },
  }
}

/** A music note in sand: head and stem (the mock-up's note points need a canvas texture). */
function note(): THREE.Group {
  const group = new THREE.Group()
  const head = mesh(G.ball, flat(SAND))
  head.scale.set(0.9, 0.7, 0.7)
  const stem = mesh(G.cyl, flat(SAND), 0.042, 0.07, 0)
  stem.scale.set(0.008, 0.14, 0.008)
  group.add(head, stem)
  return group
}

/** Guitarist sitting by a campfire (its own, or the spec's `campfire` prop placed by the stage). */
function guitar(c: Chibi, spec: CharacterSpec, rng: Rng, ownFire: boolean): Piece {
  const wrapper = gear('guitar')
  const fire = ownFire ? campfire(rng) : null
  if (fire) {
    fire.obj.position.copy(FIRE_AT)
    wrapper.add(fire.obj)
  }
  c.root.position.set(-0.22, -0.08, 0)
  c.root.rotation.y = 0.5
  c.legL.rotation.x = c.legR.rotation.x = -1.4
  wrapper.add(c.root)
  const instrument = new THREE.Group()
  const body = mesh(G.circle, toon(SCENE_HAIR[2]))
  body.scale.set(0.1, 0.12, 1)
  const neck = mesh(G.box, toon(WOOD), -0.17, 0.06, 0)
  neck.scale.set(0.25, 0.03, 0.02)
  instrument.add(body, neck)
  instrument.position.set(0.1, 0.1, 0.17)
  instrument.rotation.z = -0.35
  c.body.add(instrument)
  const notes = [0, 1, 2].map(() => {
    const n = note()
    wrapper.add(n)
    return n
  })
  const ph = spec.phase
  return {
    obj: wrapper,
    z: landZ(spec.depth),
    update(t) {
      fire?.update(t)
      c.body.rotation.z = Math.sin(t * 1.6 + ph) * 0.1
      c.head.rotation.z = Math.sin(t * 1.6 + ph) * 0.12
      c.armR.rotation.set(-0.55 + Math.sin(t * 10 * spec.speed) * 0.2, 0, 0.15)
      c.armL.rotation.set(-0.9, 0, -0.55)
      for (let i = 0; i < notes.length; i++) {
        const u = (((t * 0.45 + i / 3 + ph) % 1) + 1) % 1
        notes[i].position.set(-0.2 + Math.sin(u * 6 + i) * 0.12, 0.75 + u * 0.7, 0.1)
        notes[i].scale.setScalar(Math.sin(u * Math.PI))
      }
    },
  }
}

/** The river act of one character; `rng` draws its gear colours, tempo and splash. */
export function riverPiece(c: Chibi, character: CharacterSpec, rng: Rng, spec: SceneSpec): Piece {
  const shared = sharedProps(spec).has(character)
  if (character.activity === 'swimmer') return swimmer(c, character, rng)
  if (character.activity === 'paddle') return paddle(c, character, rng)
  if (character.activity === 'cannonball') return cannonball(c, character, rng, !shared)
  if (character.activity === 'hammock') return hammock(c, character, rng)
  if (character.activity === 'tent') return tent(c, character, rng)
  if (character.activity === 'guitar') return guitar(c, character, rng, !shared)
  return { obj: c.root, update: c.update }
}

const SPLASH_DROPS = 22
// Gag timeline in seconds: run-up on the bank, leap, splash, pop up and wave.
const RUN_END = 0.75
const LEAP_END = 1.45
const SURFACE_AT = 2.05

/**
 * The `cannonballSplash` gag (FR-031): a guest pops up on the bank, sprints, leaps high in a tucked
 * ball and lands in the lagoon with a splash far too big for it (a white column, a crown of drops
 * and a ring), then surfaces and waves. Positions are world units around the stage.
 */
function splashGag(seed: number, scale: number) {
  const rng = mulberry32(seed + 9)
  const group = new THREE.Group()
  group.name = 'gag-cannonballSplash'
  group.visible = false
  const { chibi: c } = guestChibi('cannonball', 'none', rng)
  c.root.scale.setScalar(scale * 0.9)
  const column = mesh(G.cone, flat(WHITE))
  const inner = mesh(G.cone, flat(WATER_B))
  const ring = mesh(G.torus, flat(WHITE))
  ring.rotation.x = -Math.PI / 2
  const drops = Array.from({ length: SPLASH_DROPS }, (_, i) => {
    const drop = mesh(G.ball, flat(i % 3 ? WHITE : WATER_B))
    group.add(drop)
    const a = (i / SPLASH_DROPS) * Math.PI * 2 + rng() * 0.3
    return { drop, dx: Math.cos(a) * range(rng, 0.5, 1.1), dz: Math.sin(a) * range(rng, 0.2, 0.45), vy: range(rng, 2.4, 3.6), size: range(rng, 2.6, 4) }
  })
  group.add(c.root, column, inner, ring)
  const pick01 = rng()
  const start = new THREE.Vector3()
  const takeoff = new THREE.Vector3()
  const land = new THREE.Vector3()
  const at = new THREE.Vector3()
  let facing = 0
  return {
    group,
    /** Run-up on the bank and landing in the water, inside a stage `half` world units wide. */
    layout(half: number, near: number) {
      const lx = (pick01 - 0.5) * half * 0.8
      const run = Math.min(0.95 * scale, half * 0.55)
      const sx = THREE.MathUtils.clamp(lx + (lx <= 0 ? run : -run), -half + 0.3, half - 0.3)
      start.set(sx, 0.02, BANK_Z - 0.3)
      takeoff.set(sx + (lx - sx) * 0.3, 0.02, BANK_Z - 0.05)
      land.set(lx, 0, BANK_Z + (near - BANK_Z) * 0.4)
      facing = lx > sx ? 0.9 : -0.9
    },
    update(now: GagNow | null) {
      group.visible = now?.kind === 'cannonballSplash'
      if (!now || !group.visible) return
      const t = now.u * GAG_S
      const k = scale * 0.9
      c.root.visible = true
      c.root.rotation.set(0, t < LEAP_END ? facing : 0, 0)
      c.legL.visible = c.legR.visible = true
      c.shadow.visible = t < RUN_END
      if (t < RUN_END) {
        // Pops up on the bank, then sprints, arms windmilling: the comedy is in the run-up.
        const s = t / RUN_END
        c.root.position.lerpVectors(start, takeoff, s * s)
        c.root.position.y += Math.abs(Math.sin(t * 22)) * 0.06 * k
        c.root.scale.setScalar(k * Math.min(1, t / 0.12))
        c.armL.rotation.set(t * 24, 0, -0.5)
        c.armR.rotation.set(t * 24 + Math.PI, 0, 0.5)
        c.legL.rotation.x = Math.sin(t * 22) * 0.9
        c.legR.rotation.x = -Math.sin(t * 22) * 0.9
      } else if (t < LEAP_END) {
        // A high tucked cannonball, a full flip on the way down.
        const s = (t - RUN_END) / (LEAP_END - RUN_END)
        arc(at, takeoff, land, 0.95, 0, 1, s)
        c.root.position.copy(at)
        c.root.scale.setScalar(k)
        c.root.rotation.x = s * Math.PI * 2
        c.armL.rotation.set(-2.2, 0, -0.2)
        c.armR.rotation.set(-2.2, 0, 0.2)
        c.legL.rotation.x = c.legR.rotation.x = -1.6
        // Hidden as it goes in: nothing in front hides a body below the water line.
        c.root.visible = s < 0.8 || at.y > 0.25
      } else if (t < SURFACE_AT) {
        c.root.visible = false
      } else {
        // Surfaces, stunned for a beat, then a big wave and a sink.
        const s = (t - SURFACE_AT) / (GAG_S - SURFACE_AT)
        c.root.position.set(land.x, -0.62 * k + Math.min(1, s * 5) * 0.32 * k - Math.max(0, s - 0.85) * 2 * k, land.z)
        c.root.scale.setScalar(k)
        c.legL.visible = c.legR.visible = false
        c.armR.rotation.set(0, 0, 2.5 + Math.sin(t * 12) * 0.45)
        c.armL.rotation.set(0, 0, -2.5 - Math.sin(t * 12 + 1) * 0.45)
        c.head.rotation.z = Math.sin(t * 9) * 0.2
        c.root.visible = c.root.position.y > -0.42 * k
      }
      const sk = t - LEAP_END
      // The column shoots up and collapses; the ring spreads; the drops fly out and fall back.
      const rise = sk > 0 ? Math.min(1, sk / 0.15) * Math.max(0, 1 - Math.max(0, sk - 0.25) / 0.55) : 0
      column.visible = inner.visible = rise > 0
      column.position.set(land.x, 0.75 * rise * scale * 0.9, land.z)
      column.scale.set(0.45 * scale * (1.2 - rise * 0.4), 1.5 * rise * scale * 0.9, 0.22 * scale)
      inner.position.set(land.x, 0.32 * rise * scale * 0.9, land.z + 0.05)
      inner.scale.set(0.2 * scale, 0.65 * rise * scale * 0.9, 0.1 * scale)
      const spread = sk > 0 ? Math.min(1, sk / 1.1) : 0
      ring.visible = sk > 0 && spread < 1
      ring.position.set(land.x, 0.03, land.z)
      ring.scale.set((0.2 + spread * 0.85) * scale, (0.12 + spread * 0.3) * scale, 0.5 * (1 - spread) + 0.1)
      for (const { drop, dx, dz, vy, size } of drops) {
        const y = vy * sk - 4.2 * sk * sk
        drop.visible = sk > 0 && y > 0
        drop.position.set(land.x + dx * sk * scale, y * scale * 0.75, land.z + dz * sk * scale)
        drop.scale.setScalar(size)
      }
    },
  }
}

const UNIT_PLANE = new THREE.PlaneGeometry(1, 1)
// Olive over the sand ground: 0.55 keeps the mock-up's grassy meadow without hiding the warm ground.
const MEADOW = new THREE.MeshBasicMaterial({ color: OLIVE, transparent: true, opacity: 0.55, depthWrite: false })
const BANK = SCENE_HAIR[2]

/** World x farthest from every taken x among a few seeded candidates (a lone prop's spot). */
function freeX(rng: Rng, taken: number[], half: number): number {
  let best = 0
  let gap = -1
  for (let i = 0; i < 6; i++) {
    const x = range(rng, -half, half)
    const d = Math.min(Infinity, ...taken.map((t) => Math.abs(t - x)))
    if (d > gap) {
      gap = d
      best = x
    }
  }
  return best
}

/**
 * Lagoon in front from the bank to the stage bottom, a meadow of tipis and bushes at the back, the
 * campers on the bank and the swimmers on the water in the order of `CharacterSpec.x`. `scale` is the
 * characters' scale, so props keep their size relative to them.
 */
export function riverStage(spec: SceneSpec, groups: Map<Prop, THREE.Group>, seed: number, scale: number): KindStage {
  const shared = sharedProps(spec)
  const water = new THREE.Mesh(new THREE.BufferGeometry(), waterMaterial())
  water.rotation.x = -Math.PI / 2
  water.position.y = 0.015
  let pieces: Piece[] = []
  // Baked rigid parts of the prop groups (G3): this stage owns them until the next layout.
  let baked: THREE.BufferGeometry[] = []
  const xs = new Map<CharacterSpec, number>()
  const splash = splashGag(seed, scale)
  let gag: GagNow | null = null
  registerGags(groups.values(), {
    spec,
    set(now) {
      gag = now
    },
  })

  const place = (prop: Prop, x: number, z: number) => {
    const group = groups.get(prop)
    group?.position.set(x, 0, z)
    return group
  }

  return {
    sunX: spec.sunX,
    layout(width, usable, frame: StageFrame) {
      const rng = mulberry32(seed)
      const half = width / 2
      pieces = []
      for (const geometry of baked) geometry.dispose()
      for (const group of groups.values()) {
        group.clear()
        group.position.set(0, 0, 0)
        group.rotation.set(0, 0, 0)
        group.scale.setScalar(1)
      }

      const inner = width - 2 * frame.inset
      water.geometry.dispose()
      water.geometry = frame.ground(BANK_Z)
      water.material.uniforms.uNear.value = frame.near
      water.material.uniforms.uFar.value = BANK_Z
      water.material.uniforms.uSunX.value = (spec.sunX - 0.5) * width
      const edge = mesh(G.box, toon(BANK), 0, 0.02, BANK_Z)
      edge.scale.set(inner, 0.05, 0.06)
      groups.get('water')?.add(water, edge, splash.group)
      splash.layout(inner / 2, frame.near)

      xs.clear()
      for (const character of spec.characters) {
        const room = Math.max(0, half - reach(character.activity) * scale - 0.05)
        xs.set(character, THREE.MathUtils.clamp(-usable / 2 + character.x * usable, -room, room))
      }

      const meadow = mesh(UNIT_PLANE, MEADOW, 0, 0.008, -1.75)
      meadow.rotation.x = -Math.PI / 2
      meadow.scale.set(inner, 1.1, 1)
      groups.get('tipis')?.add(meadow)
      const back = half - 0.4 * scale
      for (let i = 0; i < Math.max(1, Math.round(width / (1.7 * scale))); i++) {
        const t = tipi(rng)
        t.position.set(range(rng, -back, back), 0, range(rng, -2.05, -1.7))
        t.scale.setScalar(range(rng, 0.6, 0.8) * scale)
        groups.get('tipis')?.add(t)
      }
      if (groups.has('bushes')) {
        for (let i = 0; i < Math.max(1, Math.round(width / (1.3 * scale))); i++) {
          const b = bush(rng)
          b.position.set(range(rng, -back, back), 0, range(rng, -1.5, -1.2))
          b.scale.setScalar(scale)
          groups.get('bushes')?.add(b)
        }
      }

      const land = spec.characters.map((c) => xs.get(c) ?? 0)
      const owner = (prop: Prop) => [...shared].find(([, p]) => p === prop)?.[0]
      const jumper = owner('jetty')
      const jettyGroup = jumper ? place('jetty', xs.get(jumper) ?? 0, JETTY_Z) : place('jetty', freeX(rng, land, half - 0.7 * scale), JETTY_Z)
      if (jettyGroup) {
        jettyGroup.rotation.y = JETTY_TURN
        jettyGroup.scale.setScalar(scale * JUMP_SCALE)
        jettyGroup.add(jetty())
      }
      if (groups.has('campfire')) {
        const player = owner('campfire')
        const fire = campfire(rng)
        if (player) place('campfire', (xs.get(player) ?? 0) + FIRE_AT.x * scale, landZ(player.depth) + FIRE_AT.z * scale)
        else place('campfire', freeX(rng, land, half - 0.4 * scale), landZ(0.5))
        groups.get('campfire')?.scale.setScalar(scale)
        groups.get('campfire')?.add(fire.obj)
        pieces.push(fire)
      }
      baked = [...groups.values()].flatMap(bakeStatic)
    },
    characterX: (character) => xs.get(character) ?? 0,
    update(t) {
      water.material.uniforms.uTime.value = t
      for (const piece of pieces) piece.update(t)
      splash.update(gag)
    },
    dispose() {
      for (const geometry of baked) geometry.dispose()
      water.geometry.dispose()
      water.material.dispose()
    },
  }
}
