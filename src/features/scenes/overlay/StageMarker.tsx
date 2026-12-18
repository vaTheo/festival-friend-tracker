// The invisible `scene-stage` marker of one stage, read by the e2e tests (scene, cast segment, ambiance,
// walk, reaction); memoised so a status change re-renders only its own marker.
import { memo } from 'react'
import { outfitsMarker } from '@/domain/scene-people'
import type { SceneStage, StageMarks } from '@/features/scenes/engine/scene-engine'

type MarkerProps = SceneStage & { marks: StageMarks | undefined; boosted: boolean }

function sameMarker(a: MarkerProps, b: MarkerProps): boolean {
  const x = a.marks
  const y = b.marks
  return (
    a.cast === b.cast &&
    a.scene === b.scene &&
    a.castHere === b.castHere &&
    a.ambiance === b.ambiance &&
    a.boosted === b.boosted &&
    x?.smooth === y?.smooth &&
    x?.active === y?.active &&
    x?.fading === y?.fading &&
    x?.leavers === y?.leavers &&
    x?.walking === y?.walking &&
    x?.reaction === y?.reaction &&
    a.box.festivalId === b.box.festivalId &&
    a.box.segment === b.box.segment &&
    a.box.left === b.box.left &&
    a.box.top === b.box.top &&
    a.box.right === b.box.right &&
    a.box.bottom === b.box.bottom
  )
}

// Test and a11y mirror only: memoised so a walk, a reaction or one moved stage re-renders one marker.
export const StageMarker = memo(function StageMarker({ box, scene, cast, castHere, ambiance, marks, boosted }: MarkerProps) {
  const attendees = castHere ? cast.length : 0
  return (
    <div
      data-testid="scene-stage"
      data-festival-id={box.festivalId}
      data-segment={box.segment}
      data-scene={scene}
      data-cast={castHere || undefined}
      data-ambiance={ambiance}
      data-characters={attendees + (marks?.leavers ?? 0)}
      data-attendee-characters={attendees}
      data-outfits={castHere ? outfitsMarker(cast) : undefined}
      data-walking={marks?.walking ?? undefined}
      data-reaction={marks?.reaction ?? undefined}
      data-stage-active={marks?.active || undefined}
      data-fading={marks?.fading || undefined}
      data-boosted={boosted || undefined}
      data-smooth={marks?.smooth || undefined}
      className="invisible absolute"
      style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }}
    />
  )
}, sameMarker)
