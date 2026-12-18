// A disposed renderer loses its context one microtask later unless a new engine claims the canvas first: StrictMode
// and HMR recreate on the same element, and a force-lost context cannot be reused (getContext returns the lost one).
import type * as THREE from 'three'

const pendingLoss = new WeakMap<HTMLCanvasElement, () => void>()

export function claim(canvas: HTMLCanvasElement) {
  pendingLoss.delete(canvas)
}

export function loseLater(canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer) {
  const lose = () => {
    if (pendingLoss.get(canvas) !== lose) return
    pendingLoss.delete(canvas)
    renderer.forceContextLoss()
  }
  pendingLoss.set(canvas, lose)
  queueMicrotask(lose)
}
