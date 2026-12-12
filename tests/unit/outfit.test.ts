import { describe, expect, it } from 'vitest'
import {
  ACCESSORY_CHOICES,
  ITEMS,
  ITEM_DESCRIPTIONS,
  ITEM_KEYS,
  NO_OUTFIT,
  SHIRT_CHOICES,
  choiceName,
  lookKey,
  outfitOfLook,
  resolveOutfit,
  stepChoice,
} from '@/domain/outfit'
import { COLOR_NAMES, PERSON_COLORS } from '@/domain/palette'

const person = (outfit?: { shirt: string; item: string }) => ({ color: '#16A34A', outfit })

describe('item catalogue', () => {
  it('lists the 17 items in the FR-003 order with unique keys', () => {
    expect(ITEM_KEYS).toEqual([
      'elf-hat', 'mushroom-hat', 'bucket-hat', 'flower-crown', 'led-cat-ears', 'alien-antennae',
      'top-hat', 'bandana', 'kaleido-glasses', 'totem', 'poi', 'chai', 'didgeridoo', 'wings',
      'unicorn-backpack', 'flamingo-ring', 'glow-bracelets',
    ])
    expect(new Set(ITEM_KEYS).size).toBe(17)
  })

  it('knows place, French name and hand count of each item', () => {
    const by = Object.fromEntries(ITEMS.map((i) => [i.key, i]))
    expect(by['elf-hat']).toMatchObject({ place: 'head', name: 'Bonnet de lutin', hands: 0 })
    expect(by['kaleido-glasses'].place).toBe('face')
    expect(by.totem).toMatchObject({ place: 'hand', hands: 1 })
    expect(by.chai).toMatchObject({ place: 'hand', hands: 1 })
    expect(by.poi).toMatchObject({ place: 'hands', hands: 2 })
    expect(by.didgeridoo).toMatchObject({ place: 'hands', hands: 2 })
    expect(by.wings.place).toBe('back')
    expect(by['flamingo-ring'].place).toBe('waist')
    expect(by['glow-bracelets'].place).toBe('wrists')
  })

  it('gives every item one short plain French description for the picker without WebGL (FR-018)', () => {
    for (const key of ITEM_KEYS) {
      const text = ITEM_DESCRIPTIONS[key]
      expect(text, key).toMatch(/^[a-zéèêà].{8,90}\.$/)
    }
    expect(ITEM_DESCRIPTIONS['elf-hat']).toBe('un bonnet pointu multicolore avec un grelot.')
  })

  it('describes the totem in inclusive French (feature 008)', () => {
    expect(ITEM_DESCRIPTIONS.totem).toBe('un grand bâton décoré, levé d’une main pour que les copaines te retrouvent.')
    for (const key of ITEM_KEYS) expect(ITEM_DESCRIPTIONS[key], key).not.toMatch(/\b(amis?|copains?)\b/)
  })
})

describe('choice rows', () => {
  it('Accessoire row: Rien then the 17 items', () => {
    expect(ACCESSORY_CHOICES).toEqual(['none', ...ITEM_KEYS])
    expect(choiceName('item', 'none')).toBe('Rien')
    expect(choiceName('item', 'bucket-hat')).toBe('Bob à motifs')
  })

  it('Haut row: Ma couleur, 12 colours in COLOR_NAMES order, Torse nu', () => {
    expect(SHIRT_CHOICES).toEqual(['own', ...PERSON_COLORS, 'bare'])
    expect(SHIRT_CHOICES.slice(1, 13).map((c) => choiceName('shirt', c))).toEqual(
      PERSON_COLORS.map((c) => COLOR_NAMES[c]),
    )
    expect(choiceName('shirt', 'own')).toBe('Ma couleur')
    expect(choiceName('shirt', 'bare')).toBe('Torse nu')
  })

  it('arrows wrap in both directions', () => {
    expect(stepChoice(ACCESSORY_CHOICES, 'none', 3)).toBe('bucket-hat')
    expect(stepChoice(ACCESSORY_CHOICES, 'glow-bracelets', 1)).toBe('none')
    expect(stepChoice(ACCESSORY_CHOICES, 'none', -1)).toBe('glow-bracelets')
    expect(stepChoice(SHIRT_CHOICES, 'bare', 1)).toBe('own')
  })

  it('an unknown value acts as the neutral first choice: next goes to the first item, previous to the last', () => {
    expect(stepChoice(ACCESSORY_CHOICES, 'future-item', 1)).toBe('elf-hat')
    expect(stepChoice(ACCESSORY_CHOICES, 'future-item', -1)).toBe('glow-bracelets')
    expect(choiceName('item', 'future-item')).toBe('Rien')
    expect(choiceName('shirt', '#123456')).toBe('Ma couleur')
  })
})

describe('resolveOutfit and lookKey', () => {
  it('no outfit = plain character in the person colour', () => {
    expect(NO_OUTFIT).toEqual({ shirt: 'own', item: 'none' })
    expect(resolveOutfit(person())).toEqual({ shirt: '#16A34A', item: 'none' })
  })

  it('resolves own, palette hex, bare, unknown', () => {
    expect(resolveOutfit(person({ shirt: 'own', item: 'totem' }))).toEqual({ shirt: '#16A34A', item: 'totem' })
    expect(resolveOutfit(person({ shirt: '#DC2626', item: 'none' })).shirt).toBe('#DC2626')
    expect(resolveOutfit(person({ shirt: '#dc2626', item: 'none' })).shirt).toBe('#DC2626')
    expect(resolveOutfit(person({ shirt: 'bare', item: 'none' })).shirt).toBeNull()
    expect(resolveOutfit(person({ shirt: '#123456', item: 'future' }))).toEqual({ shirt: '#16A34A', item: 'none' })
  })

  it('look key joins shirt (hex or bare) and item', () => {
    expect(lookKey({ shirt: '#16A34A', item: 'elf-hat' })).toBe('#16A34A|elf-hat')
    expect(lookKey(resolveOutfit(person({ shirt: 'bare', item: 'none' })))).toBe('bare|none')
  })

  it('two outfits with the same resolved look share a key', () => {
    const a = lookKey(resolveOutfit(person({ shirt: 'own', item: 'none' })))
    const b = lookKey(resolveOutfit(person({ shirt: '#16A34A', item: 'future' })))
    expect(a).toBe(b)
  })

  // T145: the cast carries the look key only; the engine reads the outfit back from it.
  it('a look key reads back as the resolved outfit; anything else as the plain character', () => {
    for (const shirt of [...PERSON_COLORS, null]) {
      for (const item of [...ITEM_KEYS, 'none' as const]) expect(outfitOfLook(lookKey({ shirt, item }), '#16A34A')).toEqual({ shirt, item })
    }
    expect(outfitOfLook('#123456|future', '#16A34A')).toEqual({ shirt: '#16A34A', item: 'none' })
    expect(outfitOfLook('', '#16A34A')).toEqual({ shirt: '#16A34A', item: 'none' })
  })
})
