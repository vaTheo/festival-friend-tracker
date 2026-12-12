import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { FestivalFormValues } from '@/domain/schema'
import type { Festival } from '@/domain/types'
import { FestivalForm, festivalToForm } from '@/features/festival/FestivalForm'

const festival: Festival = {
  id: 'f1',
  name: 'Fête',
  startDate: '2027-06-18',
  endDate: '2027-06-21',
  startTime: null,
  endTime: null,
  camping: false,
  musicStyle: '',
  volunteering: false,
  eventUrl: null,
  ticketUrl: null,
  notes: '',
  createdAt: '2027-05-01T10:00:00.000Z',
  updatedAt: '2027-05-01T10:00:00.000Z',
}

/** jsdom has no ResizeObserver; the radix Switch only needs it to exist. */
class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', NoopObserver)
  return () => vi.unstubAllGlobals()
})

function renderForm(edited: Festival) {
  const onSubmit = vi.fn<(values: FestivalFormValues, attendeeIds: string[]) => void>()
  render(
    <FestivalForm
      defaultValues={festivalToForm(edited)}
      people={[]}
      defaultAttendees={[]}
      onSubmit={onSubmit}
      onCancel={() => {}}
      onManagePeople={() => {}}
    />,
  )
  return onSubmit
}

async function save(onSubmit: ReturnType<typeof renderForm>): Promise<FestivalFormValues> {
  await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  return onSubmit.mock.calls[0][0]
}

async function submitEdit(edited: Festival): Promise<FestivalFormValues> {
  return save(renderForm(edited))
}

// Feature 006 (R14): `updateFestival` rebuilds the record from the form values, so a scene chosen
// elsewhere (another device, before the scene picker exists) must travel through the edit form.
describe('festival edit form and Festival.scene', () => {
  // Given a festival with a chosen scene
  // When it is edited and saved without touching anything
  // Then the submitted values still carry the scene
  test('an edit keeps the chosen scene', async () => {
    expect((await submitEdit({ ...festival, scene: 'swim' })).scene).toBe('swim')
  })

  // Given an Automatique festival (no scene key)
  // When it is edited and saved
  // Then the submitted values carry no scene, so nothing is stored for it
  test('an Automatique festival submits no scene', async () => {
    expect(festivalToForm(festival)).not.toHaveProperty('scene')
    expect((await submitEdit(festival)).scene).toBeUndefined()
  })
})

// FR-027: the first option names the FR-028 pick for the fields as they stand; faster than f6-scene-choice.
describe('festival form scene select', () => {
  // Given a four-day festival without scene words
  // When notes gain "lac"
  // Then the Automatique option follows the pick (Le festival vivant, then La baignade)
  test('the Automatique label follows the fields', async () => {
    renderForm(festival)
    const select = screen.getByRole('combobox', { name: 'Scène' })
    expect(within(select).getAllByRole('option')[0]).toHaveTextContent('Automatique (Le festival vivant)')
    await userEvent.type(screen.getByRole('textbox', { name: 'Informations supplémentaires' }), 'au bord du lac')
    expect(within(select).getAllByRole('option')[0]).toHaveTextContent('Automatique (La baignade)')
  })

  // Given a festival with a chosen scene
  // When La parade is chosen, then Automatique again
  // Then the submitted scene is the key, then absent
  test('choosing a scene submits its key, Automatique submits none', async () => {
    const onSubmit = renderForm({ ...festival, scene: 'swim' })
    const select = screen.getByRole('combobox', { name: 'Scène' })
    await userEvent.selectOptions(select, 'La parade')
    expect((await save(onSubmit)).scene).toBe('parade')
    await userEvent.selectOptions(select, 'Automatique (Le festival vivant)')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2))
    expect(onSubmit.mock.calls[1][0].scene).toBeUndefined()
  })
})
