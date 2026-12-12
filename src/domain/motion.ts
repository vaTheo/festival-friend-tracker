// Pure easing, angle and click-timing helpers shared by every scene; one copy of the helpers the
// prototype scenarios each redefined (yawTo, seg, spot mix, angle wrap). No three.js, no state.

export const TAU = Math.PI * 2

export interface Spot {
  x: number
  z: number
}

export interface Vec3 {
  x: number
  y: number
  z: number
}

/** A click on a person; scenes only need who and when (seconds on the scene clock). */
export interface TimedClick {
  id: string
  time: number
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u

/** Progress of x between a and b, clamped to [0, 1]. */
export const seg = (a: number, b: number, x: number) => clamp((x - a) / (b - a))

/** 0..1..0, a half sine as x goes from a to b; exactly 0 outside (sin(PI) is not), so an ended reaction leaves no trace. */
export function bump(a: number, b: number, x: number): number {
  const u = seg(a, b, x)
  return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0
}

/** 0 below e0, 1 above e1, smooth in between. */
export function smoothstep(e0: number, e1: number, x: number): number {
  const u = seg(e0, e1, x)
  return u * u * (3 - 2 * u)
}
export const easeInOut = (u: number) => smoothstep(0, 1, u)

/** 0..1..0 triangle wave of period `period`. */
export const pingpong = (t: number, period = 1) => 1 - Math.abs((((t / period) % 2) + 2) % 2 - 1)

/** x wrapped into [0, m). */
export const wrap = (x: number, m: number) => ((x % m) + m) % m

/** Angle folded into (-PI, PI]. */
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Shortest-way angle blend. */
export const lerpAngle = (a: number, b: number, u: number) => a + wrapAngle(b - a) * u

/** Angle (rotation.y) that makes something at (ax, az) face (bx, bz). */
export const angleTo = (ax: number, az: number, bx: number, bz: number) => Math.atan2(bx - ax, bz - az)

/** Yaw from a towards b, eased `cam` towards the camera (a pure profile hides the far arm); 0 when a = b. */
export function yawTo(a: Spot, b: Spot, cam = 0.3): number {
  return a.x === b.x && a.z === b.z ? 0 : angleTo(a.x, a.z, b.x, b.z) * (1 - cam)
}

export const mixSpot = (a: Spot, b: Spot, u: number): Spot => ({ x: lerp(a.x, b.x, u), z: lerp(a.z, b.z, u) })

/** Point on a parabola from a to b, `height` above the chord at its middle; u in [0, 1]. Writes into `out`. */
export function arc<T extends Vec3>(out: T, a: Vec3, b: Vec3, height: number, u: number): T {
  const s = clamp(u)
  out.x = lerp(a.x, b.x, s)
  out.y = lerp(a.y, b.y, s) + 4 * height * s * (1 - s)
  out.z = lerp(a.z, b.z, s)
  return out
}

/** Point on a ground ellipse around (cx, cz); angle 0 is the front (+z, towards the camera). Writes into `out`. */
export function circle<T extends Vec3>(out: T, cx: number, cz: number, rx: number, angle: number, rz = rx): T {
  out.x = cx + Math.sin(angle) * rx
  out.y = 0
  out.z = cz + Math.cos(angle) * rz
  return out
}

/** Where a looping sequence of steps is at `time`: step `index`, progress `u` in it, completed `loop`s. */
export function timeline(time: number, durations: readonly number[]): { index: number; u: number; loop: number } {
  const total = durations.reduce((a, b) => a + b, 0)
  if (total <= 0) return { index: 0, u: 0, loop: 0 }
  const loop = Math.floor(time / total)
  let r = time - loop * total
  for (let index = 0; index < durations.length; index++) {
    if (r < durations[index]) return { index, u: r / durations[index], loop }
    r -= durations[index]
  }
  return { index: durations.length - 1, u: 1, loop }
}

/** Latest click on `id` at or before `time` (undefined if none). */
export function lastClick(clicks: readonly TimedClick[], id: string, time: number): TimedClick | undefined {
  for (let i = clicks.length - 1; i >= 0; i--) if (clicks[i].id === id && clicks[i].time <= time) return clicks[i]
  return undefined
}

/** Latest click on anyone at or before `time`. */
export function lastAnyClick(clicks: readonly TimedClick[], time: number): TimedClick | undefined {
  for (let i = clicks.length - 1; i >= 0; i--) if (clicks[i].time <= time) return clicks[i]
  return undefined
}

/** Progress u in [0, 1) of a `duration`-long reaction to the latest click on `id`, null when none plays. */
export function clickPhase(clicks: readonly TimedClick[], id: string, time: number, duration: number): number | null {
  const click = lastClick(clicks, id, time)
  if (!click) return null
  const u = (time - click.time) / duration
  return u >= 0 && u < 1 ? u : null
}

/** How many times `id` was clicked up to `time` (for click reactions that escalate). */
export function clickCount(clicks: readonly TimedClick[], id: string, time: number): number {
  let n = 0
  for (const c of clicks) if (c.id === id && c.time <= time) n++
  return n
}
