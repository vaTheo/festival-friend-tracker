import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { blitMaterial, createStillPicture, STILL_SAMPLES, type StillRenderer } from '@/features/scenes/engine/still-picture'

// 006 T104 (research R6, opt `stillmsaa`): a stage's still picture is painted once into a throw-away
// multisampled target, copied with its depth into the kept target, and blitted with its depth at the
// stage's viewport origin on the single surface. No WebGL in jsdom: a recording renderer stands in.

interface Call {
  kind: 'render' | 'clear' | 'target'
  target: THREE.WebGLRenderTarget | null
  object?: THREE.Object3D
  blending?: THREE.Blending
  color?: unknown
  depth?: unknown
  origin?: [number, number]
  /** The canvas viewport and scissor in force (device pixels), on a canvas render. */
  placed?: number[]
}

/** three rounds a viewport or scissor when set, but floors them when the canvas becomes the target again. */
function devicePixels(css: THREE.Vector4, round: (n: number) => number): number[] {
  return css.toArray().map(round)
}

function recorder() {
  const calls: Call[] = []
  let target: THREE.WebGLRenderTarget | null = null
  const viewport = new THREE.Vector4()
  const scissor = new THREE.Vector4()
  let current = { viewport: [0, 0, 0, 0], scissor: [0, 0, 0, 0] }
  const renderer: StillRenderer = {
    getRenderTarget: () => target,
    setRenderTarget(next) {
      target = next as THREE.WebGLRenderTarget | null
      if (!target) current = { viewport: devicePixels(viewport, Math.floor), scissor: devicePixels(scissor, Math.floor) }
      calls.push({ kind: 'target', target })
    },
    getViewport: (out) => out.copy(viewport),
    getScissor: (out) => out.copy(scissor),
    setViewport(x: number | THREE.Vector4, y?: number, width?: number, height?: number) {
      if (typeof x === 'number') viewport.set(x, y ?? 0, width ?? 0, height ?? 0)
      else viewport.copy(x)
      current.viewport = devicePixels(viewport, Math.round)
    },
    setScissor(x: number | THREE.Vector4, y?: number, width?: number, height?: number) {
      if (typeof x === 'number') scissor.set(x, y ?? 0, width ?? 0, height ?? 0)
      else scissor.copy(x)
      current.scissor = devicePixels(scissor, Math.round)
    },
    clear() {
      calls.push({ kind: 'clear', target })
    },
    render(object) {
      const blit = blitMaterial()
      const origin = blit.uniforms.uOrigin.value as THREE.Vector2
      calls.push({
        kind: 'render',
        target,
        object,
        blending: blit.blending,
        color: blit.uniforms.tColor.value,
        depth: blit.uniforms.tDepth.value,
        origin: [origin.x, origin.y],
        placed: target ? undefined : [...current.viewport, ...current.scissor],
      })
    },
  }
  return { renderer, calls }
}

function disposed(target: THREE.EventDispatcher<{ dispose: object }>): () => boolean {
  let done = false
  target.addEventListener('dispose', () => {
    done = true
  })
  return () => done
}

describe('blitMaterial', () => {
  test('reads colour and depth at the fragment minus the origin and writes that depth', () => {
    const material = blitMaterial()
    expect(material.fragmentShader).toContain('ivec2(gl_FragCoord.xy - uOrigin)')
    expect(material.fragmentShader).toContain('gl_FragDepth = texelFetch(tDepth, p, 0).r')
    // Every pixel of the still lands, whatever the surface held: the characters then depth-test on it.
    expect(material.depthFunc).toBe(THREE.AlwaysDepth)
    expect(material.depthWrite).toBe(true)
  })

  test('scales the alpha by uOpacity, for the cross-fade', () => {
    const material = blitMaterial()
    expect(material.fragmentShader).toContain('gl_FragColor.a *= uOpacity')
    expect(material.uniforms.uOpacity.value).toBe(1)
  })

  test('is one material for every still (one program)', () => {
    expect(blitMaterial()).toBe(blitMaterial())
  })
})

describe('createStillPicture', () => {
  test('paints into a throw-away multisampled target, copies colour and depth, frees the samples', () => {
    const { renderer, calls } = recorder()
    const before = new THREE.WebGLRenderTarget(1, 1)
    renderer.setRenderTarget(before)
    calls.length = 0
    const still = createStillPicture()
    let drawnInto: THREE.WebGLRenderTarget | null = null
    still.paint(renderer, 300, 120, () => {
      drawnInto = renderer.getRenderTarget()
    })
    const multi = drawnInto as THREE.WebGLRenderTarget | null
    expect(multi).not.toBeNull()
    expect(multi?.samples).toBe(STILL_SAMPLES)
    expect([multi?.width, multi?.height]).toEqual([300, 120])
    expect(multi?.depthTexture).toBeInstanceOf(THREE.DepthTexture)
    // Cleared before the paint (transparent outside the stage window).
    expect(calls.some((c) => c.kind === 'clear' && c.target === multi)).toBe(true)

    const kept = still.target
    expect(kept).not.toBeNull()
    expect(kept).not.toBe(multi)
    expect([kept?.width, kept?.height]).toEqual([300, 120])
    expect(kept?.samples).toBe(0)
    const copy = calls.find((c) => c.kind === 'render' && c.target === kept)
    expect(copy?.color).toBe(multi?.texture)
    expect(copy?.depth).toBe(multi?.depthTexture)
    // A plain copy: blending would darken the stage's transparent corners.
    expect(copy?.blending).toBe(THREE.NoBlending)
    expect(copy?.origin).toEqual([0, 0])
    expect(renderer.getRenderTarget()).toBe(before)
    expect(blitMaterial().blending).toBe(THREE.NormalBlending)
    expect(still.bytes).toBe(300 * 120 * 8)
  })

  test('the multisampled target and its depth texture are freed right after the paint', () => {
    const { renderer } = recorder()
    const still = createStillPicture()
    let freed: (() => boolean)[] = []
    still.paint(renderer, 40, 30, () => {
      const multi = renderer.getRenderTarget() as THREE.WebGLRenderTarget
      freed = [disposed(multi), disposed(multi.depthTexture as THREE.DepthTexture)]
    })
    expect(freed.map((f) => f())).toEqual([true, true])
  })

  test('keeps its target at the same size and replaces it at a new size', () => {
    const { renderer } = recorder()
    const still = createStillPicture()
    still.paint(renderer, 100, 50, () => undefined)
    const first = still.target as THREE.WebGLRenderTarget
    const firstFreed = disposed(first)
    const depthFreed = disposed(first.depthTexture as THREE.DepthTexture)
    still.paint(renderer, 100, 50, () => undefined)
    expect(still.target).toBe(first)
    expect(firstFreed()).toBe(false)
    still.paint(renderer, 200, 50, () => undefined)
    expect(still.target).not.toBe(first)
    expect([firstFreed(), depthFreed()]).toEqual([true, true])
  })

  test('without samples it paints straight into the kept target', () => {
    const { renderer, calls } = recorder()
    const still = createStillPicture(0)
    still.paint(renderer, 64, 32, () => undefined)
    expect(calls.filter((c) => c.kind === 'render')).toHaveLength(0)
    expect(calls.some((c) => c.kind === 'clear' && c.target === still.target)).toBe(true)
  })

  test('blits the kept colour and depth at the viewport origin, nothing before the first paint', () => {
    const { renderer, calls } = recorder()
    const still = createStillPicture()
    expect(still.blit(renderer, new THREE.Vector2(10, 20))).toBe(false)
    expect(calls).toHaveLength(0)
    still.paint(renderer, 80, 40, () => undefined)
    calls.length = 0
    expect(still.blit(renderer, new THREE.Vector2(160, 72))).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].target).toBeNull()
    expect(calls[0].color).toBe(still.target?.texture)
    expect(calls[0].depth).toBe(still.target?.depthTexture)
    expect(calls[0].origin).toEqual([160, 72])
    expect(calls[0].blending).toBe(THREE.NormalBlending)
  })

  // Given a stage placed on the canvas at a fractional box (three rounds it: 601 device pixels wide)
  // When its still is painted, then blitted in the same frame, and blitted again in a later frame
  // Then both blits cover the same pixels: the paint puts back the viewport and scissor three floored on leaving its target
  test('a blit right after its paint covers the same pixels as a later one', () => {
    const { renderer, calls } = recorder()
    const still = createStillPicture()
    const place = () => {
      renderer.setViewport(100.4, 0, 600.7, 120)
      renderer.setScissor(100.4, 0, 600.7, 120)
    }
    place()
    still.paint(renderer, 601, 120, () => undefined)
    still.blit(renderer, new THREE.Vector2(100, 0))
    place()
    still.blit(renderer, new THREE.Vector2(100, 0))
    const blits = calls.filter((c) => c.kind === 'render' && c.target === null).map((c) => c.placed)
    expect(blits).toEqual([
      [100, 0, 601, 120, 100, 0, 601, 120],
      [100, 0, 601, 120, 100, 0, 601, 120],
    ])
  })

  test('blits at the given opacity, then restores 1 for the next blit', () => {
    const seen: number[] = []
    const { renderer } = recorder()
    const render = renderer.render
    renderer.render = (...args) => {
      seen.push(blitMaterial().uniforms.uOpacity.value as number)
      render(...args)
    }
    const still = createStillPicture(0)
    still.paint(renderer, 80, 40, () => undefined)
    still.blit(renderer, new THREE.Vector2(0, 0), 0.35)
    still.blit(renderer, new THREE.Vector2(0, 0))
    expect(seen).toEqual([0.35, 1])
    expect(blitMaterial().uniforms.uOpacity.value).toBe(1)
  })

  test('dispose frees the kept colour and depth', () => {
    const { renderer } = recorder()
    const still = createStillPicture()
    still.paint(renderer, 80, 40, () => undefined)
    const target = still.target as THREE.WebGLRenderTarget
    const freed = [disposed(target), disposed(target.depthTexture as THREE.DepthTexture)]
    still.dispose()
    expect(freed.map((f) => f())).toEqual([true, true])
    expect(still.target).toBeNull()
    expect(still.bytes).toBe(0)
  })
})
