// The aligned frame loop (006 R8): every stage of every loop shares one beat, and scene time is the
// start of that beat.

interface FrameLoop {
  start(): void
  stop(): void
  /**
   * A frame was drawn outside the loop (a layout change): it counts for the beat of the latest rAF
   * frame. In rAF time, never performance.now: the two may run on different clocks (the perf bench pins one).
   */
  touch(): void
  /** The beat of the latest rAF frame is already drawn: a redraw now can wait (P02). */
  recent(): boolean
}

// Longer than this between two loop frames is a resumed tab or a jumped clock, not slowness.
const RESUME_GAP_MS = 1000

/** Scene time in seconds at the start of the beat of `fps` holding `nowMs`: every stage on that rate shares it (R9). */
export function beatTime(nowMs: number, fps: number): number {
  return Math.floor((nowMs * fps) / 1000) / fps
}

const beatOf = (now: number, rate: number) => Math.floor((now * rate) / 1000)

/**
 * rAF loop on an aligned beat (006 R8, opt `alignticks`): a frame is drawn when `floor(now / period)`
 * changes, the period read from `fps()` every frame (12 ambient, 30 while a stage is hovered), so every
 * stage of every loop shares one beat. `frame` gets the rAF timestamp (never `Date.now()`, frozen in
 * e2e) and the ms since the previous frame it ran, undefined on the first frame after `start()` and
 * after a gap over 1 s (003 T071: one `page.clock.fastForward` must not read as dozens of late frames).
 */
export function createFrameLoop(frame: (now: number, gapMs?: number) => void, fps: () => number): FrameLoop {
  let id = 0
  let last = -Infinity
  // rAF time of the latest frame the loop saw, drawn or skipped.
  let seen = -Infinity
  // Beat (and the rate it was counted at) last drawn, by the loop or a layout draw.
  let beat = NaN
  let beatFps = NaN
  const tick = (now: number) => {
    id = requestAnimationFrame(tick)
    seen = now
    const rate = fps()
    const current = beatOf(now, rate)
    if (current === beat && rate === beatFps) return
    beat = current
    beatFps = rate
    const gap = now - last <= RESUME_GAP_MS ? now - last : undefined
    last = now
    frame(now, gap)
  }
  return {
    start() {
      if (!id) id = requestAnimationFrame(tick)
    },
    stop() {
      cancelAnimationFrame(id)
      id = 0
      // A resumed loop must not report the pause as one late frame.
      last = -Infinity
      seen = -Infinity
      beat = NaN
      beatFps = NaN
    },
    touch() {
      if (seen === -Infinity) return
      last = Math.max(last, seen)
      beatFps = fps()
      beat = beatOf(seen, beatFps)
    },
    recent() {
      return seen !== -Infinity && beatOf(seen, fps()) === beat && fps() === beatFps
    },
  }
}
