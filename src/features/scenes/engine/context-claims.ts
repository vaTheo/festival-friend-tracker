// A disposed renderer loses its context one microtask later, unless a new engine claims the same
// canvas first: React StrictMode (and HMR) dispose and recreate on the same element, and a context
// lost by force could not be reused there (getContext returns the lost one).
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
