/** Month and year of the top visible week row; sits above the scroller so it never scrolls away. */
export function MonthLabel({ label }: { label: string }) {
  return (
    <div
      data-testid="calendar-month-label"
      aria-live="polite"
      className="sticky top-0 z-10 bg-background py-2 text-base font-semibold first-letter:uppercase"
    >
      {label}
    </div>
  )
}
