import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { Outfit, Person } from '@/domain/types'
import { OutfitPicker } from '@/features/people/OutfitPicker'

// 007 T156 (FR-004..006, FR-015, FR-018, contracts/ui.md "Picker", data-model.md "Picker draft"): the
// dialog's rows, arrows, random draw, save and cancel. jsdom has no WebGL: the engine refuses, so the
// preview shows its text form.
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
const rowOf = (label: 'Haut' | 'Accessoire') => within(dialog()).getByRole('group', { name: label })
const choiceOf = (label: 'Haut' | 'Accessoire') => within(rowOf(label)).getByTestId('outfit-choice')
const arrow = (name: string) => within(dialog()).getByRole('button', { name })
const announce = () => screen.getByTestId('outfit-announce')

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
  test('opens on the person\'s look: title, two rows in order, focus on "Haut : précédent"', () => {
    open()
    expect(dialog()).toHaveAttribute('data-testid', 'outfit-picker')
    expect(dialog()).toHaveAttribute('data-person-id', 'p-lea')
    const rows = within(dialog()).getAllByTestId('outfit-row')
    expect(rows.map((r) => r.dataset.place)).toEqual(['shirt', 'item'])
    expect(choiceOf('Haut')).toHaveTextContent('Ma couleur')
    expect(choiceOf('Accessoire')).toHaveTextContent('Rien')
    expect(arrow('Haut : précédent')).toHaveFocus()
  })

  test('arrows step and wrap; each step is announced and shown in the draft marker', async () => {
    const { user } = open()
    for (let i = 0; i < 3; i++) await user.click(arrow('Accessoire : suivant'))
    expect(choiceOf('Accessoire')).toHaveTextContent('Bob à motifs')
    expect(announce()).toHaveTextContent('Accessoire : Bob à motifs')
    expect(screen.getByTestId('outfit-preview')).toHaveAttribute('data-outfit', 'own|bucket-hat')
    await user.click(arrow('Accessoire : précédent'))
    await user.click(arrow('Accessoire : précédent'))
    await user.click(arrow('Accessoire : précédent'))
    await user.click(arrow('Accessoire : précédent'))
    expect(choiceOf('Accessoire')).toHaveTextContent('Bracelets fluo')
    expect(rowOf('Accessoire')).toHaveAttribute('data-value', 'glow-bracelets')
    await user.click(arrow('Haut : précédent'))
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
    expect(announce()).toHaveTextContent('Haut : Torse nu')
    await user.click(arrow('Haut : suivant'))
    await user.click(arrow('Haut : suivant'))
    expect(choiceOf('Haut')).toHaveTextContent('Rouge')
    expect(rowOf('Haut')).toHaveAttribute('data-value', '#DC2626')
  })

  test('the "Haut" swatch shows the person\'s colour for "Ma couleur", the colour itself, none when topless', async () => {
    const { user } = open()
    const swatch = () => rowOf('Haut').querySelector<HTMLElement>('[data-testid="outfit-swatch"]')
    expect(swatch()?.style.backgroundColor).toBe('rgb(22, 163, 74)')
    await user.click(arrow('Haut : suivant'))
    expect(swatch()?.style.backgroundColor).toBe('rgb(220, 38, 38)')
    await user.click(arrow('Haut : précédent'))
    await user.click(arrow('Haut : précédent'))
    expect(choiceOf('Haut')).toHaveTextContent('Torse nu')
    expect(swatch()).toBeNull()
  })

  test('"Au hasard" draws both rows, redraws once when it equals the draft, saves nothing', async () => {
    // First draw (0, 0) is the draft itself; the second gives index 1 of each row.
    vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(1.5 / 22).mockReturnValueOnce(1.5 / 18)
    const { user, onSave } = open()
    await user.click(arrow('Au hasard'))
    expect(choiceOf('Haut')).toHaveTextContent('Rouge')
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet de lutin')
    expect(announce()).toHaveTextContent('Tenue au hasard : Rouge, Bonnet de lutin')
    expect(onSave).not.toHaveBeenCalled()
  })

  test('"Enregistrer" saves the draft then closes', async () => {
    const { user, onSave, onClose } = open()
    await user.click(arrow('Accessoire : suivant'))
    await user.click(arrow('Haut : précédent'))
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: 'bare', item: 'elf-hat' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  test('the untouched plain look is saved too: choosing it counts', async () => {
    const { user, onSave } = open()
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: 'own', item: 'none' })
  })

  test('a refused save keeps the picker open with the draft', async () => {
    const { user, onClose } = open(lea, vi.fn(() => false))
    await user.click(arrow('Accessoire : suivant'))
    await user.click(arrow('Enregistrer'))
    expect(onClose).not.toHaveBeenCalled()
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet de lutin')
  })

  test.each([
    ['Annuler', (user: ReturnType<typeof userEvent.setup>) => user.click(arrow('Annuler'))],
    ['Fermer', (user: ReturnType<typeof userEvent.setup>) => user.click(arrow('Fermer'))],
    ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
  ])('"%s" closes without saving', async (_name, leave) => {
    const { user, onSave, onClose } = open()
    await user.click(arrow('Accessoire : suivant'))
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

  test('unknown stored values show the neutral choice and are saved back when their row is untouched', async () => {
    const outfit: Outfit = { shirt: '#123456', item: 'space-helmet', hair: 'mohawk' }
    const { user, onSave } = open({ ...lea, outfit })
    expect(choiceOf('Haut')).toHaveTextContent('Ma couleur')
    expect(choiceOf('Accessoire')).toHaveTextContent('Rien')
    expect(rowOf('Accessoire')).toHaveAttribute('data-value', 'space-helmet')
    await user.click(arrow('Haut : précédent'))
    await user.click(arrow('Enregistrer'))
    expect(onSave).toHaveBeenCalledWith('p-lea', { shirt: 'bare', item: 'space-helmet', hair: 'mohawk' })
  })

  test('from an unknown item, next lands on the first item and previous on the last', async () => {
    const { user } = open({ ...lea, outfit: { shirt: 'own', item: 'space-helmet' } })
    await user.click(arrow('Accessoire : suivant'))
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet de lutin')
    await user.click(arrow('Accessoire : précédent'))
    await user.click(arrow('Accessoire : précédent'))
    expect(choiceOf('Accessoire')).toHaveTextContent('Bracelets fluo')
  })

  test('without WebGL the preview is text: name, choices, the item\'s plain description', async () => {
    const { user } = open()
    const preview = screen.getByTestId('outfit-preview')
    expect(preview).toHaveAttribute('aria-hidden', 'true')
    expect(await within(preview).findByText('Haut : Ma couleur · Accessoire : Rien')).toBeInTheDocument()
    expect(preview).toHaveAttribute('data-preview', 'text')
    expect(preview).toHaveAttribute('data-scenes-ready', 'true')
    expect(preview).toHaveTextContent('Léa')
    await user.click(arrow('Accessoire : suivant'))
    expect(preview).toHaveTextContent('Haut : Ma couleur · Accessoire : Bonnet de lutin')
    expect(preview).toHaveTextContent(/Bonnet de lutin : .+\./)
  })

  test('no person (never opened, or deleted meanwhile): no dialog; deleting closes it without saving', () => {
    const { view, onSave } = open()
    expect(dialog()).toBeInTheDocument()
    view.rerender(<OutfitPicker person={undefined} onSave={onSave} onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onSave).not.toHaveBeenCalled()
  })

  test('a person changed by sync keeps the draft; "Ma couleur" follows the new colour', async () => {
    const { user, view, onSave } = open()
    await user.click(arrow('Accessoire : suivant'))
    view.rerender(<OutfitPicker person={{ ...lea, color: '#DC2626' }} onSave={onSave} onClose={vi.fn()} />)
    expect(choiceOf('Accessoire')).toHaveTextContent('Bonnet de lutin')
    const swatch = rowOf('Haut').querySelector<HTMLElement>('[data-testid="outfit-swatch"]')
    expect(swatch?.style.backgroundColor).toBe('rgb(220, 38, 38)')
  })
})
