import { render, screen, waitFor } from '@testing-library/react'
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

async function submitEdit(edited: Festival): Promise<FestivalFormValues> {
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
  await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  return onSubmit.mock.calls[0][0]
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
