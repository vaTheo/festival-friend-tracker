import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { SCENE_HAIR_CHOICES, SCENE_SKIN } from '@/domain/golden-hour'
import { defaultHair, defaultSkin, hairName, SHIRT_CHOICES } from '@/domain/outfit'
import { COLOR_NAMES, PERSON_COLORS } from '@/domain/palette'
import type { Outfit, Person } from '@/domain/types'
import { OutfitPicker } from '@/features/people/OutfitPicker'

// 007 T156 and 009 T178 (FR-001, FR-004, contracts/ui.md "Outfit picker", data-model.md "Picker draft"):
// the dialog's rows ("Haut" = the 21 colours then "Torse nu"), the dot, random draw, save and cancel;
// 009 T179 (FR-015, contracts/ui.md "Swatches under the row"): the 22 swatches under the "Haut" row.
// jsdom has no WebGL: the engine refuses, so the preview shows its text form.
vi.mock('@/features/scenes/engine/scene-engine', () => ({
  createSceneEngine: () => {
    throw new Error('no WebGL')
  },
}))

const lea: Person = { id: 'p-lea', name: 'Léa', color: '#16A34A', updatedAt: '2027-05-01T10:00:00.000Z' }

function open(person: Person | undefined = lea, onSave = vi.fn((_id: string, _o: Outfit) => true)) {
  const onClose = vi.fn()
  const view = render(<OutfitPicker person={person} onSave={onSave} onClose={onClose} />)
  return { onSave, onClose, view, user: userEvent.setup() }
}

const dialog = () => screen.getByRole('dialog', { name: 'Personnage de Léa' })
const rowOf = (label: 'Cheveux' | 'Haut' | 'Accessoire') => within(dialog()).getByRole('group', { name: label })
const choiceOf = (label: 'Cheveux' | 'Haut' | 'Accessoire') => within(rowOf(label)).getByTestId('outfit-choice')
const arrow = (name: string) => within(dialog()).getByRole('button', { name })
const announce = () => screen.getByTestId('outfit-announce')
const preview = () => screen.getByTestId('outfit-preview')
const dot = () => within(rowOf('Haut')).getByTestId('outfit-dot')

afterEach(() => vi.restoreAllMocks())

/** An opener button and its picker, as an entry point mounts them (research R21). */
function Opener({ onSave }: { onSave(personId: string, outfit: Outfit): boolean }) {
  const [person, setPerson] = useState<Person | undefined>(undefined)
  return (
    <>
      <button onClick={() => setPerson(lea)}>Personnage</button>
      <OutfitPicker person={person} onSave={onSave} onClose={() => setPerson(undefined)} />
    </>
  )
}

describe('OutfitPicker', () => {
  test('opens on the person\'s look: title, arrow rows in order, the colour\'s name, focus on "Haut : précédent"', () => {
    open()
    expect(dialog()).toHaveAttribute('data-testid', 'outfit-picker')
    expect(dialog()).toHaveAttribute('data-person-id', 'p-lea')
    const rows = within(dialog()).getAllByTestId('outfit-row')
    expect(rows.map((r) => r.dataset.place)).toEqual(['hair', 'shirt', 'item'])
    expect(choiceOf('Haut')).toHaveTextContent('Vert')
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#16A34A')
    expect(choiceOf('Accessoire')).toHaveTextContent('Rien')
    expect(preview()).toHaveAttribute('data-outfit', '#16A34A|none')
    expect(arrow('Haut : précédent')).toHaveFocus()
  })

  test('arrows step and wrap; each step is announced and shown in the draft marker', async () => {
    const { user } = open()
    for (let i = 0; i < 3; i++) await user.click(arrow('Accessoire : suivant'))
    expect(choiceOf('Accessoire')).toHaveTextContent('Bob à motifs')
    expect(announce()).toHaveTextContent('Accessoire : Bob à motifs')
    expect(preview()).toHaveAttribute('data-outfit', '#16A34A|bucket-hat')
    for (let i = 0; i < 4; i++) await user.click(arrow('Accessoire : précédent'))
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet étoile')
    expect(rowOf('Accessoire')).toHaveAttribute('data-value', 'star-beanie')
    await user.click(arrow('Haut : précédent'))
    expect(choiceOf('Haut')).toHaveTextContent('Vert pomme')
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#65A30D')
    expect(announce()).toHaveTextContent('Haut : Vert pomme')
    for (let i = 0; i < 3; i++) await user.click(arrow('Haut : précédent'))
    expect(choiceOf('Haut')).toHaveTextContent('Rouge')
    await user.click(arrow('Haut : précédent'))
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
    expect(rowOf('Haut')).toHaveAttribute('data-value', 'bare')
    expect(announce()).toHaveTextContent('Haut : Torse nu')
    expect(preview()).toHaveAttribute('data-outfit', 'bare|star-beanie')
    await user.click(arrow('Haut : suivant'))
    expect(choiceOf('Haut')).toHaveTextContent('Rouge')
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#DC2626')
  })

  test('the "Haut" row is the 21 colours then "Torse nu": 22 choices, never "Ma couleur", "Chartreuse" wraps to "Torse nu"', async () => {
    const { user } = open()
    const seen: string[] = []
    for (let i = 0; i < SHIRT_CHOICES.length; i++) {
      await user.click(arrow('Haut : suivant'))
      seen.push(rowOf('Haut').dataset.value ?? '')
      expect(choiceOf('Haut')).not.toHaveTextContent('Ma couleur')
    }
    expect(seen).toHaveLength(22)
    expect([...seen].sort()).toEqual([...SHIRT_CHOICES].sort())
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#16A34A')
    expect(seen[seen.indexOf('#020202') + 1]).toBe('#7FFF00')
    expect(seen[seen.indexOf('#7FFF00') + 1]).toBe('bare')
  })

  test('the dot beside the row shows the shown colour, white while topless, in the same render as the name', async () => {
    const { user } = open()
    expect(dot()).toHaveAttribute('data-dot', '#16A34A')
    expect(dot()).toHaveAttribute('aria-hidden', 'true')
    expect(dot().style.backgroundColor).toBe('rgb(22, 163, 74)')
    await user.click(arrow('Haut : suivant'))
    expect(choiceOf('Haut')).toHaveTextContent('Turquoise')
    expect(dot()).toHaveAttribute('data-dot', '#0D9488')
    for (let i = 0; i < 6; i++) await user.click(arrow('Haut : précédent'))
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
    expect(dot()).toHaveAttribute('data-dot', 'white')
    expect(dot().style.backgroundColor).toBe('rgb(255, 255, 255)')
    expect(within(dialog()).queryByTestId('outfit-swatch')).toBeNull()
  })

  test('a topless person opens on "Torse nu" with a white dot', () => {
    open({ ...lea, outfit: { shirt: 'bare', item: 'none' } })
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
    expect(rowOf('Haut')).toHaveAttribute('data-value', 'bare')
    expect(dot()).toHaveAttribute('data-dot', 'white')
    expect(preview()).toHaveAttribute('data-outfit', 'bare|none')
  })

  test('"Au hasard" draws over the 21 "Haut" choices, redraws once when it equals the shown look, saves nothing', async () => {
    // First draw (Vert, Rien) is the shown look itself; the second gives "Rouge" and the first item.
    const draws = [4.5 / 21, 0, 0.5 / 21, 1.5 / 18]
    vi.spyOn(Math, 'random').mockImplementation(() => draws.shift() ?? 0)
    const { user, onSave } = open()
    await user.click(arrow('Au hasard'))
    expect(choiceOf('Haut')).toHaveTextContent('Rouge')
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet de lutin')
    expect(dot()).toHaveAttribute('data-dot', '#DC2626')
    expect(preview()).toHaveAttribute('data-outfit', '#DC2626|elf-hat')
    expect(announce()).toHaveTextContent('Tenue au hasard : Rouge, Bonnet de lutin')
    expect(onSave).not.toHaveBeenCalled()
  })

  test('"Au hasard" can land on "Torse nu", the last of the 22', async () => {
    const draws = [21.5 / 22, 0]
    vi.spyOn(Math, 'random').mockImplementation(() => draws.shift() ?? 0)
    const { user } = open()
    await user.click(arrow('Au hasard'))
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
    expect(announce()).toHaveTextContent('Tenue au hasard : Torse nu, Rien')
  })

  test('"Enregistrer" saves the outfit with the picked colour as its shirt, then closes', async () => {
    const { user, onSave, onClose } = open()
    await user.click(arrow('Accessoire : suivant'))
    await user.click(arrow('Haut : précédent'))
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: '#65A30D', item: 'elf-hat' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  test('"Torse nu" is saved as bare', async () => {
    const { user, onSave } = open()
    for (let i = 0; i < 5; i++) await user.click(arrow('Haut : précédent'))
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: 'bare', item: 'none' })
  })

  test('the untouched plain look is saved too, with the stored shirt: choosing it counts', async () => {
    const { user, onSave } = open()
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: 'own', item: 'none' })
  })

  test('a refused save keeps the picker open with the draft', async () => {
    const { user, onClose } = open(lea, vi.fn(() => false))
    await user.click(arrow('Accessoire : suivant'))
    await user.click(arrow('Haut : suivant'))
    await user.click(arrow('Enregistrer'))
    expect(onClose).not.toHaveBeenCalled()
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet de lutin')
    expect(choiceOf('Haut')).toHaveTextContent('Turquoise')
  })

  test.each([
    ['Annuler', (user: ReturnType<typeof userEvent.setup>) => user.click(arrow('Annuler'))],
    ['Fermer', (user: ReturnType<typeof userEvent.setup>) => user.click(arrow('Fermer'))],
    ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
  ])('"%s" closes without saving', async (_name, leave) => {
    const { user, onSave, onClose } = open()
    await user.click(arrow('Accessoire : suivant'))
    await user.click(arrow('Haut : suivant'))
    await leave(user)
    expect(onSave).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  test.each(['Annuler', 'Enregistrer'])(
    'focus goes back to the control that opened the picker after "%s"',
    async (button) => {
      const user = userEvent.setup()
      render(<Opener onSave={() => true} />)
      await user.click(screen.getByRole('button', { name: 'Personnage' }))
      await user.click(arrow(button))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByRole('button', { name: 'Personnage' })).toHaveFocus()
    },
  )

  test('unknown stored values show the person\'s colour and "Rien", and are saved back when untouched', async () => {
    const outfit: Outfit = { shirt: 'stripes', item: 'space-helmet', hair: 'mohawk' }
    const { user, onSave } = open({ ...lea, outfit })
    expect(choiceOf('Haut')).toHaveTextContent('Vert')
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#16A34A')
    expect(choiceOf('Accessoire')).toHaveTextContent('Rien')
    expect(rowOf('Accessoire')).toHaveAttribute('data-value', 'space-helmet')
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', outfit)
  })

  test('a touched "Haut" row replaces an unknown shirt and keeps the unknown item and extra keys', async () => {
    const outfit: Outfit = { shirt: '#123456', item: 'space-helmet', hair: 'mohawk' }
    const { user, onSave } = open({ ...lea, outfit })
    await user.click(arrow('Haut : précédent'))
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: '#65A30D', item: 'space-helmet', hair: 'mohawk' })
  })

  test('a person colour outside the 21 reads "Autre couleur" with its dot; next is "Rouge", previous "Torse nu"', async () => {
    const odd = { ...lea, color: '#123456' }
    const { user, view, onSave } = open(odd)
    expect(choiceOf('Haut')).toHaveTextContent('Autre couleur')
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#123456')
    expect(dot()).toHaveAttribute('data-dot', '#123456')
    await user.click(arrow('Haut : suivant'))
    expect(choiceOf('Haut')).toHaveTextContent('Rouge')
    view.unmount()
    const again = open(odd, onSave)
    await again.user.click(arrow('Haut : précédent'))
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
  })

  test('a palette colour stored in lower case reads its name and shows in palette case', () => {
    open({ ...lea, color: '#16a34a' })
    expect(choiceOf('Haut')).toHaveTextContent('Vert')
    expect(choiceOf('Haut')).not.toHaveTextContent('Autre couleur')
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#16A34A')
    expect(dot()).toHaveAttribute('data-dot', '#16A34A')
  })

  test('from an unknown item, next lands on the first item and previous on the last', async () => {
    const { user } = open({ ...lea, outfit: { shirt: 'own', item: 'space-helmet' } })
    await user.click(arrow('Accessoire : suivant'))
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet de lutin')
    await user.click(arrow('Accessoire : précédent'))
    await user.click(arrow('Accessoire : précédent'))
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet étoile')
  })

  test('without WebGL the preview is text: the shown dot, name, choices, the item\'s plain description', async () => {
    const { user } = open()
    const box = preview()
    expect(box).toHaveAttribute('aria-hidden', 'true')
    expect(await within(box).findByText('Haut : Vert · Accessoire : Rien')).toBeInTheDocument()
    expect(box).toHaveAttribute('data-preview', 'text')
    expect(box).toHaveAttribute('data-scenes-ready', 'true')
    expect(box).toHaveTextContent('Léa')
    const textDot = () => box.querySelector<HTMLElement>('p > span[aria-hidden="true"]')!
    expect(textDot().style.backgroundColor).toBe('rgb(22, 163, 74)')
    await user.click(arrow('Accessoire : suivant'))
    await user.click(arrow('Haut : suivant'))
    expect(box).toHaveTextContent('Haut : Turquoise · Accessoire : Bonnet de lutin')
    expect(box).toHaveTextContent(/Bonnet de lutin : .+\./)
    expect(textDot().style.backgroundColor).toBe('rgb(13, 148, 136)')
    for (let i = 0; i < 6; i++) await user.click(arrow('Haut : précédent'))
    expect(box).toHaveTextContent('Haut : Torse nu · Accessoire : Bonnet de lutin')
    expect(textDot().style.backgroundColor).toBe('rgb(255, 255, 255)')
  })

  test('no person (never opened, or deleted meanwhile): no dialog; deleting closes it without saving', () => {
    const { view, onSave } = open()
    expect(dialog()).toBeInTheDocument()
    view.rerender(<OutfitPicker person={undefined} onSave={onSave} onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onSave).not.toHaveBeenCalled()
  })

  test('an untouched "Haut" row follows the live colour and shirt (sync, another tab) and saves what it shows', async () => {
    const { user, view, onSave } = open()
    await user.click(arrow('Accessoire : suivant'))
    view.rerender(<OutfitPicker person={{ ...lea, color: '#DC2626' }} onSave={onSave} onClose={vi.fn()} />)
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet de lutin')
    expect(choiceOf('Haut')).toHaveTextContent('Rouge')
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#DC2626')
    expect(dot()).toHaveAttribute('data-dot', '#DC2626')
    expect(preview()).toHaveAttribute('data-outfit', '#DC2626|elf-hat')
    view.rerender(<OutfitPicker person={{ ...lea, color: '#DC2626', outfit: { shirt: 'bare', item: 'none' } }} onSave={onSave} onClose={vi.fn()} />)
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: 'bare', item: 'elf-hat' })
  })

  test('a touched "Haut" row keeps its draft when the live colour changes', async () => {
    const { user, view, onSave } = open()
    await user.click(arrow('Haut : suivant'))
    view.rerender(<OutfitPicker person={{ ...lea, color: '#DC2626' }} onSave={onSave} onClose={vi.fn()} />)
    expect(choiceOf('Haut')).toHaveTextContent('Turquoise')
    expect(dot()).toHaveAttribute('data-dot', '#0D9488')
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: '#0D9488', item: 'none' })
  })
})

describe('OutfitPicker swatches (009 FR-015)', () => {
  const swatchGroup = () => within(dialog()).getByRole('radiogroup', { name: 'Haut' })
  const swatches = () => within(swatchGroup()).getAllByRole('radio')
  const swatch = (name: string) => within(swatchGroup()).getByRole('radio', { name })
  const checked = () => swatches().filter((s) => s.getAttribute('aria-checked') === 'true')
  const tabStops = () => swatches().filter((s) => s.tabIndex === 0)

  test('22 radios named "Haut", in the row\'s order, each with its dot; the shown colour is checked', () => {
    open()
    expect(swatchGroup()).toHaveAttribute('data-testid', 'shirt-swatches')
    expect(swatches().map((s) => s.dataset.value)).toEqual(SHIRT_CHOICES)
    expect(swatches().map((s) => s.getAttribute('aria-label'))).toEqual([...PERSON_COLORS.map((c) => COLOR_NAMES[c]), 'Torse nu'])
    expect(swatches().every((s) => s.dataset.testid === 'shirt-swatch')).toBe(true)
    expect(checked()).toEqual([swatch('Vert')])
    expect(tabStops()).toEqual([swatch('Vert')])
    const dotIn = (s: HTMLElement) => s.querySelector<HTMLElement>('span[aria-hidden="true"]')!
    expect(dotIn(swatch('Vert')).style.backgroundColor).toBe('rgb(22, 163, 74)')
    expect(dotIn(swatch('Torse nu')).style.backgroundColor).toBe('rgb(255, 255, 255)')
    expect(dotIn(swatch('Torse nu'))).toHaveClass('border-ink')
  })

  test('a tap selects: row name, value, dot, preview and the checked swatch change at once; nothing saved or announced', async () => {
    const { user, onSave } = open()
    await user.click(swatch('Rouge'))
    expect(choiceOf('Haut')).toHaveTextContent('Rouge')
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#DC2626')
    expect(dot()).toHaveAttribute('data-dot', '#DC2626')
    expect(preview()).toHaveAttribute('data-outfit', '#DC2626|none')
    expect(checked()).toEqual([swatch('Rouge')])
    expect(tabStops()).toEqual([swatch('Rouge')])
    await user.click(swatch('Torse nu'))
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
    expect(dot()).toHaveAttribute('data-dot', 'white')
    expect(preview()).toHaveAttribute('data-outfit', 'bare|none')
    expect(onSave).not.toHaveBeenCalled()
    expect(announce()).toHaveTextContent('')
  })

  test('the row\'s arrows move the checked swatch, and a swatch pick is what "Enregistrer" saves', async () => {
    const { user, onSave } = open()
    await user.click(arrow('Haut : suivant'))
    expect(checked()).toEqual([swatch('Turquoise')])
    await user.click(swatch('Chartreuse'))
    await user.click(arrow('Haut : suivant'))
    expect(checked()).toEqual([swatch('Torse nu')])
    await user.click(swatch('Lime'))
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: PERSON_COLORS[18], item: 'none' })
  })

  test('keyboard: one tab stop after "Haut : suivant"; arrows move and select with wrap; Home and End', async () => {
    const { user } = open()
    await user.tab()
    expect(arrow('Haut : suivant')).toHaveFocus()
    await user.tab()
    expect(swatch('Vert')).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(swatch('Turquoise')).toHaveFocus()
    expect(choiceOf('Haut')).toHaveTextContent('Turquoise')
    await user.keyboard('{ArrowDown}')
    expect(swatch('Cyan')).toHaveFocus()
    await user.keyboard('{ArrowLeft}{ArrowUp}')
    expect(swatch('Vert')).toHaveFocus()
    await user.keyboard('{End}')
    expect(swatch('Torse nu')).toHaveFocus()
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
    await user.keyboard('{ArrowRight}')
    expect(swatch('Rouge')).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(swatch('Torse nu')).toHaveFocus()
    await user.keyboard('{Home}')
    expect(swatch('Rouge')).toHaveFocus()
    expect(checked()).toEqual([swatch('Rouge')])
    expect(tabStops()).toEqual([swatch('Rouge')])
    await user.tab()
    expect(arrow('Accessoire : précédent')).toHaveFocus()
    expect(announce()).toHaveTextContent('')
  })

  test('"Autre couleur": no swatch is checked and "Rouge" holds the tab stop', async () => {
    const { user } = open({ ...lea, color: '#123456' })
    expect(checked()).toEqual([])
    expect(tabStops()).toEqual([swatch('Rouge')])
    await user.tab()
    await user.tab()
    expect(swatch('Rouge')).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(choiceOf('Haut')).toHaveTextContent('Orange')
  })

  test('a topless person opens with "Torse nu" checked; a lower-case palette colour checks its swatch', () => {
    const { view } = open({ ...lea, outfit: { shirt: 'bare', item: 'none' } })
    expect(checked()).toEqual([swatch('Torse nu')])
    view.unmount()
    open({ ...lea, color: '#16a34a' })
    expect(checked()).toEqual([swatch('Vert')])
  })
})

describe('OutfitPicker « Peau » row (012)', () => {
  const skinGroup = () => within(dialog()).getByRole('radiogroup', { name: 'Peau' })
  const tones = () => within(skinGroup()).getAllByRole('radio')
  const tone = (n: number) => within(skinGroup()).getByRole('radio', { name: `Teinte ${n} sur 8` })
  const checkedTones = () => tones().filter((s) => s.getAttribute('aria-checked') === 'true')
  const savedOutfit = (onSave: ReturnType<typeof vi.fn>) => onSave.mock.calls[0][1] as Outfit

  test('first row, before "Haut": 8 radios "Teinte N sur 8", lightest first, no visible text but "Peau"', () => {
    open()
    const row = within(dialog()).getByTestId('skin-row')
    expect(row).toHaveTextContent(/^Peau$/)
    expect(skinGroup()).toHaveAttribute('data-testid', 'skin-swatches')
    expect(skinGroup().compareDocumentPosition(rowOf('Haut')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(tones().map((s) => s.getAttribute('aria-label'))).toEqual(SCENE_SKIN.map((_, i) => `Teinte ${i + 1} sur 8`))
    expect(tones().map((s) => s.dataset.value)).toEqual(SCENE_SKIN)
    expect(tones().every((s) => s.dataset.testid === 'skin-swatch')).toBe(true)
    const dotIn = (s: HTMLElement) => s.querySelector<HTMLElement>('span[aria-hidden="true"]')!
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(SCENE_SKIN[7].slice(i, i + 2), 16))
    expect(dotIn(tone(8)).style.backgroundColor).toBe(`rgb(${r}, ${g}, ${b})`)
    // Focus on open is unchanged (contracts/ui.md).
    expect(arrow('Haut : précédent')).toHaveFocus()
  })

  test('an unchosen person shows their seeded tone checked; an untouched row saves no skin key', async () => {
    const { user, onSave } = open()
    expect(checkedTones()).toEqual([within(skinGroup()).getByRole('radio', { name: `Teinte ${SCENE_SKIN.indexOf(defaultSkin(lea.id)) + 1} sur 8` })])
    await user.click(arrow('Enregistrer'))
    expect('skin' in savedOutfit(onSave)).toBe(false)
  })

  test('picking "Teinte 8 sur 8" checks it, announces nothing, and "Enregistrer" saves it', async () => {
    const { user, onSave } = open()
    await user.click(tone(8))
    expect(checkedTones()).toEqual([tone(8)])
    expect(announce()).toHaveTextContent('')
    expect(onSave).not.toHaveBeenCalled()
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: 'own', item: 'none', skin: SCENE_SKIN[7] })
  })

  test('keyboard: arrows, Home and End move and select within the 8 tones', async () => {
    const { user } = open()
    await user.click(tone(1))
    await user.keyboard('{ArrowLeft}')
    expect(tone(8)).toHaveFocus()
    expect(checkedTones()).toEqual([tone(8)])
    await user.keyboard('{Home}{ArrowRight}')
    expect(tone(2)).toHaveFocus()
    expect(tones().filter((s) => s.tabIndex === 0)).toEqual([tone(2)])
  })

  test('"Au hasard" after a pick keeps the skin; "Annuler" after a pick saves nothing', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const { user, onSave, view } = open()
    await user.click(tone(3))
    await user.click(arrow('Au hasard'))
    expect(checkedTones()).toEqual([tone(3)])
    await user.click(arrow('Enregistrer'))
    expect(savedOutfit(onSave).skin).toBe(SCENE_SKIN[2])
    view.unmount()
    const again = open()
    await again.user.click(tone(5))
    await again.user.click(arrow('Annuler'))
    expect(again.onSave).not.toHaveBeenCalled()
  })

  test('a stored skin outside the 8 checks the seeded tone and is saved back unchanged when untouched', async () => {
    const outfit: Outfit = { shirt: 'own', item: 'none', skin: 'pink' }
    const { user, onSave } = open({ ...lea, outfit })
    expect(checkedTones()).toEqual([tone(SCENE_SKIN.indexOf(defaultSkin(lea.id)) + 1)])
    await user.click(arrow('Accessoire : suivant'))
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { ...outfit, item: 'elf-hat' })
  })

  test('a stored tone in lower case checks its swatch', () => {
    open({ ...lea, outfit: { shirt: 'own', item: 'none', skin: SCENE_SKIN[6].toLowerCase() } })
    expect(checkedTones()).toEqual([tone(7)])
  })
})

describe('OutfitPicker « Cheveux » row (018)', () => {
  const savedOutfit = (onSave: ReturnType<typeof vi.fn>) => onSave.mock.calls[0][1] as Outfit
  const VERT = SCENE_HAIR_CHOICES[10]
  const NOIR = SCENE_HAIR_CHOICES[0]

  // Given the picker opens on Léa
  // When the rows are read in DOM order
  // Then Peau, Cheveux, Haut, Accessoire; Cheveux is an arrow row without dot or radios; focus on "Haut : précédent"
  test('an arrow row between "Peau" and "Haut", no dot, no swatches, focus unchanged', () => {
    open()
    const skin = within(dialog()).getByTestId('skin-row')
    const order = [skin, rowOf('Cheveux'), rowOf('Haut'), rowOf('Accessoire')]
    order.slice(1).forEach((row, i) => expect(order[i].compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy())
    expect(rowOf('Cheveux')).toHaveAttribute('data-place', 'hair')
    expect(within(rowOf('Cheveux')).queryByTestId('outfit-dot')).toBeNull()
    expect(within(dialog()).queryByRole('radiogroup', { name: 'Cheveux' })).toBeNull()
    expect(arrow('Cheveux : précédent')).toBeInTheDocument()
    expect(arrow('Haut : précédent')).toHaveFocus()
  })

  // Given a person who never chose a hair colour
  // When the picker opens, then "Enregistrer" with the row untouched
  // Then the row shows the seeded colour and its name, and no hair key is saved
  test('an unchosen person shows their seeded colour; an untouched row saves no hair key', async () => {
    const { user, onSave } = open()
    expect(rowOf('Cheveux')).toHaveAttribute('data-value', defaultHair(lea.id))
    expect(choiceOf('Cheveux')).toHaveTextContent(hairName(defaultHair(lea.id)))
    expect(hairName(defaultHair(lea.id))).not.toBe('')
    await user.click(arrow('Enregistrer'))
    expect('hair' in savedOutfit(onSave)).toBe(false)
  })

  // Given a person with green hair (last of the 11)
  // When "Cheveux : suivant", then "Enregistrer"
  // Then the row wraps to Noir, announces it, and saves its hex
  test('"Cheveux : suivant" wraps from Vert to Noir, announces it, and "Enregistrer" saves it', async () => {
    const { user, onSave } = open({ ...lea, outfit: { shirt: 'own', item: 'none', hair: VERT } })
    expect(choiceOf('Cheveux')).toHaveTextContent('Vert')
    await user.click(arrow('Cheveux : suivant'))
    expect(rowOf('Cheveux')).toHaveAttribute('data-value', NOIR)
    expect(choiceOf('Cheveux')).toHaveTextContent('Noir')
    expect(announce()).toHaveTextContent('Cheveux : Noir')
    expect(onSave).not.toHaveBeenCalled()
    await user.click(arrow('Cheveux : précédent'))
    await user.click(arrow('Cheveux : précédent'))
    expect(choiceOf('Cheveux')).toHaveTextContent('Bleu')
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: 'own', item: 'none', hair: SCENE_HAIR_CHOICES[9] })
  })

  // Given the hair row was stepped
  // When "Au hasard", then "Enregistrer" (and, on a fresh picker, "Annuler")
  // Then the random draw keeps the hair; "Annuler" saves nothing
  test('"Au hasard" after a step keeps the hair; "Annuler" after a step saves nothing', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const { user, onSave, view } = open({ ...lea, outfit: { shirt: 'own', item: 'none', hair: VERT } })
    await user.click(arrow('Cheveux : suivant'))
    await user.click(arrow('Au hasard'))
    expect(choiceOf('Cheveux')).toHaveTextContent('Noir')
    await user.click(arrow('Enregistrer'))
    expect(savedOutfit(onSave).hair).toBe(NOIR)
    view.unmount()
    const again = open()
    await again.user.click(arrow('Cheveux : suivant'))
    await again.user.click(arrow('Annuler'))
    expect(again.onSave).not.toHaveBeenCalled()
  })

  // Given a stored hair outside the 11 (junk from a newer app)
  // When the picker opens and another row is changed, then "Enregistrer"
  // Then the row shows the seeded colour's name and the stored value is saved back unchanged
  test('a stored hair outside the 11 shows the seeded name and is saved back unchanged when untouched', async () => {
    const outfit: Outfit = { shirt: 'own', item: 'none', hair: 'pink' }
    const { user, onSave } = open({ ...lea, outfit })
    expect(rowOf('Cheveux')).toHaveAttribute('data-value', defaultHair(lea.id))
    expect(choiceOf('Cheveux')).toHaveTextContent(hairName(defaultHair(lea.id)))
    await user.click(arrow('Accessoire : suivant'))
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { ...outfit, item: 'elf-hat' })
  })
})
