import { describe, expect, it } from 'vitest'
import {
  TAU, angleTo, arc, bump, clamp, easeInOut, lerp, lerpAngle,
  mixSpot, pingpong, seg, smoothstep, timeline, wrap, wrapAngle, yawTo,
} from '@/domain/motion'

describe('motion helpers', () => {
  it('clamps and lerps', () => {
    expect(clamp(2)).toBe(1)
    expect(clamp(-1, 0, 5)).toBe(0)
    expect(lerp(2, 6, 0.25)).toBe(3)
  })

  it('smoothstep and easeInOut are 0, 1 and symmetric', () => {
    expect(smoothstep(1, 3, 0)).toBe(0)
    expect(smoothstep(1, 3, 4)).toBe(1)
    expect(easeInOut(0.5)).toBe(0.5)
    expect(easeInOut(0.25) + easeInOut(0.75)).toBeCloseTo(1)
  })

  it('pingpong is a triangle wave, even for negative time', () => {
    expect(pingpong(0)).toBe(0)
    expect(pingpong(1)).toBe(1)
    expect(pingpong(1.5)).toBeCloseTo(0.5)
    expect(pingpong(-0.5)).toBeCloseTo(0.5)
    expect(pingpong(3, 2)).toBeCloseTo(0.5)
  })

  it('wrap stays in [0, m)', () => {
    expect(wrap(-1, 4)).toBe(3)
    expect(wrap(9, 4)).toBe(1)
  })

  it('bump is a half sine from a to b, exactly 0 outside', () => {
    expect(bump(2, 4, 3)).toBe(1)
    expect(bump(0, 1, 0.25)).toBeCloseTo(Math.SQRT1_2)
    // Exactly 0 at and past both ends (sin(PI) is not): a reaction that is over leaves no trace.
    for (const x of [-1, 2, 4, 9]) expect(bump(2, 4, x)).toBe(0)
  })

  it('seg is the clamped progress of x between a and b', () => {
    expect(seg(0, 2, 1)).toBe(0.5)
    expect(seg(0, 2, -5)).toBe(0)
    expect(seg(0, 2, 9)).toBe(1)
  })

  it('angleTo faces +z as 0 and +x as a quarter turn', () => {
    expect(angleTo(0, 0, 0, 1)).toBe(0)
    expect(angleTo(0, 0, 1, 0)).toBeCloseTo(Math.PI / 2)
  })

  it('yawTo leans towards the camera and accepts a custom lean', () => {
    expect(yawTo({ x: 0, z: 0 }, { x: 1, z: 0 })).toBeCloseTo((Math.PI / 2) * 0.7)
    expect(yawTo({ x: 0, z: 0 }, { x: 1, z: 0 }, 0)).toBeCloseTo(Math.PI / 2)
  })

  it('yawTo gives 0 for two identical spots (no NaN, no random facing)', () => {
    expect(yawTo({ x: 2, z: 2 }, { x: 2, z: 2 })).toBe(0)
  })

  it('mixSpot blends x and z', () => {
    expect(mixSpot({ x: 0, z: 10 }, { x: 4, z: 20 }, 0.5)).toEqual({ x: 2, z: 15 })
  })

  it('wrapAngle folds into (-PI, PI]', () => {
    expect(wrapAngle(TAU + 0.5)).toBeCloseTo(0.5)
    expect(wrapAngle(-TAU - 0.5)).toBeCloseTo(-0.5)
  })

  it('lerpAngle takes the short way round the seam', () => {
    expect(lerpAngle(3, -3, 0.5)).toBeCloseTo(3 + (TAU - 6) / 2)
    expect(lerpAngle(0, 1, 0.5)).toBeCloseTo(0.5)
    expect(lerpAngle(0.1, 0.1 + TAU, 0.5)).toBeCloseTo(0.1)
  })

  it('arc peaks at `height` above the chord middle and clamps u', () => {
    const out = { x: 0, y: 0, z: 0 }
    arc(out, { x: 0, y: 0, z: 0 }, { x: 4, y: 2, z: 0 }, 3, 0.5)
    expect(out).toEqual({ x: 2, y: 4, z: 0 })
    arc(out, { x: 0, y: 0, z: 0 }, { x: 4, y: 2, z: 0 }, 3, 7)
    expect(out).toEqual({ x: 4, y: 2, z: 0 })
  })
})

describe('click timing', () => {
  it('timeline finds the step, its progress and the loops done (T103)', () => {
    expect(timeline(0, [1, 2, 1])).toEqual({ index: 0, u: 0, loop: 0 })
    expect(timeline(2, [1, 2, 1])).toEqual({ index: 1, u: 0.5, loop: 0 })
    expect(timeline(3.5, [1, 2, 1])).toEqual({ index: 2, u: 0.5, loop: 0 })
    expect(timeline(9, [1, 2, 1])).toEqual({ index: 1, u: 0, loop: 2 })
    // A zero-length step is skipped, and an empty timeline stays at its start.
    expect(timeline(1, [1, 0, 1])).toEqual({ index: 2, u: 0, loop: 0 })
    expect(timeline(5, [])).toEqual({ index: 0, u: 0, loop: 0 })
  })
})
