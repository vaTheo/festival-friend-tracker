// The picker's 8 "Peau" swatches (012, contracts/ui.md "Peau"): lightest first, named only
// "Teinte N sur 8", never a tone or origin name.
import { SCENE_SKIN } from '@/domain/golden-hour'
import { SwatchGroup } from './SwatchGroup'

interface SkinSwatchesProps {
  /** Id of the visible "Peau" label, which names the group. */
  labelId: string
  /** The shown tone: the chosen one, else the person's seeded one. */
  value: string
  onSelect(value: string): void
  className?: string
}

const toneName = (_tone: string, index: number) => `Teinte ${index + 1} sur ${SCENE_SKIN.length}`
const toneColour = (tone: string) => tone

export function SkinSwatches({ labelId, value, onSelect, className }: SkinSwatchesProps) {
  return (
    <SwatchGroup
      labelId={labelId}
      groupTestId="skin-swatches"
      swatchTestId="skin-swatch"
      choices={SCENE_SKIN}
      value={value}
      nameOf={toneName}
      colourOf={toneColour}
      onSelect={onSelect}
      className={className}
    />
  )
}
