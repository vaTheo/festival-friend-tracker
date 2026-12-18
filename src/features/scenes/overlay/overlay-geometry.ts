// Box math of the overlay: what dialogs cover and which stage lies under a scroller point.
import type { Box } from '@/domain/stage-layout'
import { stageKeyOf, type StagesLayout } from './use-stages'

/** Box bounding every open `[role=dialog]`, in scroller coordinates; null when none shows (010 R7). */
export function coveredBox(scroller: HTMLElement): Box | null {
  let cover: Box | null = null
  for (const el of document.querySelectorAll('[role="dialog"]')) {
    const r = el.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) continue
    cover = cover
      ? { left: Math.min(cover.left, r.left), top: Math.min(cover.top, r.top), right: Math.max(cover.right, r.right), bottom: Math.max(cover.bottom, r.bottom) }
      : { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
  }
  if (!cover) return null
  const o = scroller.getBoundingClientRect()
  return { left: cover.left - o.left, top: cover.top - o.top, right: cover.right - o.left, bottom: cover.bottom - o.top }
}

/** Key of the stage whose day cells contain the scroller point (x, y), below the weekday header. */
export function stageAt(layout: StagesLayout | null, x: number, y: number): string | null {
  if (!layout || y < layout.viewTop) return null
  const hit = layout.stages.find(({ box }) => x >= box.left && x < box.right && y >= box.top && y < box.bottom)
  return hit ? stageKeyOf(hit.box) : null
}
