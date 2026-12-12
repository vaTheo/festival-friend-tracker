import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { dotColour } from '@/domain/outfit'
import type { Person } from '@/domain/types'
import { PersonDot } from '@/features/people/PersonDot'

interface AttendeePickerProps {
  people: Person[]
  /** Ids of the ticked people. */
  selected: readonly string[]
  onChange(personIds: string[]): void
  /** Opens the People screen (empty list). */
  onManagePeople(): void
}

/**
 * Tick boxes for who is coming (contracts/ui-delta.md), shared by the card and
 * the form. Long lists scroll inside the panel instead of pushing the buttons away.
 */
export function AttendeePicker({ people, selected, onChange, onManagePeople }: AttendeePickerProps) {
  if (people.length === 0) {
    return (
      <div data-testid="attendee-picker" className="grid justify-items-start gap-1 text-sm">
        <p className="text-muted-foreground">Aucune personne pour l’instant</p>
        <Button type="button" variant="link" className="h-auto p-0 underline underline-offset-4" onClick={onManagePeople}>
          Gérer les personnes
        </Button>
      </div>
    )
  }
  const toggle = (id: string, checked: boolean) =>
    onChange(checked ? [...selected, id] : selected.filter((s) => s !== id))
  return (
    <ul data-testid="attendee-picker" className="grid max-h-60 overflow-y-auto rounded-xl bg-card p-1 text-sm ring-1 ring-border">
      {people.map((person) => (
        <li key={person.id}>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-(--dur-fast) hover:bg-muted">
            <Checkbox
              checked={selected.includes(person.id)}
              onCheckedChange={(checked) => toggle(person.id, checked === true)}
            />
            <PersonDot color={dotColour(person)} />
            <span className="break-words">{person.name}</span>
          </label>
        </li>
      ))}
    </ul>
  )
}
