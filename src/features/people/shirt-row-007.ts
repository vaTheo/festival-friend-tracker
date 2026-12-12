// Bridge until T178: the picker keeps its 007 "Haut" row ("Ma couleur" first) while the domain row is
// already the 009 one (SHIRT_CHOICES has no 'own'). T178 moves the picker to the 009 row and deletes this.
import { choiceName, SHIRT_BARE, SHIRT_CHOICES, SHIRT_WORN, type OutfitRow } from '@/domain/outfit'
import { isPaletteColor } from '@/domain/palette'

export const SHIRT_ROW_007: readonly string[] = [SHIRT_WORN, ...SHIRT_CHOICES]

export const choiceName007 = (row: OutfitRow, value: string): string =>
  row === 'shirt' && value !== SHIRT_BARE && !isPaletteColor(value) ? 'Ma couleur' : choiceName(row, value, value)
