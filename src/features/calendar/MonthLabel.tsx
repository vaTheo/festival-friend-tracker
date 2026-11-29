/** Month and year of the top visible week row; sits above the scroller so it never scrolls away. */
export function MonthLabel({ label }: { label: string }) {
  // "juin 2027": the month word gets the gradient; the text content (test id) stays the plain label.
  const split = label.lastIndexOf(' ')
  const month = split < 0 ? label : label.slice(0, split)
  const rest = split < 0 ? '' : label.slice(split)
  // Fixed height: a font swap must not move the grid under the scroll position just restored.
  return (
    <div
      data-testid="calendar-month-label"
      aria-live="polite"
      className="sticky top-0 z-10 flex h-14 items-center bg-background font-display text-[30px] leading-none whitespace-nowrap text-foreground max-sm:h-11 max-sm:text-[22px]"
    >
      {/* Display face stretched as in the mock-up (R19); inline-block so the transform applies. */}
      <span className="inline-block origin-left scale-y-125">
        {/* Magenta to terracotta deep, not tangerine: tangerine on sand is 2.6:1, below AA (SC-002). */}
        <span className="bg-linear-to-r from-magenta to-terracotta-deep bg-clip-text text-transparent capitalize">{month}</span>
        {rest}
      </span>
    </div>
  )
}
