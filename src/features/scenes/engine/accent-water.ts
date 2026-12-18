// Water accents: a small generated texture slides over one quad (no per-pixel shader maths). 1 draw each.
import * as THREE from 'three'
import { WATER_A, WATER_B, WHITE } from '@/domain/golden-hour'
import { wrap } from '@/domain/motion'
import { paint } from './accent-helpers'
import { G } from './materials'
import { flat } from './prop-materials'
import type { Accent } from './scenario'

interface RiverOptions {
  /** World x range and ground z range of the strip (z0 < z1). */
  x0: number
  x1: number
  z0: number
  z1: number
  /** Flow in world units per second, + to screen right. Keep |speed| < 6 × period (half a period per frame at 12 fps). */
  speed?: number
  /** World length of one pattern repeat along the flow (default 1.2). */
  period?: number
  /** Height above the ground (default 0.02: just above the engine's still lagoon at 0.015). */
  y?: number
  /** Deep and light water colours (default WATER_A, WATER_B). */
  colours?: readonly [string, string]
}

/** River texel: rows 0 (near bank) to 7 (far bank), two dashed highlight lanes offset from each other. */
function riverTexel(x: number, row: number, deep: string, light: string): string {
  if ((row === 2 && x >= 3 && x < 10) || (row === 5 && x >= 14 && x < 22)) return light
  if (row === 7 && x % 12 < 7) return WHITE
  return row % 4 === 0 ? light : deep
}

/**
 * RIVER: one quad lying on the ground with a 24 × 8 repeating texture whose offset slides along x.
 * 1 draw. Repeat = strip length / period.
 */
export function riverStrip(options: RiverOptions): Accent {
  const { x0, x1, z0, z1, speed = 0.6, period = 1.2, y = 0.02 } = options
  const [deep, light] = options.colours ?? [WATER_A, WATER_B]
  const texture = paint(24, 8, (x, row) => riverTexel(x, row, deep, light))
  texture.repeat.set(Math.max(1, (x1 - x0) / period), 1)
  const material = new THREE.MeshBasicMaterial({ map: texture })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  quad.name = 'accent-river'
  quad.rotation.x = -Math.PI / 2
  quad.position.set((x0 + x1) / 2, y, (z0 + z1) / 2)
  quad.scale.set(x1 - x0, z1 - z0, 1)
  return {
    object: quad,
    update(time) {
      // The pattern moves +x when the offset decreases.
      texture.offset.x = wrap((-time * speed) / period, 1)
    },
    dispose() {
      texture.dispose()
      material.dispose()
      quad.geometry.dispose()
    },
  }
}

interface WaterfallOptions {
  /** Centre x, ground z of the falling sheet (it faces the camera), its width and top / bottom heights. */
  x: number
  z: number
  width: number
  top: number
  bottom?: number
  /** Fall speed, world units per second (keep < 6 × period). */
  speed?: number
  /** World height of one pattern repeat (default 0.5). */
  period?: number
  /** Adds a pulsing foam ellipse at the foot: a second draw. */
  foam?: boolean
}

function waterfallTexel(col: number, row: number): string {
  if ((col === 1 && row % 24 < 9) || (col === 5 && (row + 12) % 24 < 8)) return WHITE
  if (col === 3 && (row + 5) % 12 < 4) return WATER_B
  return col % 3 === 0 ? WATER_B : WATER_A
}

/** WATERFALL: one upright quad with an 8 × 24 streak texture sliding down. 1 draw (2 with foam). */
export function waterfall(options: WaterfallOptions): Accent {
  const { x, z, width, top, bottom = 0, speed = 1.2, period = 0.5, foam = false } = options
  const texture = paint(8, 24, waterfallTexel)
  const height = top - bottom
  texture.repeat.set(Math.max(1, Math.round(width / 0.25)), height / period)
  const material = new THREE.MeshBasicMaterial({ map: texture })
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  sheet.name = 'waterfall-sheet'
  sheet.position.set(x, bottom + height / 2, z)
  sheet.scale.set(width, height, 1)
  const group = new THREE.Group().add(sheet)
  group.name = 'accent-waterfall'
  const froth = foam ? new THREE.Mesh(G.circle, flat(WHITE)) : null
  if (froth) {
    froth.rotation.x = -Math.PI / 2
    froth.position.set(x, bottom + 0.02, z + 0.12)
    group.add(froth)
  }
  return {
    object: group,
    update(time) {
      // v grows upwards: a growing offset slides the streaks down.
      texture.offset.y = wrap((time * speed) / period, 1)
      froth?.scale.set(width * (0.62 + Math.sin(time * 5) * 0.05), 0.22 + Math.sin(time * 7 + 1) * 0.03, 1)
    },
    dispose() {
      texture.dispose()
      material.dispose()
      sheet.geometry.dispose()
    },
  }
}
