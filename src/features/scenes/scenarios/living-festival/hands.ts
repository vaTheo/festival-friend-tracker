// Le festival vivant and the outfits (007 plan.md "Hand rule per scene", research R12, R16, R17): the
// acts that use the hands without a held prop say so, so the engine's `dress` pass sets a hand item
// aside (other hand or its socket) and brings it back after. The same list is in SCENE.md (a test
// compares them, FR-020).
import type { Character, Side } from '@/features/scenes/engine/scenario'
import type { Fx } from './pose'

/** Acts that keep the hands busy (both, or the named hand). */
export const TWO_HAND_ACTS = ['drum circle', 'juggling', 'club passing', 'acro lift', 'twirl', 'hug', 'high five'] as const
export type HandAct = (typeof TWO_HAND_ACTS)[number]

/**
 * `act` uses `side` (default both) this frame. `plant`: a still, seated act, a totem stands beside it.
 * The act's name is only a label: it ties each call to the list above.
 */
export function handsBusy(c: Character, _act: HandAct, side: Side | 'both' = 'both', plant = false): Character {
  return c.busyHands(side, { plant })
}

/** A chai wearer's own cup stands in for the stall cups (R17 same-kind swap). */
export const ownChai = (c: Character): boolean => c.wear?.key === 'chai'
/** A didgeridoo wearer plays it in the drum circle instead of a drum (R16 `music`). */
export const ownDidgeridoo = (c: Character): boolean => c.wear?.key === 'didgeridoo'

/**
 * The left arm out to the stall's counter. Anyone else takes or sets down a stall cup with it (a busy
 * hand); a chai wearer keeps its own cup in that hand, so the hand stays free for it.
 */
export function cupReach(c: Character, amount: number): Character {
  if (!ownChai(c)) return c.reach('L', amount)
  c.armL.rotation.set((-Math.PI / 2) * amount, 0, -0.05)
  return c
}

/** Waiting at the stall: a chai wearer sips its own cup now and then (`quiet`), anyone else holds a stall cup at its lips. */
export function sip(c: Character, fx: Fx, time: number): void {
  if (c.itemMoment('quiet', time)) return
  fx.cup(c)
  c.armL.rotation.x = -2.3
}
