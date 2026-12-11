import { zodResolver } from '@hookform/resolvers/zod'
import { useState, type ComponentProps } from 'react'
import { useForm, type FieldPath } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { pickScene, SCENE_KEYS, SCENE_NAMES, type SceneKey } from '@/domain/scene-pick'
import { festivalFormSchema, type FestivalFormInput, type FestivalFormValues } from '@/domain/schema'
import type { Festival, Person } from '@/domain/types'
import { AttendeePicker } from '@/features/festival/AttendeePicker'

export const emptyFestivalForm: FestivalFormInput = {
  name: '',
  startDate: '',
  endDate: '',
  startTime: '',
  endTime: '',
  camping: false,
  musicStyle: '',
  volunteering: false,
  eventUrl: '',
  ticketUrl: '',
  notes: '',
}

/** Form values for editing an existing festival (null becomes an empty field). */
export function festivalToForm(festival: Festival): FestivalFormInput {
  return {
    name: festival.name,
    startDate: festival.startDate,
    endDate: festival.endDate,
    startTime: festival.startTime ?? '',
    endTime: festival.endTime ?? '',
    camping: festival.camping,
    musicStyle: festival.musicStyle,
    volunteering: festival.volunteering,
    eventUrl: festival.eventUrl ?? '',
    ticketUrl: festival.ticketUrl ?? '',
    notes: festival.notes,
    // `updateFestival` rebuilds the record from these values: a scene left out here would be lost.
    ...(festival.scene && { scene: festival.scene }),
  }
}

interface FestivalFormProps {
  /** Pre-filled values: the dates of a range selected on the calendar, or a festival being edited. */
  defaultValues?: Partial<FestivalFormInput>
  /** Everyone, for "Qui vient". */
  people: Person[]
  /** Ticked at first: the identity on add, the current participants on edit. */
  defaultAttendees: string[]
  onSubmit(values: FestivalFormValues, attendeeIds: string[]): void
  onCancel(): void
  /** Opens the People screen (empty "Qui vient"). */
  onManagePeople(): void
}

type TextField = Exclude<FieldPath<FestivalFormInput>, 'camping' | 'volunteering'>

// White fields and toggle rows on the sand panel (003 FR-009), same surface as the card sections.
const FIELD = 'h-9 rounded-xl bg-card'

/** Add/edit form (contracts/ui.md form mode); errors appear under each field. */
export function FestivalForm({
  defaultValues,
  people,
  defaultAttendees,
  onSubmit,
  onCancel,
  onManagePeople,
}: FestivalFormProps) {
  const [attendees, setAttendees] = useState(defaultAttendees)
  const form = useForm<FestivalFormInput, unknown, FestivalFormValues>({
    resolver: zodResolver(festivalFormSchema),
    defaultValues: { ...emptyFestivalForm, ...defaultValues },
  })

  const text = (name: TextField, label: string, props: ComponentProps<typeof Input> = {}) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...props} className={FIELD} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )

  const toggle = (name: 'camping' | 'volunteering', label: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="flex items-center justify-between gap-4 rounded-xl bg-card px-3 py-2.5 ring-1 ring-border">
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Switch checked={field.value} onCheckedChange={field.onChange} onBlur={field.onBlur} />
          </FormControl>
        </FormItem>
      )}
    />
  )

  // The first option names the scene FR-028 would pick from the fields as they stand (FR-027).
  const [name, startDate, endDate, camping, musicStyle, notes] = form.watch(['name', 'startDate', 'endDate', 'camping', 'musicStyle', 'notes'])
  const autoScene = pickScene({ name, startDate, endDate, camping, musicStyle, notes })

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit((values) => onSubmit(values, attendees))} className="grid gap-4">
        {text('name', 'Nom', { autoComplete: 'off' })}
        <div className="grid grid-cols-2 items-start gap-3">
          {text('startDate', 'Date de début', { type: 'date' })}
          {text('endDate', 'Date de fin', { type: 'date' })}
          {text('startTime', 'Heure de début', { type: 'time' })}
          {text('endTime', 'Heure de fin', { type: 'time' })}
        </div>
        {toggle('camping', 'Camping')}
        {text('musicStyle', 'Style de musique')}
        {toggle('volunteering', 'Cherche des bénévoles')}
        {text('eventUrl', 'Lien du festival', { type: 'url', inputMode: 'url', placeholder: 'https://' })}
        {text('ticketUrl', 'Lien de la billetterie', { type: 'url', inputMode: 'url', placeholder: 'https://' })}
        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Informations supplémentaires</FormLabel>
              <FormControl>
                <Textarea rows={4} className="rounded-xl bg-card" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="scene"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Scène</FormLabel>
              <FormControl>
                <select
                  name="scene"
                  className={`${FIELD} w-full border border-input px-2.5 text-base md:text-sm`}
                  value={field.value ?? ''}
                  onChange={(e) => field.onChange(e.target.value === '' ? undefined : (e.target.value as SceneKey))}
                  onBlur={field.onBlur}
                  ref={field.ref}
                >
                  <option value="">{`Automatique (${SCENE_NAMES[autoScene]})`}</option>
                  {SCENE_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {SCENE_NAMES[key]}
                    </option>
                  ))}
                </select>
              </FormControl>
            </FormItem>
          )}
        />
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-display text-lg leading-tight">Qui vient</legend>
          <AttendeePicker people={people} selected={attendees} onChange={setAttendees} onManagePeople={onManagePeople} />
        </fieldset>
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={onCancel}>
            Annuler
          </Button>
          <Button type="submit">Enregistrer</Button>
        </div>
      </form>
    </Form>
  )
}
