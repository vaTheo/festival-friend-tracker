// Small toon animals (006, spike shared/scenery.ts): simple, never human-like. Built at the origin on
// y = 0, in PROFILE facing screen right (+x), except the owl and the frog, which face the camera.
// About 0.15 (frog) to 0.45 (goose) world units tall. Plain toon parts: they merge in a backdrop.
import * as THREE from 'three'
import { ANIMAL_COLOURS, BEAK, BUTTERFLY_SPOT, DOG_EAR, EYE, FROG_MOUTH, OWL_BELLY, WHITE, type AnimalKind } from '@/domain/golden-hour'
import { G, mesh, toon } from './characters'

export type { AnimalKind }
export const ANIMAL_KINDS: readonly AnimalKind[] = ['bird', 'duck', 'dog', 'cat', 'frog', 'goose', 'owl', 'butterfly']

/** Radius of G.ball: sized parts divide by it. */
const R_BALL = 0.055

function blobPart(group: THREE.Group, colour: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, roll = 0): THREE.Mesh {
  const m = mesh(G.ball, toon(colour), x, y, z)
  m.scale.set(rx / R_BALL, ry / R_BALL, rz / R_BALL)
  m.rotation.z = roll
  group.add(m)
  return m
}

function stick(group: THREE.Group, colour: string, x: number, y: number, z: number, r: number, h: number, roll = 0): THREE.Mesh {
  const m = mesh(G.cyl, toon(colour), x, y, z)
  m.scale.set(r, h, r)
  m.rotation.z = roll
  group.add(m)
  return m
}

function spike(group: THREE.Group, colour: string, x: number, y: number, z: number, r: number, h: number, roll = 0): THREE.Mesh {
  const m = mesh(G.cone, toon(colour), x, y, z)
  m.scale.set(r, h, r)
  m.rotation.z = roll
  group.add(m)
  return m
}

function eye(group: THREE.Group, x: number, y: number, z = 0.03, r = 0.012): THREE.Mesh {
  return blobPart(group, EYE, x, y, z, r)
}

const LEGS_DOG = [[0.1, 0.045], [0.1, -0.045], [-0.1, 0.045], [-0.1, -0.045]] as const
const LEGS_CAT = [[0.08, 0.035], [0.08, -0.035], [-0.08, 0.035], [-0.08, -0.035]] as const

function dog(g: THREE.Group, colour: string): void {
  blobPart(g, colour, 0, 0.17, 0, 0.16, 0.085, 0.08)
  for (const [x, z] of LEGS_DOG) stick(g, colour, x, 0.06, z, 0.022, 0.12)
  blobPart(g, colour, 0.16, 0.28, 0, 0.075)
  blobPart(g, colour, 0.235, 0.255, 0, 0.045, 0.035, 0.04)
  blobPart(g, EYE, 0.28, 0.265, 0, 0.016)
  blobPart(g, DOG_EAR, 0.14, 0.3, 0.06, 0.03, 0.06, 0.015, 0.25)
  eye(g, 0.2, 0.3, 0.055)
  stick(g, colour, -0.18, 0.24, 0, 0.018, 0.12, 0.7)
}

function cat(g: THREE.Group, colour: string): void {
  blobPart(g, colour, 0, 0.13, 0, 0.13, 0.065, 0.06)
  for (const [x, z] of LEGS_CAT) stick(g, colour, x, 0.045, z, 0.018, 0.09)
  blobPart(g, colour, 0.13, 0.22, 0, 0.06)
  spike(g, colour, 0.11, 0.285, 0.025, 0.022, 0.05)
  spike(g, colour, 0.15, 0.285, -0.015, 0.022, 0.05)
  eye(g, 0.165, 0.23, 0.045, 0.01)
  // Tail curling up.
  stick(g, colour, -0.15, 0.2, 0, 0.014, 0.16, 0.35)
  blobPart(g, colour, -0.18, 0.28, 0, 0.02)
}

function duck(g: THREE.Group, colour: string): void {
  blobPart(g, colour, 0, 0.075, 0, 0.11, 0.07, 0.08)
  spike(g, colour, -0.11, 0.11, 0, 0.03, 0.06, 0.9)
  blobPart(g, colour, 0.08, 0.17, 0, 0.05)
  blobPart(g, BEAK, 0.135, 0.162, 0, 0.035, 0.012, 0.022)
  eye(g, 0.095, 0.185, 0.04, 0.01)
}

function goose(g: THREE.Group, colour: string): void {
  blobPart(g, colour, 0, 0.15, 0, 0.14, 0.08, 0.09)
  spike(g, colour, -0.14, 0.18, 0, 0.035, 0.07, 0.9)
  stick(g, BEAK, 0.03, 0.04, 0.03, 0.012, 0.09)
  stick(g, BEAK, -0.03, 0.04, -0.03, 0.012, 0.09)
  stick(g, colour, 0.1, 0.26, 0, 0.026, 0.2, -0.2)
  blobPart(g, colour, 0.125, 0.37, 0, 0.042)
  blobPart(g, BEAK, 0.175, 0.36, 0, 0.035, 0.013, 0.02)
  eye(g, 0.14, 0.385, 0.035, 0.009)
}

function bird(g: THREE.Group, colour: string): void {
  blobPart(g, colour, 0, 0.055, 0, 0.055, 0.042, 0.042)
  blobPart(g, colour, 0.04, 0.1, 0, 0.032)
  spike(g, BEAK, 0.08, 0.1, 0, 0.011, 0.03, -Math.PI / 2)
  blobPart(g, colour, -0.065, 0.075, 0, 0.035, 0.01, 0.022, 0.5)
  blobPart(g, BUTTERFLY_SPOT, 0.01, 0.045, 0.03, 0.03, 0.022, 0.015)
  eye(g, 0.055, 0.11, 0.026, 0.008)
}

/** Faces the camera: round body, two big eye discs, ear tufts, small beak. */
function owl(g: THREE.Group, colour: string): void {
  blobPart(g, colour, 0, 0.12, 0, 0.075, 0.11, 0.07)
  blobPart(g, OWL_BELLY, 0, 0.1, 0.045, 0.05, 0.07, 0.03)
  for (const s of [-1, 1]) {
    blobPart(g, WHITE, s * 0.03, 0.17, 0.055, 0.025, 0.025, 0.012)
    blobPart(g, EYE, s * 0.03, 0.17, 0.067, 0.012)
    spike(g, colour, s * 0.045, 0.235, 0, 0.018, 0.045, -s * 0.3)
  }
  spike(g, BEAK, 0, 0.145, 0.07, 0.01, 0.025, Math.PI)
}

/** Faces the camera: squat body, eye bumps on top, folded back legs. */
function frog(g: THREE.Group, colour: string): void {
  blobPart(g, colour, 0, 0.045, 0, 0.075, 0.045, 0.065)
  for (const s of [-1, 1]) {
    blobPart(g, colour, s * 0.035, 0.088, 0.02, 0.024)
    blobPart(g, EYE, s * 0.035, 0.093, 0.04, 0.011)
    blobPart(g, colour, s * 0.075, 0.025, -0.01, 0.035, 0.022, 0.05)
  }
  blobPart(g, FROG_MOUTH, 0, 0.04, 0.062, 0.03, 0.006, 0.006)
}

/** Wings open facing the camera, at flower height (its origin is the ground under it). */
function butterfly(g: THREE.Group, colour: string): void {
  const y = 0.42
  stick(g, EYE, 0, y, 0.005, 0.008, 0.07)
  for (const s of [-1, 1]) {
    blobPart(g, colour, s * 0.04, y + 0.02, 0, 0.042, 0.035, 0.006, s * 0.4)
    blobPart(g, BUTTERFLY_SPOT, s * 0.032, y - 0.025, 0, 0.026, 0.022, 0.006, -s * 0.3)
  }
}

const BUILDERS: Record<AnimalKind, (g: THREE.Group, colour: string) => void> = { dog, cat, duck, goose, bird, owl, frog, butterfly }

/**
 * A small toon animal of `kind`, body in `colour`. Profile facing screen right;
 * `place(a, x, z, scale, Math.PI)` faces it left, a yaw of ±0.4 shows a bit more of it.
 */
export function animal(kind: AnimalKind, colour: string = ANIMAL_COLOURS[kind]): THREE.Group {
  const g = new THREE.Group()
  g.name = `animal-${kind}`
  BUILDERS[kind](g, colour)
  return g
}
