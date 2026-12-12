/**
 * Scene keys, French names and the "Automatique" pick (FR-009, FR-028): pure, so the form, the
 * calendar and the card agree on the scene of a festival.
 */
import { dayCount } from '@/domain/dates'
import type { Festival } from '@/domain/types'

export const SCENE_KEYS = [
  'dance-circle', 'spin-jam', 'camp', 'games', 'living-festival', 'swim', 'parade',
] as const

export type SceneKey = (typeof SCENE_KEYS)[number]

/** Narrows a raw value (the form select, '' for Automatique) to a scene key without a cast. */
export const isSceneKey = (value: string): value is SceneKey => (SCENE_KEYS as readonly string[]).includes(value)

export const SCENE_NAMES: Record<SceneKey, string> = {
  'dance-circle': 'Le cercle',
  'spin-jam': 'Le spin jam',
  camp: 'Le camp',
  games: 'La récré',
  'living-festival': 'Le festival vivant',
  swim: 'La baignade',
  parade: 'La parade',
}

export type PickInput = Pick<Festival, 'name' | 'startDate' | 'endDate' | 'camping' | 'musicStyle' | 'notes'>

const PSY = /\b(psy|psytrance|psy trance|trance|goa|progressive trance)\b/
const PARADE = /\b(parade|carnaval|fanfare|arts de rue)s?\b/
const SWIM = /\b(lac|riviere|plage|baignade)s?\b/
const SPIN = /\b(cirque|jonglage|flow|acro|atelier)s?\b/
const DANCE_STYLE = /\b(psytrance|trance|techno|electro)\b/

/** Lower case, accents and punctuation removed, so keywords match whole words only. */
function words(text: string): string {
  return ' ' + text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ') + ' '
}

export function isPsyStyle(musicStyle: string): boolean {
  return PSY.test(words(musicStyle))
}

/** First matching FR-028 rule wins; the order is the contract. */
export function pickScene(festival: PickInput): SceneKey {
  const nameNotes = words(`${festival.name} ${festival.notes}`)
  if (PARADE.test(nameNotes)) return 'parade'
  if (SWIM.test(nameNotes)) return 'swim'
  if (SPIN.test(words(`${festival.name} ${festival.musicStyle} ${festival.notes}`))) return 'spin-jam'
  if (dayCount(festival.startDate, festival.endDate) >= 4) return 'living-festival'
  if (festival.camping) return 'camp'
  if (DANCE_STYLE.test(words(festival.musicStyle))) return 'dance-circle'
  if (festival.musicStyle.trim() === '') return 'games'
  return 'dance-circle'
}

/** data-model.md `Effective scene`: the stored choice, else the Automatique pick. */
export const effectiveScene = (festival: PickInput & Pick<Festival, 'scene'>): SceneKey => festival.scene ?? pickScene(festival)
