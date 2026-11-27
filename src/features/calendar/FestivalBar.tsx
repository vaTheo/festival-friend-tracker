interface FestivalBarProps {
  festivalId: string
  name: string
}

/**
 * Content of one bar segment (research.md R3): the name on line 1, and line 2
 * kept for the attendance dots (filled in by Story 4). Times never show here.
 */
export function FestivalBar({ festivalId, name }: FestivalBarProps) {
  return (
    <div
      data-testid="festival-bar"
      data-festival-id={festivalId}
      title={name}
      className="w-full min-w-0 cursor-pointer px-1 text-[11px] leading-[14px]"
    >
      <div className="truncate font-medium">{name}</div>
      <div data-slot="festival-dots" aria-hidden="true" className="h-2.5" />
    </div>
  )
}
