import { ShirtIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { dotColour } from '@/domain/outfit'
import type { Outfit, Person } from '@/domain/types'
import { OutfitInvite } from './OutfitInvite'
import { OutfitPicker } from './OutfitPicker'
import { PersonDot } from './PersonDot'

interface PersonChoicesProps {
  people: Person[]
  selectedId?: string | null
  onChoose(personId: string): void
}

/** One button per person, with their dot; the chosen one is pressed. */
export function PersonChoices({ people, selectedId, onChoose }: PersonChoicesProps) {
  if (people.length === 0) {
    return <p className="text-muted-foreground">Personne dans la liste pour l’instant.</p>
  }
  return (
    <ul className="grid max-h-72 gap-1 overflow-y-auto">
      {people.map((person) => (
        <li key={person.id}>
          <Button
            variant={person.id === selectedId ? 'secondary' : 'ghost'}
            aria-pressed={person.id === selectedId}
            className="w-full justify-start rounded-full px-3"
            onClick={() => onChoose(person.id)}
          >
            <PersonDot color={dotColour(person)} />
            {person.name}
          </Button>
        </li>
      ))}
    </ul>
  )
}

interface IdentityPickerProps {
  people: Person[]
  /** The chosen identity, if any. */
  me?: Person
  onChoose(personId: string): void
  /** Opens the People screen. */
  onManagePeople(): void
  /** Saves the chosen person's outfit; false when nothing was written. */
  onSaveOutfit(personId: string, outfit: Outfit): boolean
}

/** Header button "Je suis : <nom>" or "Qui es-tu ?", opening the list of people (contracts/ui.md). */
export function IdentityPicker({ people, me, onChoose, onManagePeople, onSaveOutfit }: IdentityPickerProps) {
  const [open, setOpen] = useState(false)
  // Whose picker is open: tied to that person, so a deleted or switched "me" closes it for good (T167).
  const [outfitFor, setOutfitFor] = useState<string | null>(null)
  if (outfitFor !== null && outfitFor !== me?.id) setOutfitFor(null)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          {/* Sits on the dusk header: translucent sand chip with a sun edge (research R19). */}
          <Button
            ref={trigger}
            variant="ghost"
            className="h-9 gap-2 rounded-full border-sun/30 bg-background/10 px-3 font-semibold text-background hover:bg-background/20 hover:text-background aria-expanded:bg-background/20 aria-expanded:text-background"
          >
            {me ? (
              <>
                <PersonDot color={dotColour(me)} />
                Je suis : {me.name}
              </>
            ) : (
              'Qui es-tu ?'
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64">
          <p className="px-1 font-display text-lg">Qui es-tu ?</p>
          <PersonChoices
            people={people}
            selectedId={me?.id}
            onChoose={(id) => {
              onChoose(id)
              setOpen(false)
            }}
          />
          {me && (
            <Button
              variant="ghost"
              className="h-11 justify-start rounded-full px-3"
              onClick={() => {
                setOpen(false)
                setOutfitFor(me.id)
              }}
            >
              <ShirtIcon />
              Mon personnage
            </Button>
          )}
          <Button
            variant="link"
            className="justify-start px-1"
            onClick={() => {
              setOpen(false)
              onManagePeople()
            }}
          >
            Gérer les personnes
          </Button>
        </PopoverContent>
      </Popover>
      <OutfitInvite me={me} place="header" onOpen={() => setOutfitFor(me?.id ?? null)} />
      <OutfitPicker
        person={me && me.id === outfitFor ? me : undefined}
        onSave={onSaveOutfit}
        onClose={() => setOutfitFor(null)}
        // The menu entry is gone once the popover closes: focus goes to the identity button (contracts/ui.md).
        fallbackFocus={trigger}
      />
    </>
  )
}
