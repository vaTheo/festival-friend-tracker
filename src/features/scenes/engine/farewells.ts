// Chained farewells (006 T110, FR-008): a change still saying goodbye when a newer one comes is built
// again, as it was right after it, on a root of its own; only its leavers are shown, so they walk on
// exactly as before instead of vanishing. The living stage owns the builds; this module picks and poses them.
import type * as THREE from 'three'
import { farewellRunning, type PeopleChange } from '@/domain/scene-people'
import type { Character, Click, Stage } from './scenario'

/** An earlier change's farewell build, running beside the current cast. */
export interface Farewell {
  change: PeopleChange
  root: THREE.Group
  stage: Stage
  leavers: Character[]
}

export interface Chained {
  /** The earlier change, its own chain dropped (it is built alone). */
  change: PeopleChange
  /** Person ids right after it: the newer change's `previous`. */
  after: readonly string[]
}

/** The changes chained under `change` that have leavers and whose farewell still runs at `time`. */
export function runningChained(change: PeopleChange | null, time: number): Chained[] {
  const found: Chained[] = []
  // The cast right after a chained change is the `previous` of the change that chained it.
  let newer = change
  while (newer?.chained) {
    const older: PeopleChange = newer.chained
    if (older.left.length > 0 && farewellRunning(older, time)) found.push({ change: { ...older, chained: null }, after: newer.previous })
    newer = older
  }
  return found
}

/**
 * Poses the running farewells at `time` on their own clocks, only their leavers shown, and returns
 * them; an ended one is disposed and taken out of the graph (no more posing, a smaller cast batch).
 */
export function poseFarewells(farewells: readonly Farewell[], time: number, clicks: readonly Click[]): Farewell[] {
  const running: Farewell[] = []
  for (const farewell of farewells) {
    if (!farewellRunning(farewell.change, time)) {
      disposeFarewell(farewell)
      continue
    }
    farewell.stage.update(time, clicks)
    // The scene's own props in the copy stay hidden: only the leavers walk on.
    for (const child of farewell.root.children) child.visible = farewell.leavers.some((leaver) => leaver.root === child)
    running.push(farewell)
  }
  return running
}

export function disposeFarewell(farewell: Farewell) {
  farewell.stage.dispose?.()
  farewell.root.removeFromParent()
}
