// Frame-time governor of the scenes (003 R11, FR-026): an exponential moving average of frame cost
// (draw time, or how late the frame came) steps detail down when it stays over budget. Pure (no
// three, no DOM) so Vitest drives it.

export type DetailLevel = 0 | 1 | 2

export interface Detail {
  /** `SceneInput.maxCharacters`; undefined keeps the kind's count rule (up to 28 dancers, T081). */
  maxCharacters: number | undefined
  fps: number
  /** rAF frames closer than this are skipped: just under one period, so rAF jitter never drops one. */
  frameMs: number
  /** Level 2: still mode, one frame per layout change. */
  still: boolean
}

export interface Governor {
  /**
   * Records one animated frame: its draw time in ms and, within a running loop, the ms since the
   * previous animated frame. Returns the level after it.
   */
  record(drawMs: number, gapMs?: number): DetailLevel
  readonly level: DetailLevel
}

const BUDGET_MS = 12
// An average this far over budget when the streak completes skips level 1: capping characters cannot
// rescue such a device, and rebuilding every scene with 3 characters is one more long frame (T061).
const SEVERE_MS = 4 * BUDGET_MS
const FRAMES_OVER = 30
// ~10-frame memory, seeded at 0: a lone shader-compile spike decays within a few frames.
const ALPHA = 0.1

// Level 1 keeps 3 characters whatever the kind: T081's crowds (up to 28) are the first thing a slow
// device sheds, and the spec keeps the crowd's first characters, so the stage does not reshuffle.
// The circus drummer (R19 note j) stays outside maxCharacters: at most one extra chibi, and only
// when a drums act is among the capped troupe, so level 1 draws 4 chibis at worst.
const DETAILS: Record<DetailLevel, Detail> = {
  0: { maxCharacters: undefined, fps: 30, frameMs: 32, still: false },
  1: { maxCharacters: 3, fps: 20, frameMs: 48, still: false },
  2: { maxCharacters: 3, fps: 0, frameMs: Infinity, still: true },
}

export function detailOf(level: DetailLevel): Detail {
  return DETAILS[level]
}

export function createGovernor(): Governor {
  let level: DetailLevel = 0
  let ema = 0
  let over = 0
  return {
    record(drawMs, gapMs) {
      // T061: software GL rasterises outside the timed draw, so lateness is cost too, and a frame
      // that covered several periods counts for each (30 frames of 600 ms would take 18 s).
      const { frameMs } = DETAILS[level]
      const late = gapMs === undefined ? 0 : gapMs - frameMs
      const periods = gapMs === undefined ? 1 : Math.max(1, Math.floor(gapMs / frameMs))
      ema += ALPHA * (Math.max(drawMs, late) - ema)
      over = ema > BUDGET_MS ? over + periods : 0
      // Only ever down: stepping back up would oscillate between levels within a session.
      if (over >= FRAMES_OVER && level < 2) {
        level = level === 0 && ema <= SEVERE_MS ? 1 : 2
        // The new level is judged on its own frames, not on the average the old one left.
        ema = 0
        over = 0
      }
      return level
    },
    get level() {
      return level
    },
  }
}
