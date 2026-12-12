import { zodResolver } from '@hookform/resolvers/zod'
import { ShirtIcon } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { dotColour } from '@/domain/outfit'
import { COLOR_NAMES, isPaletteColor, PERSON_COLORS } from '@/domain/palette'
import { makePersonFormSchema, type PersonFormValues } from '@/domain/schema'
import type { Attendance, Outfit, Person } from '@/domain/types'
import { cn } from '@/lib/utils'
import { OutfitInvite } from './OutfitInvite'
import { OutfitPicker } from './OutfitPicker'
import { PersonDot } from './PersonDot'

interface PeopleScreenProps {
  people: Person[]
  attendance: Attendance[]
  /** The identity ("me"), who gets the invitation to dress up while without outfit. */
  me?: Person
  /** Each returns false when nothing was saved. */
  onAdd(values: PersonFormValues): boolean
  onUpdate(id: string, values: PersonFormValues): boolean
  onDelete(id: string): boolean
  onSaveOutfit(personId: string, outfit: Outfit): boolean
}

/** First palette colour nobody uses yet, so new people get distinct dots. */
function freeColor(people: readonly Pick<Person, 'color'>[]): string {
  const used = new Set(people.map((p) => p.color.toUpperCase()))
  return PERSON_COLORS.find((c) => !used.has(c)) ?? PERSON_COLORS[0]
}

function deleteMessage(name: string, count: number): string {
  if (count === 0) return `${name} ne vient à aucun festival.`
  if (count === 1) return `${name} vient à 1 festival ; son point disparaîtra du calendrier.`
  return `${name} vient à ${count} festivals ; ses points disparaîtront du calendrier.`
}

interface PersonFormProps {
  people: Person[]
  editing?: Person
  onSubmit(values: PersonFormValues): boolean
  onCancel(): void
}

/** "Nom" and the 12 colour swatches; "Ce nom existe déjà" under the name. */
function PersonForm({ people, editing, onSubmit, onCancel }: PersonFormProps) {
  const emptyValues = (): PersonFormValues => ({ name: '', color: freeColor(people) })
  const form = useForm<PersonFormValues>({
    resolver: zodResolver(makePersonFormSchema(people, editing?.id)),
    defaultValues: editing
      ? { name: editing.name, color: isPaletteColor(editing.color) ? editing.color.toUpperCase() : '' }
      : emptyValues(),
  })

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          if (onSubmit(values) && !editing) {
            // Next free colour, computed with the person just added.
            form.reset({ name: '', color: freeColor([...people, values]) })
          }
        })}
        className="grid gap-4 rounded-card bg-card p-4 ring-1 ring-border"
      >
        <h3 className="font-display text-lg">{editing ? `Modifier ${editing.name}` : 'Ajouter une personne'}</h3>
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nom</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="color"
          render={({ field }) => (
            <FormItem>
              <p id="person-color-label" className="text-sm font-medium">
                Couleur
              </p>
              <div role="radiogroup" aria-labelledby="person-color-label" className="flex flex-wrap gap-2">
                {PERSON_COLORS.map((color) => (
                  <label key={color} className="relative block">
                    <input
                      type="radio"
                      name={field.name}
                      value={color}
                      checked={field.value === color}
                      onChange={() => field.onChange(color)}
                      onBlur={field.onBlur}
                      aria-label={COLOR_NAMES[color]}
                      className="peer absolute inset-0 z-10 m-0 cursor-pointer appearance-none rounded-full opacity-0"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'block size-8 rounded-full ring-offset-2 ring-offset-card',
                        'peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring',
                      )}
                      style={{ backgroundColor: color }}
                    />
                  </label>
                ))}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex justify-end gap-2">
          {editing && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Annuler
            </Button>
          )}
          <Button type="submit">Enregistrer</Button>
        </div>
      </form>
    </Form>
  )
}

/** People screen (contracts/ui.md): list, add/edit form, delete confirmation. */
export function PeopleScreen({ people, attendance, me, onAdd, onUpdate, onDelete, onSaveOutfit }: PeopleScreenProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  // 007 FR-007: the person whose picker is open; a deleted person closes it (research R21).
  const [outfitId, setOutfitId] = useState<string | null>(null)
  const meButton = useRef<HTMLButtonElement>(null)
  const editing = people.find((p) => p.id === editingId)
  const deleting = people.find((p) => p.id === deletingId)

  const festivalCount = useMemo(() => {
    const counts = new Map<string, number>()
    for (const a of attendance) counts.set(a.personId, (counts.get(a.personId) ?? 0) + 1)
    return counts
  }, [attendance])

  return (
    <div className="grid gap-6 text-sm">
      {people.length === 0 ? (
        <p className="text-muted-foreground">Personne dans la liste pour l’instant.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2">
          {people.map((person) => (
            <li key={person.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-card py-2 pr-2 pl-3 ring-1 ring-border">
              <PersonDot color={dotColour(person)} />
              <span className="flex min-w-24 flex-1 flex-col items-start text-left">
                <span className="max-w-full truncate font-medium">{person.name}</span>
                {person.id === me?.id && <OutfitInvite me={me} place="people" onOpen={() => setOutfitId(person.id)} />}
              </span>
              <span className="ml-auto flex items-center gap-2">
                <Button
                  ref={person.id === me?.id ? meButton : undefined}
                  variant="outline"
                  size="sm"
                  className="rounded-full max-sm:h-11 max-sm:min-w-11"
                  onClick={() => setOutfitId(person.id)}
                >
                  <ShirtIcon />
                  <span className="max-sm:sr-only">Personnage</span>
                </Button>
                <Button variant="outline" size="sm" className="rounded-full max-sm:h-11 max-sm:min-w-11" onClick={() => setEditingId(person.id)}>
                  Modifier
                </Button>
                <Button variant="outline" size="sm" className="rounded-full max-sm:h-11 max-sm:min-w-11" onClick={() => setDeletingId(person.id)}>
                  Supprimer
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <PersonForm
        // A fresh form when switching between adding and editing someone.
        key={editing?.id ?? 'new'}
        people={people}
        editing={editing}
        onSubmit={(values) => {
          if (!editing) return onAdd(values)
          const saved = onUpdate(editing.id, values)
          if (saved) setEditingId(null)
          return saved
        }}
        onCancel={() => setEditingId(null)}
      />

      <OutfitPicker person={people.find((p) => p.id === outfitId)} onSave={onSaveOutfit} onClose={() => setOutfitId(null)} fallbackFocus={meButton} />

      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeletingId(null)}>
        {deleting && (
          <DialogContent role="alertdialog" showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>Supprimer {deleting.name} ?</DialogTitle>
              <DialogDescription>{deleteMessage(deleting.name, festivalCount.get(deleting.id) ?? 0)}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeletingId(null)}>
                Annuler
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  // Nothing deleted: keep the dialog open, the banner says why.
                  if (!onDelete(deleting.id)) return
                  if (editingId === deleting.id) setEditingId(null)
                  setDeletingId(null)
                }}
              >
                Supprimer
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
