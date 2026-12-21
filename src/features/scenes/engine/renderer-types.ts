// The draw model shared by the renderer and the engine: what a stage gives to be drawn, one item of a
// frame, the renderer's surface, and the renderer's own bookkeeping shapes.
import type * as THREE from 'three'
import type { StageBox } from '@/domain/stage-layout'
import type { StageSize } from './background'
import type { Detail, DetailLevel } from './governor'
import type { PickHooks } from './picking'
import type { StillPicture } from './still-picture'

/**
 * What the renderer draws of one stage (the living stage fits as is). `still` is painted into the
 * still picture by `paintStill`; `live` is rendered over it after `pose`.
 */
export interface StageView {
  readonly camera: THREE.Camera
  readonly still: THREE.Object3D
  readonly live: THREE.Object3D
  /** The still picture no longer matches `still`: paint it before the next blit. */
  readonly stillDirty: boolean
  /** Moves on every cast build (a new look, a newcomer): a frozen picture of an older cast is stale. */
  readonly castVersion: number
  /** Fits to `size` (CSS px); a no-op for the same size. */
  layout(size: StageSize): void
  /** Poses the live part at scene time `time` (matrices and instances synced); `still`: for a frozen picture. */
  pose(time: number, still?: boolean): void
  /** Lets `draw` render the still part (posed, matrices updated). */
  paintStill(draw: (root: THREE.Object3D, camera: THREE.Camera) => void): void
}

export interface DrawItem {
  /** The stage key (`festivalId:segment`), as the overlay markers use it. */
  key: string
  box: StageBox
  freeHeight: number
  view: StageView
  /** Scene time of its frozen picture. */
  stillTime: number
  /**
   * A cross-fade in flight: `from` is still drawn live under `view`'s frozen picture, which
   * comes in at opacity `mix` (0 to 1, set by the engine each frame).
   */
  fade?: { from: StageView; mix: number }
}

/** Scene time of an item in this frame; null: its frozen picture. */
export type TimeOf = (item: DrawItem) => number | null

export interface StageRenderer {
  /**
   * Draws every item; `timeOf` null draws each frozen. `periodMs`: frame period in force (governor
   * budget); `gapMs`: ms since the previous loop frame. Returns the drawn count.
   */
  draw(items: readonly DrawItem[], viewTop: number, timeOf: TimeOf | null, periodMs?: number, gapMs?: number): number
  /**
   * Compiles every program the stages draw (still and frozen paints into a target, live and blit on
   * the canvas), so a kind first scrolled into view compiles nothing mid-scroll. Returns a
   * promise when the GPU links in parallel (KHR_parallel_shader_compile): draw once it settles.
   */
  compile(stages: readonly Pick<DrawItem, 'view' | 'stillTime'>[]): Promise<void> | null
  /** Items with some part inside the canvas below `viewTop`; cached per items, viewTop and size. */
  visibleCount(items: readonly DrawItem[], viewTop: number): number
  /** Some part of `box` is inside the canvas below `viewTop` (no layout read). */
  visible(box: StageBox, viewTop: number): boolean
  /** Visible stages the last draw drew directly, their still not painted yet (paints per draw spent). */
  readonly unpainted: number
  /** Canvas size in CSS pixels, as last observed. */
  readonly width: number
  readonly height: number
  /** What the governor allows now: rates, still mode. */
  readonly detail: Detail
  /** The context has WEBGL_multi_draw: stages batch their cast. */
  readonly multiDraw: boolean
  dispose(): void
}

export interface StageRendererOptions {
  /** Default true; false after a second graphics loss. */
  antialias?: boolean
  /** Called once on the step to still mode. */
  onDetail?(level: DetailLevel): void
  /** The canvas changed size (its buffer is cleared): draw again. */
  onResize?(): void
  /** Picking added to the `__fftSceneInfo` hook (automation only). */
  info?: PickHooks
}

/** The part of a stage box inside the drawable area, in CSS pixels. */
export interface Area {
  left: number
  right: number
  top: number
  bottom: number
}

/** One stage's still picture and what it was painted for. */
export interface Painted {
  still: StillPicture
  /** Device size of the picture. */
  width: number
  height: number
  /** The live part is in it, posed at `stillTime`. */
  frozen: boolean
  stillTime: number
  /** `castVersion` of the cast frozen into it. */
  cast: number
}
