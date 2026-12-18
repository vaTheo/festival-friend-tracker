/**
 * Character outfit rules (data-model.md "Item catalogue", "No outfit", "Resolved outfit", "Look key"):
 * the 18 items, the picker's choice rows and the pure reading of a stored outfit. No React, no storage.
 * 009: the shirt colour is the person colour; the dot is white while topless.
 */
import { contrast } from './contrast'
import { BARE_DOT, SCENE_HAIR, SCENE_HAIR_CHOICES, SCENE_SKIN, SCENE_SKIN_DRAW, WHITE } from './golden-hour'
import { COLOR_NAMES, PERSON_COLORS, type PersonColor } from './palette'
import { looksRng, pick } from './seed'
import type { Outfit } from './types'

export type ItemPlace = 'head' | 'face' | 'hand' | 'hands' | 'back' | 'waist' | 'wrists'

export interface ItemDef {
  key: string
  place: ItemPlace
  name: string
  /** Hands the item needs to be held: 0 worn, 1 one hand, 2 both. */
  hands: 0 | 1 | 2
}

const item = (key: string, place: ItemPlace, name: string, hands: 0 | 1 | 2 = 0): ItemDef => ({
  key,
  place,
  name,
  hands,
})

/** FR-003 order: the "Accessoire" row follows it after "Rien". */
export const ITEMS = [
  item('elf-hat', 'head', 'Bonnet de lutin'),
  item('mushroom-hat', 'head', 'Chapeau champignon'),
  item('bucket-hat', 'head', 'Bob à motifs'),
  item('flower-crown', 'head', 'Couronne de fleurs'),
  item('led-cat-ears', 'head', 'Oreilles de chat lumineuses'),
  item('alien-antennae', 'head', "Antennes d'alien"),
  item('top-hat', 'head', 'Haut-de-forme'),
  item('bandana', 'head', 'Bandana'),
  item('kaleido-glasses', 'face', 'Lunettes kaléidoscope'),
  item('totem', 'hand', 'Totem', 1),
  item('poi', 'hands', 'Poi lumineux', 2),
  item('chai', 'hand', 'Tasse de chaï', 1),
  item('didgeridoo', 'hands', 'Didgeridoo', 2),
  item('wings', 'back', 'Ailes de fée'),
  item('unicorn-backpack', 'back', 'Sac licorne'),
  item('flamingo-ring', 'waist', 'Bouée flamant rose'),
  item('glow-bracelets', 'wrists', 'Bracelets fluo'),
  item('star-beanie', 'head', 'Bonnet étoile'),
] as const satisfies readonly ItemDef[]

export type ItemKey = (typeof ITEMS)[number]['key']

export const ITEM_KEYS: readonly ItemKey[] = ITEMS.map((i) => i.key)

/** The picker's words for an item when no preview can be drawn (FR-018, research R23). */
export const ITEM_DESCRIPTIONS: Record<ItemKey, string> = {
  'elf-hat': 'un bonnet pointu multicolore avec un grelot.',
  'mushroom-hat': 'un large chapeau rouge à pois blancs, comme un champignon.',
  'bucket-hat': 'un bob en tissu couvert de motifs colorés.',
  'flower-crown': 'une couronne de fleurs posée sur la tête.',
  'led-cat-ears': 'des oreilles de chat qui s’illuminent à la nuit tombée.',
  'alien-antennae': 'deux antennes à boules qui rebondissent sur la tête.',
  'top-hat': 'un grand chapeau haut et noir.',
  bandana: 'un foulard noué sur la tête.',
  'kaleido-glasses': 'des lunettes rondes aux verres kaléidoscope.',
  totem: 'un grand bâton décoré, levé d’une main pour que les copaines te retrouvent.',
  poi: 'deux balles lumineuses au bout de cordons, à faire tourner à deux mains.',
  chai: 'une tasse de chaï bien chaud, tenue d’une main.',
  didgeridoo: 'un long tube de bois dans lequel on souffle, tenu à deux mains.',
  wings: 'des ailes de fée transparentes dans le dos.',
  'unicorn-backpack': 'un petit sac à dos en forme de licorne.',
  'flamingo-ring': 'une bouée flamant rose autour de la taille.',
  'glow-bracelets': 'des bracelets fluo qui brillent aux poignets.',
  'star-beanie': 'un bonnet blanc qui jaunit vers le haut, surmonté de trois branches d’étoile.',
}

type OutfitRow = 'shirt' | 'item'

// Stored `accessory` field values (contracts/storage.md); not the seeded accessories removed in T145.
export const ACCESSORY_CHOICES: readonly string[] = ['none', ...ITEM_KEYS]

/** The two shirt values 009 writes (contracts/storage.md): wear `Person.color`, or "Torse nu". */
export const SHIRT_WORN = 'own'
export const SHIRT_BARE = 'bare'
/** The "Haut" row's values, not stored values: a picked colour is saved as `color` + `SHIRT_WORN`. */
export const SHIRT_CHOICES: readonly string[] = [...PERSON_COLORS, SHIRT_BARE]

export interface ResolvedOutfit {
  /** Hex, or null for a topless torso. */
  shirt: string | null
  item: ItemKey | 'none'
  /** The chosen tone of `SCENE_SKIN`, or null for the seeded one (012). */
  skin: string | null
  /** The chosen colour of `SCENE_HAIR_CHOICES`, or null for the seeded one (019). */
  hair: string | null
}

/** The tone a person without a chosen skin gets, drawn from their seeded looks stream. */
export const defaultSkin = (personId: string): string => pick(looksRng(personId), SCENE_SKIN_DRAW)

/** A stored skin read as one of the eight tones (canonical case); anything else is not a choice. */
export const skinOf = (value: string | undefined): string | null =>
  SCENE_SKIN.find((tone) => tone.toLowerCase() === value?.toLowerCase()) ?? null

/** The hair colour names, in `SCENE_HAIR_CHOICES` order. */
export const HAIR_NAMES: readonly string[] = [
  'Noir',
  'Brun foncé',
  'Châtain',
  'Roux',
  'Roux clair',
  'Blond',
  'Gris',
  'Rose',
  'Prune',
  'Bleu',
  'Vert',
]

/** The hair a person without a chosen one gets: the draw after the skin in their seeded looks stream. */
export const defaultHair = (personId: string): string => {
  const rng = looksRng(personId)
  pick(rng, SCENE_SKIN_DRAW)
  return pick(rng, SCENE_HAIR)
}

/** A stored hair read as one of the eleven colours (canonical case); anything else is not a choice. */
export const hairOf = (value: string | undefined): string | null =>
  SCENE_HAIR_CHOICES.find((hex) => hex.toLowerCase() === value?.toLowerCase()) ?? null

/** A choice's name; empty for a colour outside the list (callers pass a shown value, always in it). */
export const hairName = (hex: string): string => HAIR_NAMES[SCENE_HAIR_CHOICES.indexOf(hairOf(hex) ?? '')] ?? ''

/** What a person without a stored outfit wears, and the picker's starting draft (FR-012). */
export const NO_OUTFIT: Outfit = { shirt: SHIRT_WORN, item: 'none' }

export const isItemKey = (value: string): value is ItemKey => (ITEM_KEYS as readonly string[]).includes(value)

const paletteHex = (value: string): PersonColor | undefined =>
  PERSON_COLORS.find((c) => c.toLowerCase() === value.toLowerCase())

/** A colour's name; a colour outside the 20 (written outside this app) reads "Autre couleur". */
const colourName = (colour: string): string => {
  const hex = paletteHex(colour)
  return hex ? COLOR_NAMES[hex] : 'Autre couleur'
}

/**
 * Display name of a choice. An unknown item reads "Rien"; on the shirt row `'own'` and an unknown value
 * read as the person's `colour` (009 FR-009), since a shirt is always worn in that colour.
 */
export function choiceName(row: 'item', value: string): string
export function choiceName(row: OutfitRow, value: string, colour: string): string
export function choiceName(row: OutfitRow, value: string, colour = ''): string {
  if (row === 'item') return ITEMS.find((i) => i.key === value)?.name ?? 'Rien'
  if (value === SHIRT_BARE) return 'Torse nu'
  return colourName(paletteHex(value) ?? colour)
}

/** Arrow press: wraps around; an unknown value behaves like the first choice, so next lands on it. */
export function stepChoice(choices: readonly string[], value: string, delta: 1 | -1 | number): string {
  const at = choices.indexOf(value)
  const from = at < 0 ? 0 : at
  const to = at < 0 && delta < 0 ? choices.length + delta : from + delta
  return choices[((to % choices.length) + choices.length) % choices.length]
}

/** "Haut" arrow press (009 R8): a colour outside the palette sits before "Rouge", so next lands on "Rouge". */
export function stepShirt(value: string, delta: 1 | -1 | number): string {
  const shown = paletteHex(value) ?? value
  if (SHIRT_CHOICES.includes(shown) || delta < 0) return stepChoice(SHIRT_CHOICES, shown, delta)
  return stepChoice(SHIRT_CHOICES, SHIRT_CHOICES[0], delta - 1)
}

/**
 * Reading rule of a 007 shirt (009 R3, contracts/storage.md "Migration table"): a palette hex shirt
 * becomes the person colour and the shirt `'own'`. Anything else returns the same object.
 */
export function shirtAsColour<P extends { color: string; outfit?: Outfit }>(person: P): P {
  const hex = person.outfit && paletteHex(person.outfit.shirt)
  if (!hex) return person
  return { ...person, color: hex, outfit: { ...person.outfit, shirt: SHIRT_WORN } }
}

/** The "Haut" row's value for the live person (009 R8): `'bare'`, else the colour in palette case. */
export const shirtRowValue = (person: { color: string; outfit?: Outfit }): string =>
  person.outfit?.shirt === SHIRT_BARE ? SHIRT_BARE : (paletteHex(person.color) ?? person.color)

/** The displayed dot colour (009 R5): derived, never stored, so "Torse nu" keeps `color` underneath. */
export const dotColour = (person: { color: string; outfit?: Outfit }): string =>
  person.outfit?.shirt === SHIRT_BARE ? BARE_DOT : person.color

/** A dot too light to read alone on white draws the ink edge (009 R6, FR-007, FR-014). */
export const needsDotEdge = (colour: string): boolean => contrast(colour, WHITE) < 3

export function resolveOutfit(person: { color: string; outfit?: Outfit }): ResolvedOutfit {
  const { shirt, item: stored, skin, hair } = person.outfit ?? NO_OUTFIT
  return {
    shirt: shirt === SHIRT_BARE ? null : (paletteHex(shirt) ?? person.color),
    item: isItemKey(stored) ? stored : 'none',
    skin: skinOf(skin),
    hair: hairOf(hair),
  }
}

/** Compared by `sameDrawnCast`, `sameCastAndNames` and the card stage to redraw a character only when its look changed. */
export const lookKey = (resolved: ResolvedOutfit): string => {
  const base = `${resolved.shirt ?? 'bare'}|${resolved.item}`
  if (resolved.hair) return `${base}|${resolved.skin ?? ''}|${resolved.hair}`
  return resolved.skin ? `${base}|${resolved.skin}` : base
}

/** The resolved outfit of a look key (the cast carries the key only); anything unknown reads as plain. */
export function outfitOfLook(look: string, colour: string): ResolvedOutfit {
  const [shirt = '', stored = '', skin, hair] = look.split('|')
  return {
    shirt: shirt === 'bare' ? null : (paletteHex(shirt) ?? colour),
    item: isItemKey(stored) ? stored : 'none',
    skin: skinOf(skin),
    hair: hairOf(hair),
  }
}
