// The character picker (007 Story 1, 009 FR-001, FR-004, FR-015, 012, 018, contracts/ui.md "Outfit picker"): a
// live preview, the 8 "Peau" swatches, and three rows, "Cheveux" (the 11 hair colours), "Haut" (the 21
// colours then "Torse nu", also as swatches) and "Accessoire", each stepped with wrap-around arrows. The
// draft lives here (009 data-model "Picker draft") and reaches the store only through "Enregistrer";
// every other way out drops it. A centred two-column dialog from 640 px, full screen below.
import { ChevronLeftIcon, ChevronRightIcon, DicesIcon, XIcon } from 'lucide-react'
import { useId, useRef, useState, type Ref, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SCENE_HAIR_CHOICES } from '@/domain/golden-hour'
import {
  ACCESSORY_CHOICES,
  choiceName,
  defaultHair,
  defaultSkin,
  dotColour,
  hairName,
  hairOf,
  NO_OUTFIT,
  SHIRT_BARE,
  SHIRT_CHOICES,
  shirtRowValue,
  skinOf,
  stepChoice,
  stepShirt,
} from '@/domain/outfit'
import type { Outfit, Person } from '@/domain/types'
import { OutfitPreview, type ShownLook } from './OutfitPreview'
import { PersonDot } from './PersonDot'
import { ShirtSwatches } from './ShirtSwatches'
import { SkinSwatches } from './SkinSwatches'

interface OutfitPickerProps {
  /** The person being dressed; undefined keeps the picker closed (also once that person is deleted). */
  person: Person | undefined
  /** False when nothing was saved: the picker stays open, the app banner says why. */
  onSave(personId: string, outfit: Outfit): boolean
  onClose(): void
  /** Where focus goes when the opener is gone (the identity button). */
  fallbackFocus?: RefObject<HTMLElement | null>
}

/**
 * 009 data-model "Picker draft": `shirt` stays null until the "Haut" row is touched, so it follows the live
 * colour; `skin` (012) stays null until a "Peau" swatch is picked and `hair` (018) until the "Cheveux" row
 * is stepped, so an untouched row writes nothing.
 */
interface Draft {
  outfit: Outfit
  shirt: string | null
  skin: string | null
  hair: string | null
}

const pick = (choices: readonly string[]) => choices[Math.floor(Math.random() * choices.length)]

/** 007 R25: a uniform draw on both rows (22 "Haut" choices, "Rien" included), drawn again once if nothing changed. */
function randomLook(shown: ShownLook): { shirt: string; item: string } {
  const draw = () => ({ shirt: pick(SHIRT_CHOICES), item: pick(ACCESSORY_CHOICES) })
  const first = draw()
  return first.shirt === shown.shirt && first.item === shown.item ? draw() : first
}

/** The shown value: the touched draft, else the live person (009 R8, R9); "Torse nu" keeps the live colour. */
function shownLook(draft: Draft, person: Person): ShownLook {
  const shirt = draft.shirt ?? shirtRowValue(person)
  const skin = draft.skin ?? skinOf(person.outfit?.skin) ?? defaultSkin(person.id)
  const hair = draft.hair ?? hairOf(person.outfit?.hair) ?? defaultHair(person.id)
  return { shirt, colour: shirt === SHIRT_BARE ? person.color : shirt, item: draft.outfit.item, skin, hair }
}

export function OutfitPicker({ person, onSave, onClose, fallbackFocus }: OutfitPickerProps) {
  return (
    <Dialog open={person !== undefined} onOpenChange={(open) => !open && onClose()}>
      {/* A fresh draft for each person; gone at once when the person is. */}
      {person && <PickerContent key={person.id} person={person} onSave={onSave} onClose={onClose} fallbackFocus={fallbackFocus} />}
    </Dialog>
  )
}

interface RowProps {
  place: 'hair' | 'shirt' | 'item'
  label: string
  /** Id of the visible label; the "Haut" swatch group is named by it too. */
  labelId: string
  value: string
  name: string
  /** The "Haut" row's dot colour (white while topless); none on the "Cheveux" and "Accessoire" rows. */
  dot?: string
  onStep(delta: 1 | -1): void
  /** The "précédent" arrow, for the dialog's first focus. */
  previousRef?: Ref<HTMLButtonElement>
}

/** The small uppercase label of a picker row. */
const ROW_LABEL = 'text-xs font-semibold tracking-wide text-muted-foreground uppercase'

function ChoiceRow({ place, label, labelId, value, name, dot, onStep, previousRef }: RowProps) {
  return (
    <div role="group" aria-labelledby={labelId} data-testid="outfit-row" data-place={place} data-value={value} className="flex items-center gap-2">
      <Button ref={previousRef} variant="outline" className="size-11 rounded-full" aria-label={`${label} : précédent`} onClick={() => onStep(-1)}>
        <ChevronLeftIcon className="size-5" />
      </Button>
      <div className="grid min-w-0 flex-1 gap-0.5 text-center">
        <span id={labelId} className={ROW_LABEL}>
          {label}
        </span>
        <span data-testid="outfit-choice" className="flex items-center justify-center gap-2 text-base font-medium text-balance">
          {dot !== undefined && <PersonDot data-testid="outfit-dot" data-dot={value === SHIRT_BARE ? 'white' : value} color={dot} className="size-4" />}
          {name}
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
  // Untouched rows and extra keys of a newer app are saved back as they were (007 FR-015, 009 R9).
  const [draft, setDraft] = useState<Draft>(() => ({ outfit: { ...(person.outfit ?? NO_OUTFIT) }, shirt: null, skin: null, hair: null }))
  const [said, setSaid] = useState('')
  // Read while rendering, before the dialog moves focus in: the control that opened the picker.
  const [opener] = useState(() => document.activeElement)
  const skinLabelId = useId()
  const hairLabelId = useId()
  const shirtLabelId = useId()
  const itemLabelId = useId()
  const firstFocus = useRef<HTMLButtonElement>(null)

  const shown = shownLook(draft, person)
  const shirtName = choiceName('shirt', shown.shirt, shown.colour)

  const stepShirtRow = (delta: 1 | -1) => {
    const shirt = stepShirt(shown.shirt, delta)
    setDraft({ ...draft, shirt })
    setSaid(`Haut : ${choiceName('shirt', shirt, person.color)}`)
  }
  // No announcement: the radio says its own name and state (contracts/ui.md).
  const pickShirt = (shirt: string) => setDraft({ ...draft, shirt })
  const pickSkin = (skin: string) => setDraft({ ...draft, skin })
  const stepHair = (delta: 1 | -1) => {
    const hair = stepChoice(SCENE_HAIR_CHOICES, shown.hair, delta)
    setDraft({ ...draft, hair })
    setSaid(`Cheveux : ${hairName(hair)}`)
  }
  const stepItem = (delta: 1 | -1) => {
    const item = stepChoice(ACCESSORY_CHOICES, draft.outfit.item, delta)
    setDraft({ ...draft, outfit: { ...draft.outfit, item } })
    setSaid(`Accessoire : ${choiceName('item', item)}`)
  }
  const random = () => {
    const look = randomLook(shown)
    // Neither the skin (012) nor the hair (018) is drawn: the draft keeps them.
    setDraft({ ...draft, outfit: { ...draft.outfit, item: look.item }, shirt: look.shirt })
    setSaid(`Tenue au hasard : ${choiceName('shirt', look.shirt, person.color)}, ${choiceName('item', look.item)}`)
  }
  // An untouched "Haut" row saves the live stored shirt back, as shown (R9); the store turns a picked
  // colour into `color` + 'own' (R4). Untouched "Peau" and "Cheveux" rows keep whatever `skin` and `hair`
  // the outfit holds, even outside the lists (012, 018).
  const save = () => {
    const outfit: Outfit = { ...draft.outfit, shirt: draft.shirt ?? (person.outfit ?? NO_OUTFIT).shirt }
    if (draft.skin !== null) outfit.skin = draft.skin
    if (draft.hair !== null) outfit.hair = draft.hair
    if (onSave(person.id, outfit)) onClose()
  }

  return (
    <DialogContent
      data-testid="outfit-picker"
      data-person-id={person.id}
      aria-describedby={undefined}
      showCloseButton={false}
      // The "Peau" swatches come first in the DOM; focus still opens on "Haut : précédent" (contracts/ui.md).
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        firstFocus.current?.focus()
      }}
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
      <OutfitPreview person={person} look={shown} className="h-60 max-sm:h-auto max-sm:max-h-96 max-sm:min-h-48 max-sm:flex-1" />
      {/* Phone: the preview grows to its cap first, then the rows sit midway between it and the footer. */}
      <div className="grid content-center gap-5 max-sm:my-auto">
        <div data-testid="skin-row" className="grid gap-1 text-center">
          <span id={skinLabelId} className={ROW_LABEL}>
            Peau
          </span>
          {/* 8 × 44 px is wider than the column: the row borrows the padding beside it (phone and desktop). */}
          <SkinSwatches labelId={skinLabelId} value={shown.skin} onSelect={pickSkin} className="-mx-3" />
        </div>
        <ChoiceRow place="hair" label="Cheveux" labelId={hairLabelId} value={shown.hair} name={hairName(shown.hair)} onStep={stepHair} />
        <div className="grid gap-2">
          <ChoiceRow
            previousRef={firstFocus}
            place="shirt"
            label="Haut"
            labelId={shirtLabelId}
            value={shown.shirt}
            name={shirtName}
            dot={dotColour({ color: shown.colour, outfit: { ...draft.outfit, shirt: shown.shirt } })}
            onStep={stepShirtRow}
          />
          <ShirtSwatches labelId={shirtLabelId} value={shown.shirt} onSelect={pickShirt} />
        </div>
        <ChoiceRow
          place="item"
          label="Accessoire"
          labelId={itemLabelId}
          value={draft.outfit.item}
          name={choiceName('item', draft.outfit.item)}
          onStep={stepItem}
        />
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
