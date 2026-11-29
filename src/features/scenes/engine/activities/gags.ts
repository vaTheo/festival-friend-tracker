// Rare gags (003 FR-031, research R11 "Decision (T070, for T071)"): the schedule read on the engine
// time and the hand-off from the renderer to the scene kinds. The `data-gag` mirror lives in
// src/features/scenes/gag-mirror.ts.
import type { CharacterSpec, Gag, SceneSpec } from '@/domain/scene-spec'

/** Length of one gag, in seconds: f3-gags-card looks 0.5 s in and expects it gone 3.5 s in. */
export const GAG_S = 2.8
// Engine time wraps here (data-model "Gags": the schedule covers the first 600 s).
const LOOP_S = 600

export interface GagNow {
  kind: Gag
  /** Progress through the gag, in [0, 1). */
  u: number
}

/**
 * The gag of `gags` playing at engine `time` (raw rAF seconds, taken modulo 600 s), or null. With
 * `out` (one per player, reused every frame) it is filled in place instead of allocated.
 */
export function playingGag(gags: SceneSpec['gags'], time: number, out?: GagNow): GagNow | null {
  const t = ((time % LOOP_S) + LOOP_S) % LOOP_S
  for (const gag of gags) {
    if (gag.at > t) break
    if (t >= gag.at + GAG_S) continue
    const u = (t - gag.at) / GAG_S
    if (!out) return { kind: gag.kind, u }
    out.kind = gag.kind
    out.u = u
    return out
  }
  return null
}

/** What a scene kind hands the renderer: the spec whose gags it plays and the switch it obeys. */
export interface GagPlayer {
  spec: SceneSpec
  /** Called before every draw of the stage; null between gags and on every still draw. */
  set(now: GagNow | null): void
}

// Keyed by the stage's prop groups: they are the scene's children the kinds can reach (the builder
// hands them the groups, not the scene), and every spec has at least one prop.
const players = new WeakMap<object, GagPlayer>()

export function registerGags(holders: Iterable<object>, player: GagPlayer) {
  for (const holder of holders) players.set(holder, player)
}

/** The player registered on one of `objects` (a built scene's children), if any. */
export function gagPlayerOf(objects: Iterable<object>): GagPlayer | undefined {
  for (const object of objects) {
    const player = players.get(object)
    if (player) return player
  }
  return undefined
}

// A performer's own gag (the troupe's juggler or slackliner): set by its stage, read by its piece,
// whose builder only sees its CharacterSpec.
const acts = new WeakMap<CharacterSpec, GagNow>()

export function setActGag(character: CharacterSpec, now: GagNow | null) {
  if (now) acts.set(character, now)
  else acts.delete(character)
}

export function actGag(character: CharacterSpec): GagNow | undefined {
  return acts.get(character)
}
