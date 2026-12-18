import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { beatTime, createFrameLoop } from '@/features/scenes/engine/frame-loop'

// 006 R8, R9 (opt `alignticks`): one frame loop for the single surface. A frame is drawn when the beat
// `floor(now / period)` changes, not on a `now - last` threshold (which gave 10.7 fps instead of 12),
// so every stage shares one beat; the period follows the rate in force (12 ambient, 30 hovered).
// rAF is a stand-in driven in rAF time.

let frames: FrameRequestCallback[] = []

/** Runs the queued rAF callbacks at `at` ms. */
function frameAt(at: number) {
  const queued = frames
  frames = []
  for (const callback of queued) callback(at)
}

/** rAF frames of a 60 Hz display from `from` to `to` ms (inclusive). */
function display(from: number, to: number) {
  for (let i = 0; from + (i * 1000) / 60 <= to; i++) frameAt(from + (i * 1000) / 60)
}

beforeEach(() => {
  frames = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = []
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('beatTime', () => {
  // Given a clock in ms and a rate
  // When the scene time is read
  // Then it is the start of the current beat, in seconds: every stage on that rate shares it
  test('quantises the clock to the beat of the rate', () => {
    expect(beatTime(1000, 12)).toBe(1)
    expect(beatTime(1082, 12)).toBe(1)
    expect(beatTime(1084, 12)).toBeCloseTo(13 / 12, 9)
    expect(beatTime(1034, 30)).toBeCloseTo(31 / 30, 9)
  })
})

describe('createFrameLoop slots (alignticks)', () => {
  // Given the loop at 12 pictures a second on a 60 Hz display
  // When one second of display frames runs
  // Then exactly 12 frames are drawn, each the first display frame of a new beat floor(now / 83.33)
  test('draws once per beat, 12 a second', () => {
    const drawn: number[] = []
    const loop = createFrameLoop((now) => drawn.push(now), () => 12)
    loop.start()
    display(1000, 1999)
    loop.stop()
    expect(drawn).toHaveLength(12)
    const beats = drawn.map((at) => Math.floor((at * 12) / 1000))
    expect(new Set(beats).size).toBe(12)
    for (const at of drawn) expect(Math.floor(((at - 1000 / 60) * 12) / 1000)).toBeLessThan(Math.floor((at * 12) / 1000))
  })

  // Given two loops started at different moments
  // When the display runs
  // Then both draw on the same display frames: the beat is aligned on the clock, not on the start
  test('two loops share one beat whatever their start', () => {
    const a: number[] = []
    const b: number[] = []
    const first = createFrameLoop((now) => a.push(now), () => 12)
    first.start()
    display(1000, 1300)
    const second = createFrameLoop((now) => b.push(now), () => 12)
    second.start()
    display(1300 + 1000 / 60, 2000)
    expect(b.length).toBeGreaterThan(5)
    // The late loop's first frame is its start; from its second on, both draw on the same frames.
    expect(b.slice(1)).toEqual(a.filter((at) => at > b[0]))
  })

  // Given the loop at 12
  // When the rate switches to 30 (hover), then back to 12
  // Then the switch draws at once, then 30 beats a second, then 12 again
  test('rate switch', () => {
    let fps = 12
    const drawn: number[] = []
    const loop = createFrameLoop((now) => drawn.push(now), () => fps)
    loop.start()
    display(1000, 1999)
    expect(drawn).toHaveLength(12)
    fps = 30
    frameAt(2005)
    expect(drawn.at(-1)).toBe(2005)
    drawn.length = 0
    display(3000, 3999)
    expect(drawn).toHaveLength(30)
    fps = 12
    drawn.length = 0
    display(4000, 4999)
    expect(drawn).toHaveLength(12)
    loop.stop()
  })

  // Given the loop that drew the beat of 1000 ms and saw the display frame of 1050 ms
  // When a frame is drawn outside the loop (a layout pass) in that frame
  // Then it counts for that beat in rAF time: the next loop frame reports the gap from it
  test('a frame drawn outside the loop counts for its beat, in rAF time', () => {
    const seen: [number, number | undefined][] = []
    const loop = createFrameLoop((at, gap) => seen.push([at, gap]), () => 12)
    expect(loop.recent()).toBe(false)
    loop.start()
    frameAt(1000)
    frameAt(1050)
    loop.touch()
    expect(loop.recent()).toBe(true)
    frameAt(1067)
    frameAt(1084)
    expect(loop.recent()).toBe(true)
    loop.stop()
    expect(seen).toEqual([
      [1000, undefined],
      [1084, 34],
    ])
    expect(loop.recent()).toBe(false)
  })

  // Given a running loop
  // When the next frame comes more than a second later (a resumed tab, a jumped clock)
  // Then it reports no gap, so the governor does not read the pause as slowness
  test('a gap over one second is not reported', () => {
    const seen: (number | undefined)[] = []
    const loop = createFrameLoop((_at, gap) => seen.push(gap), () => 12)
    loop.start()
    frameAt(1000)
    frameAt(1084)
    frameAt(5000)
    loop.stop()
    expect(seen).toEqual([undefined, 84, undefined])
  })
})
