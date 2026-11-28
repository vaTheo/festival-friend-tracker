// Circus kind (003 R19 port of the mock-up's `A_juggler`, `A_poi`, `A_hoop`, `A_stilts`, `A_slack`,
// `A_drums`, `A_lyra` and its circus layout): each performer holds an apparatus named after its
// activity, the troupe gathers on the ring, the big top and the lanterns frame it. Speeds and
// phases come from `CharacterSpec`, other draws from the builder's streams (FR-014).
import * as THREE from 'three'
import { DUSK, INK, LAGOON, SAND, SCENE_OUTFITS, SUN, SUN_GLOW, TANGERINE, TERRACOTTA } from '@/domain/golden-hour'
import type { Activity, CharacterSpec, Prop, SceneSpec } from '@/domain/scene-spec'
import { mulberry32, pick, range, shuffle } from '@/domain/seed'
import type { Rng } from '@/domain/seed'
import { chibi, G, mesh, stretch, toon, type Chibi } from '../characters'
import { campfire, circusRing, festoon, flat, hippieTent, PINK, stripedToon, VIOLET, WOOD, type KindStage, type Piece } from '../props'

// Half the width an act sweeps (local units, before the characters' scale): poi orbit, stilt walk,
// slackline posts, tripod legs. Layout keeps that much room on each side so nothing leaves the stage.
const REACH: Partial<Record<Activity, number>> = {
  juggler: 0.45,
  poi: 0.62,
  hoop: 0.45,
  stilts: 0.85,
  slackline: 0.8,
  drums: 0.7,
  lyra: 0.62,
}
const reach = (activity: Activity) => REACH[activity] ?? 0.4

const smooth = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x))

/** A group named after the act: the test and the screenshot review find each apparatus by name. */
function apparatus(activity: Activity): THREE.Group {
  const group = new THREE.Group()
  group.name = activity
  return group
}

function juggler(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const colors = shuffle(rng, [SUN, TANGERINE, PINK, LAGOON, SCENE_OUTFITS[7]]).slice(0, 3)
  const props = apparatus('juggler')
  const balls = colors.map((color) => {
    const ball = mesh(G.ball, flat(color))
    // 1.35 in the mock-up: at our ~30 px characters the balls vanished, so they are larger.
    ball.scale.setScalar(2)
    props.add(ball)
    return ball
  })
  c.root.add(props)
  const sp = spec.speed
  const ph = spec.phase
  return {
    obj: c.root,
    update(t) {
      c.root.position.y = Math.abs(Math.sin(t * 3 * sp)) * 0.02
      balls.forEach((ball, i) => {
        // Cascade: each ball crosses from one hand to the other on its own third of the cycle.
        const p = (((t * 1.1 * sp + ph + i / 3) % 1) + 1) % 1
        const u = (p % 0.5) * 2
        // Wider and higher than the mock-up (±0.17, 0.58): with larger balls the arc cleared the face.
        const from = p < 0.5 ? -0.24 : 0.24
        ball.position.set(from - 2 * from * u, 0.36 + Math.sin(u * Math.PI) * 0.8, 0.17)
      })
      const hand = Math.sin(t * 6.9 * sp + ph) * 0.25
      c.armL.rotation.set(-1.2 + hand, 0, -0.25)
      c.armR.rotation.set(-1.2 - hand, 0, 0.25)
      c.head.rotation.x = -0.25
    },
  }
}

// Light trail of a poi head: arcs of its orbit circle (radius 0.3) that end on the head.
const TRAIL_LONG = new THREE.TorusGeometry(0.3, 0.022, 4, 20, 2.2)
const TRAIL_SHORT = new THREE.TorusGeometry(0.3, 0.03, 4, 10, 0.9)
// LED poi in pale cyan, pink or lime; fire poi in warm glow (mock-up tints lightened toward white).
const POI_TINTS = [SCENE_OUTFITS[11], SCENE_OUTFITS[10], SCENE_OUTFITS[3]] as const

function poi(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const sp = range(rng, 2.6, 3.4) * spec.speed
  const ph = spec.phase
  const tint = rng() < 0.5 ? pick(rng, POI_TINTS) : SUN_GLOW
  const props = apparatus('poi')
  c.root.add(props)
  const heads = [-1, 1].map((side) => {
    const hand = new THREE.Vector3(side * 0.25, 0.52, 0.12)
    const orb = mesh(G.ball, flat(tint))
    orb.scale.setScalar(1.6)
    const string = mesh(G.cyl, flat(DUSK))
    const long = mesh(TRAIL_LONG, flat(tint, 0.35), hand.x, hand.y, 0.15)
    const short = mesh(TRAIL_SHORT, flat(tint, 0.6), hand.x, hand.y, 0.155)
    props.add(orb, string, long, short)
    return { side, hand, orb, string, long, short }
  })
  const at = new THREE.Vector3()
  return {
    obj: c.root,
    update(t) {
      c.root.rotation.y = Math.sin(t * 0.6 + ph) * 0.35
      c.root.position.y = Math.abs(Math.sin(t * 2.6)) * 0.03
      heads.forEach(({ side, hand, orb, string, long, short }, k) => {
        const a = t * sp * side + ph + k * Math.PI * 0.5
        at.set(hand.x + Math.cos(a) * 0.3, hand.y + Math.sin(a) * 0.3, 0.16)
        orb.position.copy(at)
        stretch(string, hand, at, 0.006)
        // A torus arc starts at angle 0 and runs counter-clockwise: rotate it so it ends on the head.
        long.rotation.z = side > 0 ? a - 2.2 : a
        short.rotation.z = side > 0 ? a - 0.9 : a
      })
      c.armL.rotation.set(-0.9, 0, -0.9)
      c.armR.rotation.set(-0.9, 0, 0.9)
    },
  }
}

function hoop(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const sp = range(rng, 7, 9)
  const ph = spec.phase
  const ring = new THREE.Mesh(G.torus, stripedToon(pick(rng, [PINK, TANGERINE, LAGOON]), SUN, 10, true))
  ring.name = 'hoop'
  ring.scale.set(0.34, 0.34, 0.4)
  c.body.add(ring)
  return {
    obj: c.root,
    update(t) {
      const a = t * sp + ph
      c.body.position.x = Math.cos(a) * 0.035
      c.body.position.z = Math.sin(a) * 0.025
      ring.position.set(-Math.cos(a) * 0.1, 0.14 + Math.sin(t * 0.7 + ph) * 0.03, -Math.sin(a) * 0.06)
      // Tipped toward the camera more than the mock-up's ±0.12: level, it reads as a line at our size.
      ring.rotation.set(Math.PI / 2 - 0.35 + Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12)
      c.armL.rotation.z = -2.6 + Math.sin(t * 2) * 0.15
      c.armR.rotation.z = 2.6 - Math.sin(t * 2) * 0.15
      c.head.rotation.z = Math.sin(a) * 0.05
    },
  }
}

const STILT = 0.66

/** Walks to and fro on striped stilts; the wrapper keeps the builder's x while the walker moves. */
function stilts(c: Chibi, spec: CharacterSpec): Piece {
  const sp = 0.85 * spec.speed
  const ph = spec.phase
  const span = 0.55
  const wrapper = new THREE.Group()
  wrapper.add(c.root)
  c.legL.visible = c.legR.visible = false
  const legs = apparatus('stilts')
  c.root.add(legs)
  const material = stripedToon(SAND, spec.outfit, 8, false)
  const [left, right] = [-1, 1].map((side) => {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.07, STILT, 0)
    const pole = mesh(G.cyl, material, 0, -STILT / 2, 0)
    pole.scale.set(0.045, STILT, 0.045)
    pivot.add(pole)
    legs.add(pivot)
    return pivot
  })
  c.body.position.y = STILT
  return {
    obj: wrapper,
    // Head and raised arms reach ≈ 1.6 local units: shrunk so they stay under the bars.
    scale: 0.78,
    update(t) {
      const a = t * sp + ph
      c.root.position.x = Math.sin(a) * span
      c.root.rotation.y = (Math.cos(a) >= 0 ? 1 : -1) * 0.5
      const step = Math.sin(t * 4 * sp + ph)
      left.rotation.x = step * 0.32
      right.rotation.x = -step * 0.32
      c.root.position.y = Math.abs(step) * -0.02 + 0.02
      c.armL.rotation.z = -1.25 + step * 0.25
      c.armR.rotation.z = 1.25 + step * 0.25
      c.body.rotation.z = step * 0.06
    },
  }
}

function slackline(c: Chibi, spec: CharacterSpec): Piece {
  const group = apparatus('slackline')
  const sp = 0.45 * spec.speed
  const ph = spec.phase
  const half = 0.72
  const height = 0.36
  for (const side of [-1, 1]) {
    const post = mesh(G.cyl, toon(WOOD), side * half, height / 2 + 0.06, 0)
    post.scale.set(0.03, height + 0.12, 0.03)
    post.rotation.z = -side * 0.12
    group.add(post)
  }
  const lineA = mesh(G.cyl, flat(INK))
  const lineB = mesh(G.cyl, flat(INK))
  group.add(lineA, lineB, c.root)
  const anchorL = new THREE.Vector3(-half, height, 0)
  const anchorR = new THREE.Vector3(half, height, 0)
  const foot = new THREE.Vector3()
  return {
    obj: group,
    update(t) {
      const x = Math.sin(t * sp + ph) * (half - 0.22)
      const tilt = Math.sin(t * 2.3 + ph) * 0.14 + Math.sin(t * 5.1) * 0.05
      foot.set(x, height - 0.1, 0)
      stretch(lineA, anchorL, foot, 0.008)
      stretch(lineB, foot, anchorR, 0.008)
      c.root.position.set(x, height - 0.1, 0)
      c.root.rotation.z = tilt
      c.armL.rotation.z = -1.5 - tilt * 1.5 - Math.sin(t * 3) * 0.15
      c.armR.rotation.z = 1.5 - tilt * 1.5 + Math.sin(t * 3.4) * 0.15
      c.legL.rotation.z = -0.1 + tilt * 0.4
      c.legR.rotation.z = 0.1 + tilt * 0.4
      // The shadow stays on the ground under the walker.
      c.shadow.position.y = -c.root.position.y + 0.01
      c.head.rotation.z = -tilt * 0.5
    },
  }
}

/**
 * Two drummers on either side of a campfire. The second one is an extra, named `drummer` and not
 * `character`: it wears a decorative outfit and never a person colour (FR-019).
 */
function drums(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const group = apparatus('drums')
  const fire = campfire(rng)
  group.add(fire.obj)
  const extra = chibi({ ...spec, outfit: pick(rng, SCENE_OUTFITS), attendee: null, accessory: 'none' }, rng)
  extra.root.name = 'drummer'
  const drummers = [c, extra].map((drummer, k) => {
    const side = k ? 1 : -1
    drummer.root.position.set(side * 0.42, -0.08, -0.05)
    drummer.root.rotation.y = -side * 0.6
    drummer.legL.rotation.x = drummer.legR.rotation.x = -1.4
    const drum = mesh(G.cyl, stripedToon(TERRACOTTA, SUN, 6, false), 0, 0.12, 0.2)
    drum.scale.set(0.1, 0.24, 0.1)
    drummer.root.add(drum)
    group.add(drummer.root)
    return drummer
  })
  const ph = spec.phase
  return {
    obj: group,
    update(t) {
      fire.update(t)
      drummers.forEach((drummer, k) => {
        const b = t * 4.8 * spec.speed + (k * Math.PI) / 2 + ph
        drummer.armL.rotation.set(-0.9 + Math.max(0, Math.sin(b)) * 0.6, 0, -0.1)
        drummer.armR.rotation.set(-0.9 + Math.max(0, -Math.sin(b)) * 0.6, 0, 0.1)
        drummer.head.rotation.x = Math.abs(Math.sin(b)) * 0.15
      })
    },
  }
}

const TRIPOD = 1.4

/** Aerial hoop under a wooden tripod; now and then the performer hangs upside down by the knees. */
function lyra(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  const group = apparatus('lyra')
  const apex = new THREE.Vector3(0, TRIPOD, 0)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5
    const leg = mesh(G.cyl, toon(WOOD))
    stretch(leg, new THREE.Vector3(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.3), apex, 0.02)
    group.add(leg)
  }
  const swing = new THREE.Group()
  swing.position.copy(apex)
  group.add(swing)
  const rope = mesh(G.cyl, flat(DUSK), 0, -0.11, 0)
  rope.scale.set(0.006, 0.22, 0.006)
  const ring = new THREE.Mesh(G.torus, stripedToon(SUN, pick(rng, [PINK, LAGOON, VIOLET]), 12, true))
  ring.scale.set(0.3, 0.3, 0.16)
  ring.position.y = -0.52
  const seat = new THREE.Group()
  seat.position.y = -0.82
  swing.add(rope, ring, seat)
  c.shadow.visible = false
  c.root.position.y = -0.2
  c.root.scale.setScalar(0.85)
  seat.add(c.root)
  const ph = spec.phase
  const period = range(rng, 7, 10)
  return {
    obj: group,
    // The tripod stands 1.4 local units tall: shrunk so its apex stays under the bars.
    scale: 0.8,
    update(t) {
      swing.rotation.z = Math.sin(t * 1.1 + ph) * 0.14
      swing.rotation.y = Math.sin(t * 0.45 + ph) * 0.7
      const u = (((t + ph) % period) + period) % period / period
      const flip = u < 0.5 ? 0 : u < 0.6 ? smooth((u - 0.5) / 0.1) : u < 0.85 ? 1 : 1 - smooth((u - 0.85) / 0.1)
      seat.rotation.x = flip * Math.PI * 0.95
      c.armL.rotation.set(0, 0, -2.75 + flip + Math.sin(t * 2) * 0.1)
      c.armR.rotation.set(0, 0, 2.75 - flip * 2.2 - Math.sin(t * 2.3) * 0.1)
      c.legL.rotation.x = c.legR.rotation.x = -1.45 - flip * 0.3
    },
  }
}

/** The circus act of one character; `rng` draws its apparatus colours, tempo and the extra drummer. */
export function circusPiece(c: Chibi, spec: CharacterSpec, rng: Rng): Piece {
  if (spec.activity === 'juggler') return juggler(c, spec, rng)
  if (spec.activity === 'poi') return poi(c, spec, rng)
  if (spec.activity === 'hoop') return hoop(c, spec, rng)
  if (spec.activity === 'stilts') return stilts(c, spec)
  if (spec.activity === 'slackline') return slackline(c, spec)
  if (spec.activity === 'drums') return drums(c, spec, rng)
  if (spec.activity === 'lyra') return lyra(c, spec, rng)
  return { obj: c.root, update: c.update }
}

// Least room between two acts (scaled world units), and the share of the stage width the troupe spans.
const ACT_GAP = 0.2
const SPREAD = 0.8

/**
 * Big top x in a free stretch between acts (or beside them), never right behind one: an act in front
 * of the patchwork blends into it. `u` is one draw choosing among the stretches wide enough.
 */
function tentX(acts: [number, number][], half: number, tentHalf: number, u: number): number {
  const bounds: [number, number][] = [[-half, 0], ...acts, [half, 0]]
  const free = bounds.slice(1).map(([x, r], i) => {
    const [px, pr] = bounds[i]
    return { from: px + pr, to: x - r }
  })
  const fits = free.filter((gap) => gap.to - gap.from >= tentHalf * 1.6)
  const chosen = fits.length ? fits[Math.floor(u * fits.length)] : free.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a))
  return THREE.MathUtils.clamp((chosen.from + chosen.to) / 2, -half + tentHalf, half - tentHalf)
}

/**
 * Big top at the back, lanterns strung across the whole stage, the troupe side by side on the ring
 * in the order of `CharacterSpec.x` (mock-up `pack()`, gathered instead of spread so a few acts
 * read as a show). `scale` is the characters' scale, so props keep their size relative to them.
 */
export function circusStage(spec: SceneSpec, groups: Map<Prop, THREE.Group>, seed: number, scale: number): KindStage {
  let pieces: Piece[] = []
  let rope: (() => void) | null = null
  const xs = new Map<CharacterSpec, number>()

  const add = (prop: Prop, piece: Piece | THREE.Object3D) => {
    const group = groups.get(prop)
    if (!group) return
    if (piece instanceof THREE.Object3D) group.add(piece)
    else {
      group.add(piece.obj)
      pieces.push(piece)
    }
  }

  return {
    sunX: spec.sunX,
    layout(width) {
      const rng = mulberry32(seed)
      const half = width / 2
      pieces = []
      rope?.()
      rope = null
      for (const group of groups.values()) group.clear()

      // The troupe: slots as wide as each act sweeps, centred near a seeded point, inside the stage.
      const troupe = spec.characters.slice().sort((a, b) => a.x - b.x)
      const reaches = troupe.map((c) => reach(c.activity) * scale)
      const tight = reaches.reduce((sum, r) => sum + 2 * r, 0) + ACT_GAP * scale * Math.max(0, troupe.length - 1)
      // Spread over most of the stage like the mock-up's pack(), but a lone act does not drift away.
      const span = troupe.length > 1 ? Math.max(tight, Math.min(width * SPREAD, tight * 1.8)) : tight
      const room = width - 0.1
      // Too narrow for the whole troupe (a one-day stage): acts overlap but every centre stays in.
      const ends = reaches[0] + reaches[reaches.length - 1]
      const squeeze = troupe.length > 1 ? Math.max(0, Math.min(span, room) - ends) / (tight - ends) : 1
      const used = Math.min(span, room)
      const centre = THREE.MathUtils.clamp(range(rng, -width / 4, width / 4), -half + used / 2 + 0.05, half - used / 2 - 0.05)
      let cursor = centre - used / 2
      xs.clear()
      troupe.forEach((c, i) => {
        const before = i === 0 ? reaches[0] : (reaches[i - 1] + reaches[i] + ACT_GAP * scale) * squeeze
        cursor += before
        xs.set(c, cursor)
      })
      if (troupe.length === 1) xs.set(troupe[0], centre)

      const rx = Math.min(width * 0.32, 2.6 * scale, half - Math.abs(centre) - 0.05)
      const ring = circusRing(Math.max(rx, 0.1), 1.1)
      ring.position.set(centre, 0, -0.2)
      add('ring', ring)

      const top = hippieTent(rng)
      const tentHalf = 0.75 * scale
      top.obj.scale.setScalar(0.95 * scale)
      top.obj.position.set(tentX(troupe.map((c, i) => [xs.get(c) ?? 0, reaches[i]]), half, tentHalf, rng()), 0, -1.75)
      add('bigTop', top)

      const string = festoon(rng, -half + 0.1, half - 0.1, 1.22 * scale, 0.45 * scale, 0.16 * scale)
      string.obj.position.z = -1.25
      rope = string.dispose
      add('festoon', string)
      for (const side of [-1, 1]) {
        const pole = mesh(G.cyl, toon(WOOD), side * (half - 0.1), 0.61 * scale, -1.25)
        pole.scale.set(0.022 * scale, 1.22 * scale, 0.022 * scale)
        add('festoon', pole)
      }
    },
    characterX: (character) => xs.get(character) ?? 0,
    update(t) {
      for (const piece of pieces) piece.update(t)
    },
    dispose() {
      rope?.()
    },
  }
}
