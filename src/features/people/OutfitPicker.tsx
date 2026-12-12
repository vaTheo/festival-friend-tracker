// The character picker (007 Story 1, FR-004..006, FR-016..018, contracts/ui.md "Picker"): a live
// preview and two rows, "Haut" and "Accessoire", each stepped with wrap-around arrows. The draft lives
// here (data-model "Picker draft") and reaches the store only through "Enregistrer"; every other way
// out drops it. A centred two-column dialog from 640 px, full screen below.
import { ChevronLeftIcon, ChevronRightIcon, DicesIcon, XIcon } from 'lucide-react'
import { useId, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ACCESSORY_CHOICES, NO_OUTFIT, stepChoice, type OutfitRow } from '@/domain/outfit'
import { isPaletteColor } from '@/domain/palette'
import type { Outfit, Person } from '@/domain/types'
import { OutfitPreview } from './OutfitPreview'
import { PersonDot } from './PersonDot'
import { choiceName007 as choiceName, SHIRT_ROW_007 } from './shirt-row-007'

interface OutfitPickerProps {
  /** The person being dressed; undefined keeps the picker closed (also once that person is deleted). */
  person: Person | undefined
  /** False when nothing was saved: the picker stays open, the app banner says why. */
  onSave(personId: string, outfit: Outfit): boolean
  onClose(): void
  /** Where focus goes when the opener is gone (the identity button). */
  fallbackFocus?: RefObject<HTMLElement | null>
}

const ROWS: ReadonlyArray<{ place: OutfitRow; label: string; choices: readonly string[] }> = [
  { place: 'shirt', label: 'Haut', choices: SHIRT_ROW_007 },
  { place: 'item', label: 'Accessoire', choices: ACCESSORY_CHOICES },
]

const pick = (choices: readonly string[]) => choices[Math.floor(Math.random() * choices.length)]

/** R25: a uniform draw on both rows ("Rien" and "Ma couleur" included), drawn again once if nothing changed. */
function randomLook(draft: Outfit): Pick<Outfit, 'shirt' | 'item'> {
  const draw = () => ({ shirt: pick(SHIRT_ROW_007), item: pick(ACCESSORY_CHOICES) })
  const first = draw()
  return first.shirt === draft.shirt && first.item === draft.item ? draw() : first
}

/** The "Haut" swatch: the palette colour, the person's live colour for "Ma couleur" (or an unknown value), none topless. */
const swatchOf = (shirt: string, person: Person): string | null => (shirt === 'bare' ? null : isPaletteColor(shirt) ? shirt : person.color)

export function OutfitPicker({ person, onSave, onClose, fallbackFocus }: OutfitPickerProps) {
  return (
    <Dialog open={person !== undefined} onOpenChange={(open) => !open && onClose()}>
      {/* A fresh draft for each person; gone at once when the person is. */}
      {person && <PickerContent key={person.id} person={person} onSave={onSave} onClose={onClose} fallbackFocus={fallbackFocus} />}
    </Dialog>
  )
}

interface RowProps {
  place: OutfitRow
  label: string
  value: string
  person: Person
  onStep(delta: 1 | -1): void
}

function ChoiceRow({ place, label, value, person, onStep }: RowProps) {
  const labelId = useId()
  const swatch = place === 'shirt' ? swatchOf(value, person) : null
  return (
    <div role="group" aria-labelledby={labelId} data-testid="outfit-row" data-place={place} data-value={value} className="flex items-center gap-2">
      <Button variant="outline" className="size-11 rounded-full" aria-label={`${label} : précédent`} onClick={() => onStep(-1)}>
        <ChevronLeftIcon className="size-5" />
      </Button>
      <div className="grid min-w-0 flex-1 gap-0.5 text-center">
        <span id={labelId} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {label}
        </span>
        <span data-testid="outfit-choice" className="flex items-center justify-center gap-2 text-base font-medium text-balance">
          {swatch && <PersonDot data-testid="outfit-swatch" color={swatch} className="size-3.5" />}
          {choiceName(place, value)}
        </span>
      </div>
      <Button variant="outline" className="size-11 rounded-full" aria-label={`${label} : suivant`} onClick={() => onStep(1)}>
        <ChevronRightIcon className="size-5" />
      </Button>
    </div>
  )
}

interface ContentProps {
  person: Person
  onSave(personId: string, outfit: Outfit): boolean
  onClose(): void
  fallbackFocus?: RefObject<HTMLElement | null>
}

function PickerContent({ person, onSave, onClose, fallbackFocus }: ContentProps) {
  // Untouched rows and extra keys of a newer app are saved back as they were (FR-015).
  const [draft, setDraft] = useState<Outfit>(() => ({ ...(person.outfit ?? NO_OUTFIT) }))
  const [said, setSaid] = useState('')
  // Read while rendering, before the dialog moves focus in: the control that opened the picker.
  const [opener] = useState(() => document.activeElement)

  const step = (place: OutfitRow, label: string, choices: readonly string[], delta: 1 | -1) => {
    const value = stepChoice(choices, draft[place], delta)
    setDraft({ ...draft, [place]: value })
    setSaid(`${label} : ${choiceName(place, value)}`)
  }
  const random = () => {
    const look = randomLook(draft)
    setDraft({ ...draft, ...look })
    setSaid(`Tenue au hasard : ${choiceName('shirt', look.shirt)}, ${choiceName('item', look.item)}`)
  }
  const save = () => {
    if (onSave(person.id, draft)) onClose()
  }

  return (
    <DialogContent
      data-testid="outfit-picker"
      data-person-id={person.id}
      aria-describedby={undefined}
      showCloseButton={false}
      // Without a DialogTrigger, Radix returns focus nowhere: back to the opener while it exists.
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) opener.focus()
        else fallbackFocus?.current?.focus()
      }}
      className="gap-4 sm:max-w-[44rem] sm:grid-cols-[minmax(0,20rem)_minmax(17rem,1fr)] max-sm:inset-0 max-sm:flex max-sm:h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:flex-col max-sm:rounded-none"
    >
      <DialogHeader className="min-h-11 justify-center pr-12 sm:col-span-2">
        <DialogTitle className="font-display text-lg">Personnage de {person.name}</DialogTitle>
      </DialogHeader>
      <OutfitPreview person={person} draft={draft} className="h-60 max-sm:h-auto max-sm:max-h-96 max-sm:min-h-48 max-sm:flex-1" />
      {/* Phone: the preview grows to its cap first, then the rows sit midway between it and the footer. */}
      <div className="grid content-center gap-5 max-sm:my-auto">
        {ROWS.map(({ place, label, choices }) => (
          <ChoiceRow key={place} place={place} label={label} value={draft[place]} person={person} onStep={(delta) => step(place, label, choices, delta)} />
        ))}
      </div>
      <div className="flex items-center gap-2 sm:col-span-2">
        <Button variant="outline" className="mr-auto h-11 rounded-full px-4 max-sm:px-3" onClick={random}>
          <DicesIcon />
          Au hasard
        </Button>
        <Button variant="outline" className="h-11 rounded-full px-4 max-sm:px-3" onClick={onClose}>
          Annuler
        </Button>
        <Button className="h-11 rounded-full px-4 max-sm:px-3" onClick={save}>
          Enregistrer
        </Button>
      </div>
      <p role="status" aria-live="polite" data-testid="outfit-announce" className="sr-only">
        {said}
      </p>
      {/* Last in the tab order (contracts/ui.md), 44 px like every picker control. */}
      <DialogClose asChild>
        <Button variant="ghost" className="absolute top-2 right-2 size-11 rounded-full">
          <XIcon className="size-5" />
          <span className="sr-only">Fermer</span>
        </Button>
      </DialogClose>
    </DialogContent>
  )
}
