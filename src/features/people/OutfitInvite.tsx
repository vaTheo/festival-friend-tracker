import { ShirtIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Person } from '@/domain/types'
import { cn } from '@/lib/utils'

interface OutfitInviteProps {
  /** The identity ("me"); the invitation is derived from it, never stored (FR-021). */
  me?: Person
  /** `header` chip beside the identity button, `people` link under the name on "me"'s line. */
  place: 'header' | 'people'
  onOpen(): void
}

/** "Habille ton personnage": shown only while "me" has no saved outfit, so a pulled outfit hides it too. */
export function OutfitInvite({ me, place, onOpen }: OutfitInviteProps) {
  if (!me || me.outfit !== undefined) return null
  if (place === 'people') {
    return (
      <Button
        variant="link"
        data-testid="outfit-invite"
        data-place="people"
        className="h-auto justify-start p-0 text-left text-xs whitespace-normal max-sm:min-h-11"
        onClick={onOpen}
      >
        Habille ton personnage
      </Button>
    )
  }
  return (
    <Button
      variant="ghost"
      data-testid="outfit-invite"
      data-place="header"
      onClick={onOpen}
      // Same chip as the identity button; a sun dot marks the call (contracts/ui.md "Invitation"). On a
      // phone the 44 px touch box takes 36 px of the row (-m-1) so the chip fits beside the identity button.
      className={cn(
        'relative h-9 gap-2 rounded-full border-sun/30 bg-background/10 px-3 font-semibold text-background hover:bg-background/20 hover:text-background',
        'max-sm:-m-1 max-sm:size-11 max-sm:px-0',
      )}
    >
      <ShirtIcon />
      <span className="max-sm:sr-only">Habille ton personnage</span>
      <span aria-hidden="true" className="absolute top-1 right-1 size-2 rounded-full bg-sun" />
    </Button>
  )
}
