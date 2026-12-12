import { describe, expect, test } from 'vitest'
import { effectiveScene, isPsyStyle, isSceneKey, pickScene, SCENE_KEYS, SCENE_NAMES } from '@/domain/scene-pick'
import type { PickInput } from '@/domain/scene-pick'

function festival(over: Partial<PickInput> = {}): PickInput {
  return {
    name: 'Festival',
    startDate: '2027-07-01',
    endDate: '2027-07-02',
    camping: false,
    musicStyle: 'Rock',
    notes: '',
    ...over,
  }
}

describe('SCENE_KEYS and SCENE_NAMES', () => {
  // Given FR-009
  // Then seven keys in order, each with its French name
  test('seven scenes in FR-009 order with French names', () => {
    expect(SCENE_KEYS).toEqual(['dance-circle', 'spin-jam', 'camp', 'games', 'living-festival', 'swim', 'parade'])
    expect(SCENE_KEYS.map((k) => SCENE_NAMES[k])).toEqual([
      'Le cercle', 'Le spin jam', 'Le camp', 'La récré', 'Le festival vivant', 'La baignade', 'La parade',
    ])
  })
})

describe('isSceneKey', () => {
  // Given the value of the form's scene select
  // Then only the seven keys narrow to SceneKey; '' (Automatique) and unknown values do not
  test.each(SCENE_KEYS)('%s is a scene key', (key) => expect(isSceneKey(key)).toBe(true))
  test.each(['', 'Automatique', 'Swim', 'disco'])('"%s" is not a scene key', (value) => expect(isSceneKey(value)).toBe(false))
})

describe('pickScene rules (FR-028)', () => {
  // Given a name or notes with a parade word, in any case and accent
  // Then rule 1 gives La parade
  test.each([
    ['Grande PARADE', ''],
    ['Fest', 'Défilé et Carnaval le soir'],
    ['Fest', 'une fanfare'],
    ['Fest', 'Arts de rue partout'],
  ])('parade: %s / %s', (name, notes) => {
    expect(pickScene(festival({ name, notes }))).toBe('parade')
  })

  // Rule 2
  test.each([
    ['Lac en fête', ''],
    ['Fest', 'bord de rivière'],
    ['Fest', 'Sur la plage'],
    ['Fest', 'BAIGNADE possible'],
  ])('swim: %s / %s', (name, notes) => {
    expect(pickScene(festival({ name, notes }))).toBe('swim')
  })

  // Rule 3 reads name, style and notes
  test.each([
    { name: 'Cirque en fête' },
    { musicStyle: 'Flow arts' },
    { notes: 'Jonglage et ateliers' },
    { notes: 'acro yoga' },
    { notes: 'Atelier poi' },
  ])('spin jam: %j', (over) => {
    expect(pickScene(festival(over))).toBe('spin-jam')
  })

  // Rule 4: four days or more
  test('four days or more gives Le festival vivant, three does not', () => {
    expect(pickScene(festival({ startDate: '2027-07-01', endDate: '2027-07-04' }))).toBe('living-festival')
    expect(pickScene(festival({ startDate: '2027-07-01', endDate: '2027-07-03' }))).toBe('dance-circle')
  })

  // Rule 5
  test('camping gives Le camp', () => {
    expect(pickScene(festival({ camping: true }))).toBe('camp')
  })

  // Rule 6
  test.each(['Psytrance', 'Trance', 'Techno', 'Électro', 'ELECTRO'])('style %s gives Le cercle', (musicStyle) => {
    expect(pickScene(festival({ musicStyle }))).toBe('dance-circle')
  })

  // Rule 7
  test('no style and no camping gives La récré', () => {
    expect(pickScene(festival({ musicStyle: '' }))).toBe('games')
    expect(pickScene(festival({ musicStyle: '   ' }))).toBe('games')
  })

  // Rule 8
  test('otherwise Le cercle', () => {
    expect(pickScene(festival({ musicStyle: 'Rock' }))).toBe('dance-circle')
    expect(pickScene(festival({ musicStyle: '', camping: true }))).toBe('camp')
  })
})

describe('pickScene rule order and matching', () => {
  // Given a festival matching several rules
  // Then the first rule wins
  test('parade beats swim beats spin jam beats length beats camping beats style', () => {
    const all = { name: 'Parade lac cirque', camping: true, musicStyle: 'Techno', endDate: '2027-07-10' }
    expect(pickScene(festival(all))).toBe('parade')
    expect(pickScene(festival({ ...all, name: 'Lac cirque' }))).toBe('swim')
    expect(pickScene(festival({ ...all, name: 'Cirque' }))).toBe('spin-jam')
    expect(pickScene(festival({ ...all, name: 'Fest' }))).toBe('living-festival')
    expect(pickScene(festival({ ...all, name: 'Fest', endDate: '2027-07-02' }))).toBe('camp')
    expect(pickScene(festival({ ...all, name: 'Fest', endDate: '2027-07-02', camping: false }))).toBe('dance-circle')
  })

  // Given words that only contain a keyword
  // Then they do not match
  test('matches whole words only', () => {
    expect(pickScene(festival({ notes: 'un placard, un lacet, des flowers' }))).toBe('dance-circle')
    expect(pickScene(festival({ name: 'Parader' }))).toBe('dance-circle')
  })

  // Given accents and punctuation
  test('ignores accents and punctuation', () => {
    expect(pickScene(festival({ notes: 'RIVIÈRE!' }))).toBe('swim')
    expect(pickScene(festival({ notes: 'cirque, flow.' }))).toBe('spin-jam')
  })

  // Given a one-day festival
  test('the length counts both end days', () => {
    expect(pickScene(festival({ startDate: '2027-07-01', endDate: '2027-07-01' }))).toBe('dance-circle')
  })
})

describe('effectiveScene (data-model.md Effective scene)', () => {
  // Given a festival with a stored scene, then the same festival on Automatique
  // Then the stored scene wins, else the FR-028 pick (one rule for calendar, card and form)
  test('the stored scene wins over the pick', () => {
    expect(effectiveScene({ ...festival({ notes: 'une fanfare' }), scene: 'swim' })).toBe('swim')
    expect(effectiveScene(festival({ notes: 'une fanfare' }))).toBe('parade')
  })
})

describe('isPsyStyle', () => {
  test.each(['Psytrance', 'PSYTRANCE', 'psy-trance', 'Goa / Trance', 'Progressive trance', '  Psÿtrance '])(
    '%s is psy',
    (style) => expect(isPsyStyle(style)).toBe(true),
  )
  test.each(['Électro', 'Rock', ''])('"%s" is not psy', (style) => expect(isPsyStyle(style)).toBe(false))
})
