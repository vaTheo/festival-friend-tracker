// Frame-time governor of the scenes (003 R11, 006 R8): an exponential moving average of each frame's
// cost (draw time, or how late the frame came) as a share of the frame period in force (12 ambient,
// 30 hovered) turns the scenes still when it stays over budget. Also the graphics-loss retry cap
// (006 R6). Pure (no three, no DOM) so Vitest drives it.

/** 0: animated; 2: still mode (level 1, 3 characters at 20 fps, is gone: it broke one character per friend, FR-001). */
export type DetailLevel = 0 | 2

/** Every visible scene animates on this shared beat (FR-035). */
export const AMBIENT_FPS = 12
/** The scene under the mouse. */
export const HOVER_FPS = 30

export interface Detail {
  ambientFps: number
  hoverFps: number
  /** Level 2: still mode, one frame per layout change. */
  still: boolean
}

export interface Governor {
  /**
   * Records one animated frame: its draw time, the frame period in force and, within a running loop,
   * the ms since the previous animated frame (all in ms). Returns the level after it.
   */
  record(drawMs: number, periodMs: number, gapMs?: number): DetailLevel
  readonly level: DetailLevel
}

// Share of the period a frame may cost: about 33 ms of an ambient frame, 13 ms of a hovered one.
const BUDGET = 0.4
// Page time of frames over budget, back to back, before the scenes go still.
const OVER_MS = 2000
// ~10-frame memory, seeded at 0: a lone shader-compile spike decays within a few frames.
const ALPHA = 0.1

const DETAILS: Record<DetailLevel, Detail> = {
  0: { ambientFps: AMBIENT_FPS, hoverFps: HOVER_FPS, still: false },
  2: { ambientFps: 0, hoverFps: 0, still: true },
}

export function detailOf(level: DetailLevel): Detail {
  return DETAILS[level]
}

export function createGovernor(): Governor {
  let level: DetailLevel = 0
  let ema = 0
  let over = 0
  return {
    record(drawMs, periodMs, gapMs) {
      // T061: software GL rasterises outside the timed draw, so lateness is cost too, and a frame
      // that covered several periods counts for all of its time.
      const late = gapMs === undefined ? 0 : gapMs - periodMs
      ema += ALPHA * (Math.max(drawMs, late) / periodMs - ema)
      over = ema > BUDGET ? over + (gapMs ?? periodMs) : 0
      // Only ever down: stepping back up would oscillate within a session.
      if (over >= OVER_MS) level = 2
      return level
    },
    get level() {
      return level
    },
  }
}

/** What a graphics loss leads to (data-model "State transitions"). */
export type LossStep = 'restore' | 'no-antialias' | 'unsupported'

/** Losses further apart than this are unrelated: the count starts again. */
export const LOSS_WINDOW_MS = 60_000

export interface LossHistory {
  /** Records a loss at `nowMs`: the 1st restores as is, the 2nd within the window without antialiasing, the 3rd gives up. */
  record(nowMs: number): LossStep
}

/** Kept by the overlay across engines: a restart without antialiasing is a new engine on a new canvas. */
export function createLossHistory(): LossHistory {
  let times: number[] = []
  return {
    record(nowMs) {
      times = [...times.filter((at) => nowMs - at <= LOSS_WINDOW_MS), nowMs]
      return times.length === 1 ? 'restore' : times.length === 2 ? 'no-antialias' : 'unsupported'
    },
  }
}
