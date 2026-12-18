// Scene work waits for the panel around it to finish opening (006 FR-032): the festival card's sheet
// or the outfit picker's dialog (007 R22), so the content paints first and the slide stays smooth.

/** Resolves once the sheet or dialog around `el` has finished its open animation (instant under reduced motion). */
export function afterOpenAnimation(el: HTMLElement): Promise<void> {
  const panel = el.closest<HTMLElement>('[data-slot="sheet-content"], [data-slot="dialog-content"]')
  const running = typeof panel?.getAnimations === 'function' ? panel.getAnimations() : []
  return Promise.all(running.map((animation) => animation.finished.catch(() => undefined))).then(() => undefined)
}

export const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
