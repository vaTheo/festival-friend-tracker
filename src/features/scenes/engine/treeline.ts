// Sun clearing and treeline (006, 014 T3): tall back decor stays out of the sky's sun or moon, and a
// quick seeded treeline fills the back of a stage.
import * as THREE from 'three'
import type { SceneSky } from '@/domain/golden-hour'
import { pick, range, type Rng } from '@/domain/seed'
import { sunRadiusPx } from './background'
import type { Bounds } from './scenario'
import { hill, pine, place, scatter, tree } from './scenery'

/** Ground x range in front of the sky's sun or moon, widened by `margin` (about a tree's half crown). */
type SunGap = readonly [number, number]

/** Widest share of the stage width a sun clearing may take: narrow cells keep most of their back decor (R5). */
export const SUN_GAP_MAX_SHARE = 0.4

/**
 * Where the scene's sun or moon sits, as a world x range: tall back decor (trees, tents) stays out of
 * it so the disc shows on every festival seed (014 T3). The camera only tilts about x, so screen x maps
 * straight to world x. Capped at SUN_GAP_MAX_SHARE of the width: on a ~90 px phone day cell the disc
 * may then sit partly behind trees.
 */
export function sunGap(bounds: Bounds, sky: SceneSky, margin = 0.5): SunGap {
  const x = (sky.sunX - 0.5) * bounds.width
  const r = Math.min(sunRadiusPx(bounds.heightPx, bounds.freeHeightPx) / bounds.pxPerUnit + margin, (bounds.width * SUN_GAP_MAX_SHARE) / 2)
  return [x - r, x + r]
}

/**
 * Moves the children of `group` standing outside `gap` (all of them when `gap` is null) to `parent`,
 * marked `userData.sunClear` so tests can check the clearing.
 */
export function addOutside(parent: THREE.Object3D, group: THREE.Object3D, gap: SunGap | null): void {
  for (const child of [...group.children]) {
    if (gap && child.position.x >= gap[0] && child.position.x <= gap[1]) continue
    child.userData.sunClear = true
    parent.add(child)
  }
}

/** A pine or a round tree, for the treeline. */
function treelineTree(rng: Rng): THREE.Group {
  return rng() < 0.45 ? pine(rng, range(rng, 1.2, 1.8)) : tree(rng, range(rng, 1.1, 1.6))
}

/**
 * A quick dense treeline: hills at the horizon, then trees and pines from `z0` back to `z1` across
 * x0..x1 (about one every `every` world units). The cheapest way to fill the back of a stage.
 * `hills` is the scene's hill mix (its sky's `hills`, 014), `null` for none; no tree stands in `gap`
 * (the sun's place: the same seeded trees elsewhere).
 */
export function treeline(parent: THREE.Object3D, rng: Rng, x0: number, x1: number, z0 = -1.5, z1 = -2.2, every = 0.6, hills: readonly string[] | null = null, gap: SunGap | null = null): void {
  if (hills) {
    for (let x = x0 - 1; x < x1 + 1; x += range(rng, 1.6, 2.6)) parent.add(place(hill(range(rng, 2, 3.2), range(rng, 0.45, 0.8), pick(rng, hills)), x, -2.3))
  }
  const trees = new THREE.Group()
  scatter(trees, rng, Math.max(2, Math.round((x1 - x0) / every)), x0, x1, z1, z0, treelineTree)
  addOutside(parent, trees, gap)
}
