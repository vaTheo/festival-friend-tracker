// The 21 "Haut" swatches under the picker's row (009 FR-015, research R10, contracts/ui.md "Swatches
// under the row"): one radio group in step with the row's arrows. "Autre couleur" checks nothing and
// "Rouge" keeps the group reachable by Tab.
import { choiceName, dotColour, SHIRT_CHOICES } from '@/domain/outfit'
import { SwatchGroup } from './SwatchGroup'

interface ShirtSwatchesProps {
  /** Id of the row's visible "Haut" label, which names the group. */
  labelId: string
  /** The row's shown value: a palette hex, `'bare'`, or a colour outside the palette (none checked). */
  value: string
  onSelect(value: string): void
}

const shirtName = (choice: string) => choiceName('shirt', choice, choice)
const shirtDot = (choice: string) => dotColour({ color: choice, outfit: { shirt: choice, item: 'none' } })

export function ShirtSwatches({ labelId, value, onSelect }: ShirtSwatchesProps) {
  return (
    <SwatchGroup
      labelId={labelId}
      groupTestId="shirt-swatches"
      swatchTestId="shirt-swatch"
      choices={SHIRT_CHOICES}
      value={value}
      nameOf={shirtName}
      colourOf={shirtDot}
      onSelect={onSelect}
    />
  )
}
