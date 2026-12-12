import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'
import { CodeScreen } from '@/features/sync/CodeScreen'
import { storageMessages } from '@/storage/store'

// Feature 004 code screen (contracts/ui.md "Code screen"): what a friend sees before the group code.

const field = () => screen.getByLabelText('Code du groupe')

describe('CodeScreen', () => {
  // Given a configured build without a device token
  // When the code screen opens
  // Then it shows the title, the intro and an empty password field that has the focus
  test('shows the title, the intro and a focused password field', () => {
    render(<CodeScreen onSubmit={vi.fn()} />)
    expect(screen.getByTestId('code-screen').tagName).toBe('MAIN')
    expect(screen.getByRole('heading', { level: 1, name: 'Festivals entre copaines' })).toBeInTheDocument()
    expect(screen.getByText('Entre le code du groupe pour voir le calendrier partagé.')).toBeInTheDocument()
    expect(field()).toHaveAttribute('type', 'password')
    expect(field()).toHaveAttribute('autocomplete', 'off')
    expect(field()).toHaveAttribute('autocapitalize', 'none')
    expect(field()).toHaveAttribute('spellcheck', 'false')
    expect(field()).toHaveFocus()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  // Given a code typed in the field
  // When the eye is pressed, then pressed again
  // Then the code becomes readable and hidden again, the caret staying in the field and nothing submitted
  test('the eye shows and hides the code without leaving the field', async () => {
    const onSubmit = vi.fn()
    render(<CodeScreen onSubmit={onSubmit} />)
    await userEvent.type(field(), 'soleil')
    const show = screen.getByRole('button', { name: 'Afficher le code' })
    expect(show).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(show)
    expect(field()).toHaveAttribute('type', 'text')
    const hide = screen.getByRole('button', { name: 'Masquer le code' })
    expect(hide).toHaveAttribute('aria-pressed', 'true')
    expect(field()).toHaveFocus()

    await userEvent.click(hide)
    expect(field()).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Afficher le code' })).toHaveAttribute('aria-pressed', 'false')
    expect(field()).toHaveFocus()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  // Given a typed code
  // When « Entrer » is clicked, or Enter is pressed in the field
  // Then onSubmit receives the typed value each time
  test('« Entrer » and the Enter key submit the typed value', async () => {
    const onSubmit = vi.fn()
    render(<CodeScreen onSubmit={onSubmit} />)
    await userEvent.type(field(), ' soleil-de-juin ')
    await userEvent.click(screen.getByRole('button', { name: 'Entrer' }))
    expect(onSubmit).toHaveBeenLastCalledWith(' soleil-de-juin ')

    await userEvent.type(field(), '{Enter}')
    expect(onSubmit).toHaveBeenCalledTimes(2)
    expect(onSubmit).toHaveBeenLastCalledWith(' soleil-de-juin ')
  })

  // Given a check running on the server
  // When the screen renders as pending
  // Then « Entrer » is disabled and busy
  test('while the check runs « Entrer » is disabled and busy', () => {
    render(<CodeScreen onSubmit={vi.fn()} pending />)
    const submit = screen.getByRole('button', { name: 'Entrer' })
    expect(submit).toBeDisabled()
    expect(submit).toHaveAttribute('aria-busy', 'true')
    expect(submit).toHaveAttribute('type', 'submit')
  })

  // Given each refusal the engine can return
  // When the screen renders it
  // Then its exact French text is in the alert
  test.each([
    [{ error: 'empty' } as const, 'Le code est obligatoire'],
    [{ error: 'wrong' } as const, 'Code incorrect'],
    [{ error: 'offline' } as const, 'Pas de connexion : impossible de vérifier le code. Réessaie quand le réseau revient.'],
    [{ error: 'locked', minutes: 15 } as const, "Trop d'essais, réessaie dans 15 min"],
    [{ error: 'storage' } as const, storageMessages.unavailable],
  ])('error %o shows its text', (error, text) => {
    render(<CodeScreen onSubmit={vi.fn()} error={error} />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveAttribute('data-testid', 'code-error')
    expect(alert).toHaveTextContent(text)
    expect(field()).toHaveAttribute('aria-invalid', 'true')
  })

  // Given a device whose token the server refused (code changed)
  // When the code screen opens
  // Then the notice explains why, in a status region
  test('a changed code shows the notice', () => {
    render(<CodeScreen onSubmit={vi.fn()} notice="code-changed" />)
    const notice = screen.getByRole('status')
    expect(notice).toHaveAttribute('data-testid', 'code-notice')
    expect(notice).toHaveTextContent('Le code du groupe a changé : entre le nouveau code.')
  })

  // Given a typed code that the server refused
  // When the error appears
  // Then the field still holds the typed text, ready to be corrected
  test('the field keeps its text after an error', async () => {
    const onSubmit = vi.fn()
    const { rerender } = render(<CodeScreen onSubmit={onSubmit} />)
    await userEvent.type(field(), 'mauvais-code')
    await userEvent.click(screen.getByRole('button', { name: 'Entrer' }))
    rerender(<CodeScreen onSubmit={onSubmit} error={{ error: 'wrong' }} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Code incorrect')
    expect(field()).toHaveValue('mauvais-code')
  })
})

describe('CodeScreen after a refusal (batch 6 review)', () => {
  // Given a code submitted with « Entrer » (focus on the button, then disabled while pending)
  // When the refusal comes back
  // Then focus is back in the field with its text selected, ready to retype
  test.each([
    { error: 'wrong' } as const,
    { error: 'offline' } as const,
    { error: 'locked', minutes: 15 } as const,
  ])('focus returns to the field with its text selected after %o', async (error) => {
    const onSubmit = vi.fn()
    const { rerender } = render(<CodeScreen onSubmit={onSubmit} />)
    await userEvent.type(field(), 'mauvais-code')
    await userEvent.click(screen.getByRole('button', { name: 'Entrer' }))
    rerender(<CodeScreen onSubmit={onSubmit} pending />)
    expect(field()).not.toHaveFocus()
    rerender(<CodeScreen onSubmit={onSubmit} error={error} />)
    expect(field()).toHaveFocus()
    const input = field() as HTMLInputElement
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'mauvais-code'.length])
  })

  // Given the eye on a phone
  // When it is measured by its classes (jsdom has no layout)
  // Then it fills the 44 px field height and is 44 px wide, inside the field, ink coloured
  test('the eye is a 44 px target inside the field, in ink', () => {
    render(<CodeScreen onSubmit={vi.fn()} />)
    const eye = screen.getByRole('button', { name: 'Afficher le code' })
    expect(eye.className).toContain('w-11')
    expect(eye.className).toContain('inset-y-0')
    expect(eye.className).toContain('text-foreground')
    expect(eye.className).not.toContain('translate')
  })
})
