// 013 (backlog 9): is each sleeper's head and shirt seen, or hidden by another character? Rays are
// cast from the stage camera through a grid over each part; a ray that reaches the part but first
// meets someone else's mesh (body, limb or outfit item) is covered.
import * as THREE from 'three'
import { G } from '@/features/scenes/engine/characters'
import type { Character } from '@/features/scenes/engine/scenario'

/** Share of a part that may be hidden: arms and legs may brush a head's edge, never cover it. */
export const MAX_COVERED = 0.25
const GRID = 7

function drawn(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent) if (!n.visible) return false
  return true
}

/** The head sphere and the shirt (torso) of `c`. */
function parts(c: Character): [string, THREE.Object3D][] {
  const head = c.head.children.find((o) => o instanceof THREE.Mesh && o.geometry === G.head)
  const torso = c.body.getObjectByName('torso')
  if (!head || !torso) throw new Error(`${c.id}: head or torso not found`)
  return [
    ['head', head],
    ['shirt', torso],
  ]
}

/** Screen rectangle (NDC) of `o`'s world box. */
function rect(o: THREE.Object3D, camera: THREE.Camera) {
  const box = new THREE.Box3().setFromObject(o)
  const r = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
  const p = new THREE.Vector3()
  for (let k = 0; k < 8; k++) {
    p.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).project(camera)
    r.x0 = Math.min(r.x0, p.x)
    r.x1 = Math.max(r.x1, p.x)
    r.y0 = Math.min(r.y0, p.y)
    r.y1 = Math.max(r.y1, p.y)
  }
  return r
}

/** One message per visible character's head or shirt hidden more than MAX_COVERED by someone else. */
export function hiddenParts(characters: readonly Character[], camera: THREE.Camera, tag: string): string[] {
  const shown = characters.filter((c) => c.root.visible)
  const roots = new Map<THREE.Object3D, Character>(shown.map((c) => [c.root, c]))
  const owner = (o: THREE.Object3D) => {
    for (let n: THREE.Object3D | null = o; n; n = n.parent) if (roots.has(n)) return roots.get(n)
    return undefined
  }
  const raycaster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const found: string[] = []
  shown.forEach((c, i) => {
    for (const [name, part] of parts(c)) {
      const r = rect(part, camera)
      let reached = 0
      let covered = 0
      const by = new Set<string>()
      for (let gx = 0; gx < GRID; gx++) {
        for (let gy = 0; gy < GRID; gy++) {
          ndc.set(r.x0 + ((gx + 0.5) / GRID) * (r.x1 - r.x0), r.y0 + ((gy + 0.5) / GRID) * (r.y1 - r.y0))
          raycaster.setFromCamera(ndc, camera)
          const hits = raycaster.intersectObjects([...roots.keys()], true).filter((h) => drawn(h.object))
          if (!hits.some((h) => h.object === part)) continue
          reached++
          const first = owner(hits[0].object)
          if (first !== c) {
            covered++
            by.add(`${first?.id}:${hits[0].object.name || 'body'}`)
          }
        }
      }
      if (reached > 0 && covered / reached > MAX_COVERED) found.push(`${tag} #${i} ${c.id} ${name} ${(covered / reached).toFixed(2)} covered by ${[...by].join(' ')}`)
    }
  })
  return found
}
