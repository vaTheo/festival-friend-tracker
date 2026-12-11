// A 003 stage (BuiltScene) as a renderer StageView (006 T105), so the 003 scenes keep running on the
// new renderer until T108 swaps the overlay to the living stages and deletes this file with
// build-scene.ts. Its whole picture is live (the still part stays empty); its frozen picture is the
// scene posed at `spec.stillTime`. It also plays its gags, which the 003 renderer did.
import * as THREE from 'three'
import type { Gag, SceneSpec } from '@/domain/scene-spec'
import { reportGag } from '@/features/scenes/gag-mirror'
import { gagPlayerOf, playingGag, type GagPlayer } from './activities/gags'
import type { StageSize } from './background'
import { buildScene, type BuiltScene } from './build-scene'
import type { StageView } from './renderer'

export interface LegacyStage extends StageView {
  readonly built: BuiltScene
  readonly spec: SceneSpec
  /** Wears `next` in place when only the outfits differ (R4); false when only a rebuild can show it. */
  retint(next: SceneSpec): boolean
  /** Not drawn live this frame: its gag ends. */
  rest(): void
  dispose(): void
}

class Legacy implements LegacyStage {
  readonly still = new THREE.Group()
  readonly live = new THREE.Group()
  readonly camera: THREE.OrthographicCamera
  stillDirty = true
  spec: SceneSpec
  readonly built: BuiltScene
  private size: StageSize
  private player: GagPlayer | null
  // The gag mirrored for this stage (retint ends it before the spec changes).
  private shown: Gag | null = null

  constructor(spec: SceneSpec, size: StageSize | undefined) {
    this.spec = spec
    this.built = buildScene(spec, size)
    this.size = size ? { ...size } : { width: 0, height: 0, freeHeight: 0 }
    this.camera = this.built.camera
    this.player = gagPlayerOf(this.built.scene.children) ?? null
    this.still.name = 'still'
    this.live.name = 'live'
    this.live.add(this.built.scene, this.built.instances.group)
  }

  layout(size: StageSize) {
    const last = this.size
    if (last.width === size.width && last.height === size.height && last.freeHeight === size.freeHeight) return
    this.size = { ...size }
    this.built.setSize(size)
    this.stillDirty = true
  }

  pose(time: number, still = false) {
    this.gag(still ? null : time)
    this.built.update(time, still)
    this.built.scene.updateMatrixWorld()
    this.built.instances.sync()
  }

  paintStill(draw: (root: THREE.Object3D, camera: THREE.Camera) => void) {
    draw(this.still, this.camera)
    this.stillDirty = false
  }

  retint(next: SceneSpec): boolean {
    // A gag mirrored under the old spec ends there before the new one may start it.
    this.gag(null)
    if (!this.built.retint(next)) return false
    this.spec = next
    this.stillDirty = true
    return true
  }

  rest() {
    this.gag(null)
  }

  dispose() {
    this.gag(null)
    this.built.dispose()
  }

  /** Starts, moves or stops the gag for a draw at `time` (null: still, no gag). */
  private gag(time: number | null) {
    const player = this.player
    if (!player) return
    const now = time === null ? null : playingGag(player.spec.gags, time)
    player.set(now)
    const kind = now?.kind ?? null
    if (kind === this.shown) return
    this.shown = kind
    reportGag(player.spec, kind)
  }
}

/** The 003 stage of `spec`, built at `size` when known (one layout, P04). */
export function createLegacyStage(spec: SceneSpec, size?: StageSize): LegacyStage {
  return new Legacy(spec, size)
}
