import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, test, vi } from 'vitest'
import type { Outfit, Person } from '@/domain/types'
import { IdentityPicker } from '@/features/people/IdentityPicker'
import { OutfitInvite } from '@/features/people/OutfitInvite'
import { PeopleScreen } from '@/features/people/PeopleScreen'

// 007 T158 (FR-021, contracts/ui.md "Invitation"): shown for "me" without outfit only, opens the
// picker, gone once an outfit exists. jsdom has no WebGL: the preview falls back to text.
vi.mock('@/features/scenes/engine/scene-engine', () => ({
  createSceneEngine: () => {
    throw new Error('no WebGL')
  },
}))

const lea: Person = { id: 'p-lea', name: 'Léa', color: '#16A34A', updatedAt: '2027-05-01T10:00:00.000Z' }
const theo: Person = { id: 'p-theo', name: 'Théo', color: '#2563EB', updatedAt: '2027-05-01T10:00:00.000Z' }
const dressed: Person = { ...lea, outfit: { shirt: 'own', item: 'none' } }

describe('OutfitInvite', () => {
  test('shows for "me" without outfit, in both places', () => {
    for (const place of ['header', 'people'] as const) {
      const { unmount } = render(<OutfitInvite me={lea} place={place} onOpen={() => {}} />)
      const button = screen.getByRole('button', { name: 'Habille ton personnage' })
      expect(button).toHaveAttribute('data-testid', 'outfit-invite')
      expect(button).toHaveAttribute('data-place', place)
      unmount()
    }
  })

  test('absent without identity and once an outfit exists', () => {
    const { container, rerender } = render(<OutfitInvite me={undefined} place="header" onOpen={() => {}} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<OutfitInvite me={dressed} place="header" onOpen={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  test('a click calls onOpen once and nothing else', async () => {
    const onOpen = vi.fn()
    render(<OutfitInvite me={lea} place="people" onOpen={onOpen} />)
    await userEvent.click(screen.getByRole('button', { name: 'Habille ton personnage' }))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})

function Header({ initial }: { initial: Person[] }) {
  const [people, setPeople] = useState(initial)
  const save = (id: string, outfit: Outfit) => {
    setPeople((all) => all.map((p) => (p.id === id ? { ...p, outfit } : p)))
    return true
  }
  return <IdentityPicker people={people} me={people.find((p) => p.id === lea.id)} onChoose={() => {}} onManagePeople={() => {}} onSaveOutfit={save} />
}

function Screen() {
  const [people, setPeople] = useState([lea, theo])
  const save = (id: string, outfit: Outfit) => {
    setPeople((all) => all.map((p) => (p.id === id ? { ...p, outfit } : p)))
    return true
  }
  return (
    <PeopleScreen
      people={people}
      me={people[0]}
      attendance={[]}
      onAdd={() => true}
      onUpdate={() => true}
      onDelete={() => true}
      onSaveOutfit={save}
    />
  )
}

describe('invitation entry points', () => {
  test('header: opens the picker for "me", ends on save, focus falls to the identity button', async () => {
    const user = userEvent.setup()
    render(<Header initial={[lea, theo]} />)
    await user.click(screen.getByRole('button', { name: 'Habille ton personnage' }))
    const dialog = screen.getByRole('dialog', { name: 'Personnage de Léa' })
    await user.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    expect(screen.queryByRole('button', { name: 'Habille ton personnage' })).toBeNull()
    expect(screen.getByRole('button', { name: /Je suis : Léa/ })).toHaveFocus()
  })

  test('cancelling keeps the invitation', async () => {
    const user = userEvent.setup()
    render(<Header initial={[lea, theo]} />)
    await user.click(screen.getByRole('button', { name: 'Habille ton personnage' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' }))
    expect(screen.getByRole('button', { name: 'Habille ton personnage' })).toBeInTheDocument()
  })

  test('People: only "me"\'s line carries it; it opens the picker, ends on save, focus falls to "Personnage"', async () => {
    const user = userEvent.setup()
    render(<Screen />)
    const lines = screen.getAllByRole('listitem')
    expect(within(lines[0]).getByRole('button', { name: 'Habille ton personnage' })).toBeInTheDocument()
    expect(within(lines[1]).queryByRole('button', { name: 'Habille ton personnage' })).toBeNull()
    await user.click(within(lines[0]).getByRole('button', { name: 'Habille ton personnage' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Enregistrer' }))
    expect(screen.queryByRole('button', { name: 'Habille ton personnage' })).toBeNull()
    expect(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: 'Personnage' })).toHaveFocus()
  })

  // Given the picker opened for "me" (Léa) from the header
  // When Léa is deleted (another tab or a sync pull), then another identity is chosen
  // Then the picker closed with Léa and does not reopen by itself for the new "me" (T167)
  test('header: a deleted "me" closes the picker for good, a later identity does not reopen it', async () => {
    const user = userEvent.setup()
    const save = vi.fn(() => true)
    const header = (me: Person | undefined) => (
      <IdentityPicker people={[lea, theo]} me={me} onChoose={() => {}} onManagePeople={() => {}} onSaveOutfit={save} />
    )
    const { rerender } = render(header(lea))
    await user.click(screen.getByRole('button', { name: 'Habille ton personnage' }))
    expect(screen.getByRole('dialog', { name: 'Personnage de Léa' })).toBeInTheDocument()
    rerender(header(undefined))
    expect(screen.queryByRole('dialog')).toBeNull()
    rerender(header(theo))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(save).not.toHaveBeenCalled()
  })

  // Given the picker open for "me" (Léa) from the header
  // When "me" switches to Théo meanwhile (identity chosen in another tab)
  // Then the picker closes without saving, and switching back to Léa does not reopen it (robustness)
  test('header: an identity switch while the picker is open closes it without saving', async () => {
    const user = userEvent.setup()
    const save = vi.fn(() => true)
    const header = (me: Person) => <IdentityPicker people={[lea, theo]} me={me} onChoose={() => {}} onManagePeople={() => {}} onSaveOutfit={save} />
    const { rerender } = render(header(lea))
    await user.click(screen.getByRole('button', { name: 'Habille ton personnage' }))
    rerender(header(theo))
    expect(screen.queryByRole('dialog')).toBeNull()
    rerender(header(lea))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(save).not.toHaveBeenCalled()
  })

  test('People without identity shows no invitation', () => {
    render(<PeopleScreen attendance={[]} onAdd={() => true} onUpdate={() => true} onDelete={() => true} onSaveOutfit={() => true} people={[lea]} />)
    expect(screen.queryByRole('button', { name: 'Habille ton personnage' })).toBeNull()
  })
})
