// The picker preview's scenario (feature 007, research R22), never a festival scene: on a plain
// circus ground, the person stands alone in the middle, a little turned (three-quarter view), swaying
// gently, drawn 1.6 times larger than in the scenes (1.18 with the star beanie, so its points show
// whole). When the "Accessoire" row lands on an item worn on the back (fairy wings, unicorn backpack)
// the character turns to show its back for 1.2 s, then comes back. Reduced motion draws the frozen
// picture: it just stands in its three-quarter view.
import { PORTRAIT_SKY } from '@/domain/golden-hour'
import { ITEMS, outfitOfLook, type ItemKey } from '@/domain/outfit'
import type { CastMember } from '@/domain/scene-people'
import { onStage, type Restyle, type Scenario, type ScenarioContext, type Stage } from './scenario'

/** Size of the character against the scenes' framing. */
export const PORTRAIT_ZOOM = 1.6
/** The star beanie's long points (015) need the top room of a smaller framing to show at full size. */
export const STAR_ZOOM = 1.18
/** How long the character shows its back when a back item lands (s). */
export const TURN_S = 1.2
// Body yaw of the slight three-quarter view, and the ease in and out of the back turn (s).
const VIEW_YAW = 0.45
const TURN_EASE_S = 0.3
// Side by side spacing of a larger cast (never in the picker), in character heights.
const SPACING = 0.75

const BACK_ITEMS: readonly ItemKey[] = ITEMS.filter((i) => i.place === 'back').map((i) => i.key)

const itemOf = (m: CastMember) => outfitOfLook(m.look, m.colour).item

/** The scene time a back item landed on `m` (its look changed to it), or null. */
function backLanding(m: CastMember, restyle: Restyle | undefined): number | null {
  if (!restyle) return null
  const item = itemOf(m)
  if (item === 'none' || !BACK_ITEMS.includes(item)) return null
  const before = restyle.before.find((b) => b.personId === m.personId)
  return before && itemOf(before) === item ? null : restyle.at
}

const smooth = (x: number) => {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}

/** 0 (three-quarter view) .. 1 (back to the camera) at `since` seconds after a landing. */
function turnAmount(since: number): number {
  if (since < 0 || since >= TURN_S) return 0
  return smooth(since / TURN_EASE_S) * smooth((TURN_S - since) / TURN_EASE_S)
}

/** Leavers vanish at once (a preview has no farewell): only the cast is built. */
function build(ctx: ScenarioContext): Stage {
  const { cast, bounds, restyle } = ctx
  const step = bounds.characterHeight * SPACING
  const characters = cast.map((m, i) => ctx.makeCharacter(m).place((i - (cast.length - 1) / 2) * step, 0))
  const landings = cast.map((m) => backLanding(m, restyle))
  return {
    characters,
    update(time) {
      characters.forEach((c, i) => {
        const landed = landings[i]
        const turn = landed === null ? 0 : turnAmount(time - landed)
        c.face(VIEW_YAW + (Math.PI - VIEW_YAW) * turn).bounce(time, 0.45, 0.4)
      })
    },
  }
}

export const portrait: Scenario = {
  key: 'portrait',
  zoom: PORTRAIT_ZOOM,
  zoomFor: (cast) => (cast.some((m) => itemOf(m) === 'star-beanie') ? STAR_ZOOM : PORTRAIT_ZOOM),
  background: { kind: 'circus', sky: PORTRAIT_SKY },
  build,
  ambianceSpots: (b) => onStage(b, { x0: -1, x1: 1, back: -0.6, front: 0.4 }, { x: 0, z: 0 }),
}
