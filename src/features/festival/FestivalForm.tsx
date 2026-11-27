import { zodResolver } from '@hookform/resolvers/zod'
import type { ComponentProps } from 'react'
import { useForm, type FieldPath } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { festivalFormSchema, type FestivalFormInput, type FestivalFormValues } from '@/domain/schema'
import type { Festival } from '@/domain/types'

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
  }
}

interface FestivalFormProps {
  /** Pre-filled values: the dates of a range selected on the calendar, or a festival being edited. */
  defaultValues?: Partial<FestivalFormInput>
  onSubmit(values: FestivalFormValues): void
  onCancel(): void
}

type TextField = Exclude<FieldPath<FestivalFormInput>, 'camping' | 'volunteering'>

/** Add/edit form (contracts/ui.md form mode); errors appear under each field. */
export function FestivalForm({ defaultValues, onSubmit, onCancel }: FestivalFormProps) {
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
            <Input {...props} {...field} />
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
        <FormItem className="flex items-center justify-between gap-4">
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Switch checked={field.value} onCheckedChange={field.onChange} onBlur={field.onBlur} />
          </FormControl>
        </FormItem>
      )}
    />
  )

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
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
                <Textarea rows={4} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Annuler
          </Button>
          <Button type="submit">Enregistrer</Button>
        </div>
      </form>
    </Form>
  )
}
