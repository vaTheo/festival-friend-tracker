// La parade, what one build of the cast holds (spike scenarios/parade.ts build closure): the group
// model, the characters, the marks and the props of the act; the posing modules read it every frame.
import type * as THREE from 'three'
import type { Bounds, Character } from '@/features/scenes/engine/scenario'
import type { Loop } from './dragon'
import type { Group } from './group'

export interface Marks {
  bang: THREE.Mesh
  bang2: THREE.Mesh
  huh: THREE.Mesh
  huh2: THREE.Mesh
  heart: THREE.Mesh
  note: THREE.Mesh
}

/** Drum, cymbals and baton of the one-person band and the duo. */
export interface BandProps {
  drum: THREE.Group
  cymbals: THREE.Object3D[]
  roller: THREE.Group | null
  stick: THREE.Group | null
  /** The drummer who already had the drum keeps it through a change (1 -> 2, 2 -> 1). */
  keepsDrum: boolean
}

/** One fabric dragon: poles and links (one instanced draw), joints, head, tail. */
export interface Dragon {
  fabric: THREE.InstancedMesh
  head: THREE.Group
  tail: THREE.Group
  /** Pole-top height the fabric walks at (under the bars). */
  H: number
}

export interface LiveDragon extends Dragon {
  joints: THREE.InstancedMesh
  /** The fruit of the snack (3-5 only). */
  fruit: THREE.Mesh | null
  loop: Loop
}

export interface Leaver {
  c: Character
  /** Its index in the old cast. */
  was: number
}

export interface ParadeState {
  b: Bounds
  g: Group
  characters: Character[]
  leavers: Leaver[]
  marks: Marks
  band: BandProps | null
  dragon: LiveDragon | null
  /** Old band props on whoever still has them after a change of act: they shrink away. */
  oldBand: { o: THREE.Object3D; s: number }[]
  /** A dragon nobody carries any more after a change of act: it drops and folds away. */
  dropped: Dragon | null
}
