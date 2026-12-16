import { describe, expect, it, test } from 'vitest'
import {
  ACCESSORY_CHOICES,
  ITEMS,
  ITEM_DESCRIPTIONS,
  ITEM_KEYS,
  NO_OUTFIT,
  SHIRT_BARE,
  SHIRT_CHOICES,
  SHIRT_WORN,
  choiceName,
  dotColour,
  shirtRowValue,
  lookKey,
  outfitOfLook,
  resolveOutfit,
  shirtAsColour,
  stepChoice,
  stepShirt,
} from '@/domain/outfit'
import { BARE_DOT, SCENE_HAIR_CHOICES, SCENE_SKIN } from '@/domain/golden-hour'
import { COLOR_NAMES, PERSON_COLORS } from '@/domain/palette'
import { personSchema } from '@/domain/schema'
import type { Outfit } from '@/domain/types'

const person = (outfit?: { shirt: string; item: string; skin?: string; hair?: string }) => ({ color: '#16A34A', outfit })

describe('item catalogue', () => {
  it('lists the 18 items in the FR-003 order with unique keys', () => {
    expect(ITEM_KEYS).toEqual([
      'elf-hat', 'mushroom-hat', 'bucket-hat', 'flower-crown', 'led-cat-ears', 'alien-antennae',
      'top-hat', 'bandana', 'kaleido-glasses', 'totem', 'poi', 'chai', 'didgeridoo', 'wings',
      'unicorn-backpack', 'flamingo-ring', 'glow-bracelets', 'star-beanie',
    ])
    expect(new Set(ITEM_KEYS).size).toBe(18)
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
  it('Accessoire row: Rien then the 18 items', () => {
    expect(ACCESSORY_CHOICES).toEqual(['none', ...ITEM_KEYS])
    expect(choiceName('item', 'none')).toBe('Rien')
    expect(choiceName('item', 'bucket-hat')).toBe('Bob à motifs')
  })

  // 009 FR-001: "Ma couleur" is gone; the row is the 21 colours then "Torse nu" (row values, never stored).
  it('Haut row: the 21 colours in COLOR_NAMES order, then Torse nu', () => {
    expect(SHIRT_CHOICES).toEqual([...PERSON_COLORS, 'bare'])
    expect(SHIRT_CHOICES).toHaveLength(22)
    expect(SHIRT_CHOICES).not.toContain('own')
    expect(SHIRT_CHOICES.slice(0, -1).map((c) => choiceName('shirt', c, '#16A34A'))).toEqual(
      PERSON_COLORS.map((c) => COLOR_NAMES[c]),
    )
    expect(choiceName('shirt', 'bare', '#16A34A')).toBe('Torse nu')
    expect(SHIRT_WORN).toBe('own')
    expect(SHIRT_BARE).toBe('bare')
  })

  it("Haut row names 'own' and an unknown value by the person colour, never Ma couleur", () => {
    expect(choiceName('shirt', 'own', '#16A34A')).toBe('Vert')
    expect(choiceName('shirt', '#123456', '#16A34A')).toBe('Vert')
    expect(choiceName('shirt', 'cape', '#2563EB')).toBe('Bleu')
    // A lower-case palette colour (personSchema accepts any case) still reads its name.
    expect(choiceName('shirt', 'own', '#dc2626')).toBe('Rouge')
    expect(choiceName('shirt', '#dc2626', '#16A34A')).toBe('Rouge')
  })

  it('a colour outside the 21 reads "Autre couleur"', () => {
    expect(choiceName('shirt', '#123456', '#123456')).toBe('Autre couleur')
    expect(choiceName('shirt', 'own', '#123456')).toBe('Autre couleur')
  })

  it('arrows wrap in both directions', () => {
    expect(stepChoice(ACCESSORY_CHOICES, 'none', 3)).toBe('bucket-hat')
    expect(stepChoice(ACCESSORY_CHOICES, 'star-beanie', 1)).toBe('none')
    expect(stepChoice(ACCESSORY_CHOICES, 'none', -1)).toBe('star-beanie')
    expect(stepShirt('bare', 1)).toBe('#DC2626')
    expect(stepShirt('#DC2626', -1)).toBe('bare')
    expect(stepShirt('#020202', 1)).toBe('#7FFF00')
    expect(stepShirt('#7FFF00', 1)).toBe('bare')
    expect(stepShirt('#16A34A', -1)).toBe('#65A30D')
    expect(stepShirt('#16A34A', 1)).toBe('#0D9488')
  })

  it('Haut row: 22 presses from Rouge read the 21 names, Torse nu, then Rouge again', () => {
    const names: string[] = []
    let value = '#DC2626'
    for (let i = 0; i < 22; i++) {
      value = stepShirt(value, 1)
      names.push(choiceName('shirt', value, '#16A34A'))
    }
    expect(names).toEqual([...PERSON_COLORS.slice(1).map((c) => COLOR_NAMES[c]), 'Torse nu', 'Rouge'])
  })

  // R8: stepChoice treats an unknown value as index 0, so next would give "Orange"; the shirt row does not.
  it('Haut row from a colour outside the palette: next is Rouge, previous is Torse nu', () => {
    expect(stepChoice(SHIRT_CHOICES, '#123456', 1)).toBe('#EA580C')
    expect(stepShirt('#123456', 1)).toBe('#DC2626')
    expect(stepShirt('#123456', -1)).toBe('bare')
    expect(stepShirt('#dc2626', 1)).toBe('#EA580C')
  })

  it('Accessoire row keeps the unknown rule: an unknown value acts as Rien', () => {
    expect(stepChoice(ACCESSORY_CHOICES, 'future-item', 1)).toBe('elf-hat')
    expect(stepChoice(ACCESSORY_CHOICES, 'future-item', -1)).toBe('star-beanie')
    expect(choiceName('item', 'future-item')).toBe('Rien')
  })
})

describe('resolveOutfit and lookKey', () => {
  it('no outfit = plain character in the person colour', () => {
    expect(NO_OUTFIT).toEqual({ shirt: 'own', item: 'none' })
    expect(resolveOutfit(person())).toEqual({ shirt: '#16A34A', item: 'none', skin: null, hair: null })
  })

  // A raw, unread shape: a 007 hex shirt still resolves to that hex (resolveOutfit is unchanged, 009 R5).
  it('resolves own, palette hex, bare, unknown', () => {
    expect(resolveOutfit(person({ shirt: 'own', item: 'totem' }))).toEqual({ shirt: '#16A34A', item: 'totem', skin: null, hair: null })
    expect(resolveOutfit(person({ shirt: '#DC2626', item: 'none' })).shirt).toBe('#DC2626')
    expect(resolveOutfit(person({ shirt: '#dc2626', item: 'none' })).shirt).toBe('#DC2626')
    expect(resolveOutfit(person({ shirt: 'bare', item: 'none' })).shirt).toBeNull()
    expect(resolveOutfit(person({ shirt: '#123456', item: 'future' }))).toEqual({ shirt: '#16A34A', item: 'none', skin: null, hair: null })
  })

  it('look key joins shirt (hex or bare) and item', () => {
    expect(lookKey({ shirt: '#16A34A', item: 'elf-hat', skin: null, hair: null })).toBe('#16A34A|elf-hat')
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
      for (const item of [...ITEM_KEYS, 'none' as const]) expect(outfitOfLook(lookKey({ shirt, item, skin: null, hair: null }), '#16A34A')).toEqual({ shirt, item, skin: null, hair: null })
    }
    for (const skin of SCENE_SKIN) expect(outfitOfLook(lookKey({ shirt: '#16A34A', item: 'elf-hat', skin, hair: null }), '#16A34A')).toEqual({ shirt: '#16A34A', item: 'elf-hat', skin, hair: null })
    expect(outfitOfLook('#123456|future', '#16A34A')).toEqual({ shirt: '#16A34A', item: 'none', skin: null, hair: null })
    expect(outfitOfLook('', '#16A34A')).toEqual({ shirt: '#16A34A', item: 'none', skin: null, hair: null })
  })
})

const AT = '2026-12-01T10:00:00.000Z'
const stored = (color: string, outfit?: Outfit) => (outfit ? { color, outfit } : { color })

describe('shirtAsColour (009 contracts/storage.md "Migration table")', () => {
  it('a palette hex shirt different from the colour sets the colour, the shirt becomes own', () => {
    const person = { id: 'p', name: 'Léa', updatedAt: AT, ...stored('#16A34A', { shirt: '#DC2626', item: 'chai', glow: 'neon' }) }
    expect(shirtAsColour(person)).toEqual({ ...person, color: '#DC2626', outfit: { shirt: 'own', item: 'chai', glow: 'neon' } })
  })

  it('a palette hex shirt equal to the colour (any case) becomes own, colour in palette case', () => {
    expect(shirtAsColour(stored('#16A34A', { shirt: '#16a34a', item: 'none' }))).toEqual(stored('#16A34A', { shirt: 'own', item: 'none' }))
    expect(shirtAsColour(stored('#16a34a', { shirt: '#16A34A', item: 'none' }))).toEqual(stored('#16A34A', { shirt: 'own', item: 'none' }))
  })

  it('a lower-case palette hex different from the colour reads in palette case', () => {
    expect(shirtAsColour(stored('#16A34A', { shirt: '#dc2626', item: 'none' })).color).toBe('#DC2626')
  })

  test.each([
    ['absent outfit', stored('#16A34A')],
    ['own', stored('#16A34A', { shirt: 'own', item: 'totem' })],
    ['bare', stored('#16A34A', { shirt: 'bare', item: 'none' })],
    ['non-palette hex', stored('#16A34A', { shirt: '#123456', item: 'none' })],
    ['unknown string', stored('#16A34A', { shirt: 'cape', item: 'future' })],
    ['colour outside the palette', stored('#123456', { shirt: 'own', item: 'none' })],
  ])('%s: the same object back', (_label, person) => {
    expect(shirtAsColour(person)).toBe(person)
  })

  it('never touches updatedAt, item or extra keys, and is idempotent', () => {
    const person = { id: 'p', name: 'Léa', updatedAt: AT, ...stored('#16A34A', { shirt: '#2563EB', item: 'jetpack', feet: 'boots' }) }
    const once = shirtAsColour(person)
    expect(once.updatedAt).toBe(AT)
    expect(once.outfit).toEqual({ shirt: 'own', item: 'jetpack', feet: 'boots' })
    expect(shirtAsColour(once)).toBe(once)
  })
})

// 009 R8: the value the picker's "Haut" row shows for the live person, never 'own'.
describe('shirtRowValue', () => {
  it.each<[string, { color: string; outfit?: Outfit }, string]>([
    ['no outfit', { color: '#16A34A' }, '#16A34A'],
    ["'own'", { color: '#16A34A', outfit: { shirt: SHIRT_WORN, item: 'none' } }, '#16A34A'],
    ['an unknown shirt', { color: '#16A34A', outfit: { shirt: 'stripes', item: 'none' } }, '#16A34A'],
    ['topless', { color: '#16A34A', outfit: { shirt: SHIRT_BARE, item: 'none' } }, SHIRT_BARE],
    ['a lower-case palette colour', { color: '#16a34a' }, '#16A34A'],
    ['a colour outside the 21', { color: '#123456' }, '#123456'],
  ])('%s', (_name, person, shown) => {
    expect(shirtRowValue(person)).toBe(shown)
  })
})

describe('dotColour', () => {
  it('is the person colour, or white while topless', () => {
    expect(dotColour(stored('#16A34A'))).toBe('#16A34A')
    expect(dotColour(stored('#16A34A', { shirt: 'own', item: 'none' }))).toBe('#16A34A')
    expect(dotColour(stored('#16A34A', { shirt: '#123456', item: 'none' }))).toBe('#16A34A')
    expect(dotColour(stored('#16A34A', { shirt: 'bare', item: 'none' }))).toBe(BARE_DOT)
    expect(BARE_DOT).toBe('#FFFFFF')
  })
})

// 009 R5, the data half of SC-003: what the scene draws as the shirt is what the dot shows.
describe('shirt = dot for every stored shape as read', () => {
  const shapes: unknown[] = [
    undefined,
    null,
    5,
    {},
    { shirt: 'own', item: 'none' },
    { shirt: 'bare', item: 'elf-hat' },
    { shirt: '#16A34A', item: 'none' },
    { shirt: '#16a34a', item: 'none' },
    { shirt: '#DC2626', item: 'totem' },
    { shirt: '#020202', item: 'none' },
    { shirt: '#123456', item: 'future' },
    { shirt: 'cape', item: 'none' },
    { shirt: 3, item: 'chai' },
    { shirt: 'x'.repeat(41), item: 'none' },
    { shirt: '#68a7ea', item: 'wings', glow: 'neon' },
  ]
  const colours = ['#16A34A', '#16a34a', '#020202', '#123456']

  it('resolveOutfit(p).shirt ?? BARE_DOT equals dotColour(p)', () => {
    for (const color of colours) {
      for (const outfit of shapes) {
        const read = personSchema.parse({ id: 'p', name: 'Léa', color, updatedAt: AT, outfit })
        expect(resolveOutfit(read).shirt ?? BARE_DOT, `${color} ${JSON.stringify(outfit)}`).toBe(dotColour(read))
      }
    }
  })
})

describe('chosen skin (012)', () => {
  // Given a stored skin
  // When the outfit is resolved
  // Then a tone of the eight reads in canonical case, anything else reads as seeded (null)
  it('resolves a stored skin to its tone, anything else to null', () => {
    expect(resolveOutfit(person({ shirt: 'own', item: 'none' })).skin).toBeNull()
    expect(resolveOutfit(person({ shirt: 'own', item: 'none', skin: '#7a4a2e' })).skin).toBe('#7A4A2E')
    for (const junk of ['#F2C7A5', 'pink', '', '#7A4A2E ']) {
      expect(resolveOutfit(person({ shirt: 'own', item: 'none', skin: junk })).skin).toBeNull()
    }
  })

  // Given a skin is chosen
  // When the look key is built
  // Then it gains a third segment, and stays byte-identical without a skin
  it('adds a third look-key segment only when a skin is chosen', () => {
    expect(lookKey({ shirt: '#16A34A', item: 'elf-hat', skin: null, hair: null })).toBe('#16A34A|elf-hat')
    expect(lookKey({ shirt: null, item: 'none', skin: null, hair: null })).toBe('bare|none')
    const deepest = SCENE_SKIN[SCENE_SKIN.length - 1]
    expect(lookKey({ shirt: '#16A34A', item: 'elf-hat', skin: deepest, hair: null })).toBe(`#16A34A|elf-hat|${deepest}`)
  })

  // Given a look key written by a newer app
  // When it is read back
  // Then an unknown third segment reads as no skin
  it('reads an unknown third look-key segment as no skin', () => {
    expect(outfitOfLook('#16A34A|elf-hat|#123456', '#16A34A')).toEqual({ shirt: '#16A34A', item: 'elf-hat', skin: null, hair: null })
  })
})

describe('chosen hair (018)', () => {
  const rose = SCENE_HAIR_CHOICES[7]

  // Given a stored hair
  // When the outfit is resolved
  // Then a choice reads in canonical case, anything else reads as seeded (null)
  it('resolves a stored hair to its colour, anything else to null', () => {
    expect(resolveOutfit(person({ shirt: 'own', item: 'none' })).hair).toBeNull()
    expect(resolveOutfit(person({ shirt: 'own', item: 'none', hair: rose.toLowerCase() })).hair).toBe(rose)
    for (const junk of ['pink', '', '#123456']) {
      expect(resolveOutfit(person({ shirt: 'own', item: 'none', hair: junk })).hair).toBeNull()
    }
  })

  // Given a hair is chosen, with or without a skin
  // When the look key is built
  // Then it gains a fourth segment (empty third without skin), and skin-only keys stay three
  it('adds a fourth look-key segment only when a hair is chosen', () => {
    const skin = SCENE_SKIN[7]
    expect(lookKey({ shirt: '#16A34A', item: 'elf-hat', skin: null, hair: null })).toBe('#16A34A|elf-hat')
    expect(lookKey({ shirt: '#16A34A', item: 'elf-hat', skin: null, hair: rose })).toBe(`#16A34A|elf-hat||${rose}`)
    expect(lookKey({ shirt: '#16A34A', item: 'elf-hat', skin, hair: rose })).toBe(`#16A34A|elf-hat|${skin}|${rose}`)
    expect(lookKey({ shirt: '#16A34A', item: 'elf-hat', skin, hair: null })).toBe(`#16A34A|elf-hat|${skin}`)
  })

  // Given every item with every skin and hair
  // When a look key is read back
  // Then the resolved outfit round-trips, an unknown hair segment reading as none
  it('round-trips every item with every skin and hair', () => {
    for (const item of [...ITEM_KEYS, 'none' as const]) {
      for (const skin of [null, SCENE_SKIN[7]]) {
        for (const hair of [null, ...SCENE_HAIR_CHOICES]) {
          expect(outfitOfLook(lookKey({ shirt: '#16A34A', item, skin, hair }), '#16A34A')).toEqual({ shirt: '#16A34A', item, skin, hair })
        }
      }
    }
    expect(outfitOfLook('#16A34A|elf-hat||#123456', '#16A34A')).toEqual({ shirt: '#16A34A', item: 'elf-hat', skin: null, hair: null })
  })
})
