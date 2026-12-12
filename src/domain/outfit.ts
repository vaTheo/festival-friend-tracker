/**
 * Character outfit rules (data-model.md "Item catalogue", "No outfit", "Resolved outfit", "Look key"):
 * the 17 items, the picker's choice rows and the pure reading of a stored outfit. No React, no storage.
 */
import { COLOR_NAMES, PERSON_COLORS, type PersonColor } from './palette'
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
}

export type OutfitRow = 'shirt' | 'item'

// Stored `accessory` field values (contracts/storage.md); not the seeded accessories removed in T145.
export const ACCESSORY_CHOICES: readonly string[] = ['none', ...ITEM_KEYS]
export const SHIRT_CHOICES: readonly string[] = ['own', ...PERSON_COLORS, 'bare']

export interface ResolvedOutfit {
  /** Hex, or null for a topless torso. */
  shirt: string | null
  item: ItemKey | 'none'
}

/** What a person without a stored outfit wears, and the picker's starting draft (FR-012). */
export const NO_OUTFIT: Outfit = { shirt: 'own', item: 'none' }

export const isItemKey = (value: string): value is ItemKey => (ITEM_KEYS as readonly string[]).includes(value)

const paletteHex = (value: string): PersonColor | undefined =>
  PERSON_COLORS.find((c) => c.toLowerCase() === value.toLowerCase())

/** Display name of a choice; an unknown value reads as the row's neutral choice (FR-015). */
export function choiceName(row: OutfitRow, value: string): string {
  if (row === 'item') return ITEMS.find((i) => i.key === value)?.name ?? 'Rien'
  if (value === 'bare') return 'Torse nu'
  const hex = paletteHex(value)
  return hex ? COLOR_NAMES[hex] : 'Ma couleur'
}

/** Arrow press: wraps around; an unknown value behaves like the first choice, so next lands on it. */
export function stepChoice(choices: readonly string[], value: string, delta: 1 | -1 | number): string {
  const at = choices.indexOf(value)
  const from = at < 0 ? 0 : at
  const to = at < 0 && delta < 0 ? choices.length + delta : from + delta
  return choices[((to % choices.length) + choices.length) % choices.length]
}

export function resolveOutfit(person: { color: string; outfit?: Outfit }): ResolvedOutfit {
  const { shirt, item: stored } = person.outfit ?? NO_OUTFIT
  return {
    shirt: shirt === 'bare' ? null : (paletteHex(shirt) ?? person.color),
    item: isItemKey(stored) ? stored : 'none',
  }
}

/** Compared by `sameCast` and the card stage to redraw a character only when its look changed. */
export const lookKey = (resolved: ResolvedOutfit): string => `${resolved.shirt ?? 'bare'}|${resolved.item}`

/** The resolved outfit of a look key (the cast carries the key only); anything unknown reads as plain. */
export function outfitOfLook(look: string, colour: string): ResolvedOutfit {
  const [shirt = '', stored = ''] = look.split('|')
  return {
    shirt: shirt === 'bare' ? null : (paletteHex(shirt) ?? colour),
    item: isItemKey(stored) ? stored : 'none',
  }
}
