// Frame-time governor of the scenes (003 R11, FR-026): an exponential moving average of draw cost
// steps detail down when it stays over budget. Pure (no three, no DOM) so Vitest drives it.

export type DetailLevel = 0 | 1 | 2

export interface Detail {
  /** `SceneInput.maxCharacters`; undefined keeps the stage cap (6, card stage 8). */
  maxCharacters: number | undefined
  fps: number
  /** rAF frames closer than this are skipped: just under one period, so rAF jitter never drops one. */
  frameMs: number
  /** Level 2: still mode, one frame per layout change. */
  still: boolean
}

export interface Governor {
  /** Records the cost of one animated draw in ms; returns the level after it. */
  record(ms: number): DetailLevel
  readonly level: DetailLevel
}

const BUDGET_MS = 12
const FRAMES_OVER = 30
// ~10-frame memory, seeded at 0: a lone shader-compile spike decays within a few frames.
const ALPHA = 0.1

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
    record(ms) {
      ema += ALPHA * (ms - ema)
      over = ema > BUDGET_MS ? over + 1 : 0
      // Only ever down: stepping back up would oscillate between levels within a session.
      if (over >= FRAMES_OVER && level < 2) {
        level = level === 0 ? 1 : 2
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
