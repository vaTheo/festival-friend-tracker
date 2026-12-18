// Runs scene work after the browser painted the current frame (003 T083): a click's label change
// paints first, then the scene rebuild it causes. A task queued from rAF runs after that frame's paint.

/** Calls `run` once the next frame has painted; returns the cancel function. */
export function afterPaint(run: () => void): () => void {
  let timer = 0
  const frame = requestAnimationFrame(() => {
    timer = window.setTimeout(run, 0)
  })
  return () => {
    cancelAnimationFrame(frame)
    window.clearTimeout(timer)
  }
}
