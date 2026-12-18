// Building blocks of the moving accents (one file per family beside this one): painted textures,
// vertex colours and the bake to one draw. Every accent's `update(time)` is a pure function of time.
import * as THREE from 'three'
import { WHITE } from '@/domain/golden-hour'
import { rgbOf } from '@/domain/contrast'
import { bakeParts, tinted, toonVertexColors } from './materials'

/** Small sRGB RGBA texture painted texel by texel (linear filter, repeat on both axes). */
export function paint(width: number, height: number, texel: (x: number, y: number) => string): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // The texture is tagged sRGB: store the hex bytes as they are.
      const i = (y * width + x) * 4
      data.set(rgbOf(texel(x, y)), i)
      data[i + 3] = 255
    }
  }
  const texture = new THREE.DataTexture(data, width, height)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

/** A vertex-colour attribute from one hex colour per vertex. */
export function colourAttribute(colours: readonly string[]): THREE.BufferAttribute {
  const c = new THREE.Color()
  const array = new Float32Array(colours.length * 3)
  colours.forEach((hex, i) => c.set(hex).toArray(array, i * 3))
  return new THREE.BufferAttribute(array, 3)
}

export function vertexFlat(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: WHITE, vertexColors: true, side: THREE.DoubleSide })
}

/** `g` without uv and normal, one flat colour per vertex. */
export function flatTinted(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  return tinted(hex, g)
}

/** Bakes the toon meshes under `group` into ONE vertex-coloured toon mesh (1 draw); the parts are dropped. */
export function oneDraw(group: THREE.Object3D, name: string): THREE.Mesh {
  const parts: THREE.Mesh[] = []
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) parts.push(o)
  })
  const object = new THREE.Mesh(bakeParts(parts, group, true), toonVertexColors())
  object.name = name
  return object
}
