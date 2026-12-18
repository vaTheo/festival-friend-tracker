// Fire and smoke accents: rising toon puffs and a flickering flame, one draw each.
import * as THREE from 'three'
import { MUTED, SUN_GLOW, TANGERINE, WHITE } from '@/domain/golden-hour'
import { wrap } from '@/domain/motion'
import { flatTinted } from './accent-helpers'
import { G, toon } from './materials'
import type { Accent } from './scenario'

interface SmokeOptions {
  /** Base of the column (top of a fire, a chimney, a chai pot). */
  x: number
  y: number
  z: number
  /** Puffs in the column, height they rise to, their largest size, seconds for one puff to rise. */
  puffs?: number
  rise?: number
  size?: number
  period?: number
  colour?: string
}

const puffMatrix = new THREE.Matrix4()
const puffTurn = new THREE.Quaternion()
const puffAt = new THREE.Vector3()
const puffSize = new THREE.Vector3()

/** SMOKE: soft toon puffs rising, growing then shrinking, drifting right. One instanced draw. */
export function smoke(options: SmokeOptions): Accent {
  const { x, y, z, puffs = 5, rise = 0.9, size = 0.16, period = 3.2 } = options
  const puffsMesh = new THREE.InstancedMesh(G.blob, toon(options.colour ?? MUTED), puffs)
  puffsMesh.name = 'accent-smoke'
  puffsMesh.frustumCulled = false
  return {
    object: puffsMesh,
    update(time) {
      for (let k = 0; k < puffs; k++) {
        const u = wrap(time / period + k / puffs, 1)
        const grow = Math.sin(Math.PI * u) * (0.4 + 0.6 * u)
        puffAt.set(x + u * u * rise * 0.35 + Math.sin(time * 1.3 + k) * 0.03, y + u * rise, z)
        puffSize.setScalar((size * grow) / 0.2)
        puffsMesh.setMatrixAt(k, puffMatrix.compose(puffAt, puffTurn, puffSize))
      }
      puffsMesh.instanceMatrix.needsUpdate = true
    },
    dispose() {
      puffsMesh.dispose()
    },
  }
}

/** Outer tangerine cone and inner glow cone, as one geometry; scaled per accent, shared by all flames. */
function flameGeometry(): THREE.BufferGeometry {
  const parts = [flatTinted(new THREE.ConeGeometry(1, 1, 10).translate(0, 0.5, 0), TANGERINE), flatTinted(new THREE.ConeGeometry(0.55, 0.7, 10).translate(0, 0.35, 0.15), SUN_GLOW)]
  const count = parts.reduce((n, g) => n + g.getAttribute('position').count, 0)
  const position = new Float32Array(count * 3)
  const colour = new Float32Array(count * 3)
  const index: number[] = []
  let base = 0
  for (const g of parts) {
    position.set(g.getAttribute('position').array, base * 3)
    colour.set(g.getAttribute('color').array, base * 3)
    const source = g.index
    if (source) for (let i = 0; i < source.count; i++) index.push(base + source.getX(i))
    base += g.getAttribute('position').count
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  geometry.setIndex(index)
  return geometry
}

interface FlameOptions {
  x: number
  z: number
  /** Base height (top of the logs) and flame size (world units). */
  y?: number
  size?: number
  phase?: number
}

/** FLAME: two flickering cones (outer tangerine, inner glow) in ONE mesh, scaled each frame. 1 draw. */
export function flame(options: FlameOptions): Accent {
  const { x, z, y = 0.06, size = 0.4, phase = 0 } = options
  const geometry = flameGeometry()
  const material = new THREE.MeshBasicMaterial({ color: WHITE, vertexColors: true })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'accent-flame'
  mesh.position.set(x, y, z)
  return {
    object: mesh,
    update(time) {
      const k = 1 + Math.sin(time * 13 + phase) * 0.12 + Math.sin(time * 7.3 + phase) * 0.08
      mesh.scale.set(size * 0.3, size * k, size * 0.3)
      mesh.rotation.z = Math.sin(time * 5 + phase) * 0.08
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
