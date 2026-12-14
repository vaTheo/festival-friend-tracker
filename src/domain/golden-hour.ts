/**
 * Golden hour palette: the TypeScript mirror of the design tokens of `src/index.css`
 * (constitution V v2.0.1, data-model.md "Golden hour palette"). Bars and scenes cannot read CSS
 * variables, so every colour they use is a named constant here; uppercase hex only.
 */

export const SAND = '#FFF1DC'
export const INK = '#2B0F2E'
export const MUTED_INK = '#7A4A6E'
export const MUTED = '#FBE3C4'
export const DUSK = '#3D1A3A'
export const TANGERINE = '#FF6B35'
export const SUN = '#FFC93C'
export const CORAL = '#FF5E5B'
export const MAGENTA = '#B5179E'
export const BLUSH = '#FFB4A2'
// Decoration only: below 4.5:1 with sand, white and ink (tests/unit/contrast.test.ts).
export const TERRACOTTA = '#C8553D'
export const TERRACOTTA_DEEP = '#A94430'
export const LAGOON = '#2EC4B6'
export const MANGO = '#FF9F1C'
export const BERRY = '#8E1B7A'
// The river's greens (T089): yellow-leaning olives stay warm against the sunset and lagoon.
export const OLIVE = '#8A9A3B'
export const OLIVE_DEEP = '#6B7A2E'
export const DESTRUCTIVE = '#B3261E'
export const WHITE = '#FFFFFF'
// 009 R6: a topless person's dot is white; a light dot gets a 1 px ink edge inside its sand ring.
export const BARE_DOT = WHITE
export const DOT_EDGE = INK

/** CSS token → constant; tests/unit/tokens.test.ts fails if `src/index.css` `:root` drifts. */
export const CSS_TOKENS: Record<string, string> = {
  '--background': SAND,
  '--sand': SAND,
  '--foreground': INK,
  '--ink': INK,
  '--card-foreground': INK,
  '--popover-foreground': INK,
  '--primary-foreground': INK,
  '--secondary-foreground': INK,
  '--accent-foreground': INK,
  '--muted-foreground': MUTED_INK,
  '--muted-ink': MUTED_INK,
  '--muted': MUTED,
  '--dusk': DUSK,
  '--primary': TANGERINE,
  '--tangerine': TANGERINE,
  '--accent': SUN,
  '--sun': SUN,
  '--coral': CORAL,
  '--ring': MAGENTA,
  '--magenta': MAGENTA,
  '--secondary': BLUSH,
  '--blush': BLUSH,
  '--terracotta': TERRACOTTA,
  '--terracotta-deep': TERRACOTTA_DEEP,
  '--lagoon': LAGOON,
  '--mango': MANGO,
  '--berry': BERRY,
  '--olive': OLIVE,
  '--olive-deep': OLIVE_DEEP,
  '--destructive': DESTRUCTIVE,
  '--card': WHITE,
  '--popover': WHITE,
}

/** Canvas-only palettes below: no CSS token, a WebGL canvas cannot read CSS variables. */
export interface Sky {
  top: string
  mid: string
  low: string
  sun: string
  hill: string
  ground: string
}

/**
 * Sky and ground of the three stage backgrounds (engine/background.ts), the approved 003 colours
 * keyed by background kind: every scenario picks one of them.
 */
export const STAGE_SKIES = {
  dancefloor: {
    top: '#3D1A3A',
    mid: '#B5179E',
    low: '#FF8A4C',
    sun: '#FFC93C',
    hill: '#5B1E4E',
    ground: '#A84A3E',
  },
  circus: {
    top: '#4A1A45',
    mid: '#E0457B',
    low: '#FFB25B',
    sun: '#FFD166',
    hill: '#7A2E52',
    ground: '#D2924A',
  },
  river: {
    top: '#3D1A3A',
    mid: '#D9487A',
    low: '#FFB36B',
    sun: '#FFE08A',
    hill: '#6E2B55',
    ground: '#EBC07F',
  },
} as const satisfies Record<string, Sky>

export const WATER_A = '#14A39A'
export const WATER_B = '#5ED6C6'
export const WATER_SUN = '#FFD08A'

// Retro sun disc stops and halo. The shader reads them as linear values, as the mock-up's raw
// vec3 (1,.42,.25), (1,.9,.45) and (1,.8,.5) are, so the disc keeps its washed-out look.
export const SUN_DISC_LOW = '#FF6B40'
export const SUN_DISC_HIGH = '#FFE673'
export const SUN_GLOW = '#FFCC80'

// Decorative outfits stay ≥ 60 RGB apart from every PERSON_COLORS entry: only attendee
// characters may carry a person colour (FR-019).
export const SCENE_OUTFITS = [
  '#FF4FB5',
  '#B388FF',
  '#C77DFF',
  '#A7E22E',
  '#22C3E6',
  '#06D6A0',
  '#5ED6C6',
  '#FFD166',
  '#FF9F1C',
  '#FFB4A2',
  '#FF8FAB',
  '#7FDBFF',
] as const

// 012: the eight choosable skin tones, lightest first (covers the Monk scale); hex tuned in T4.
const SKIN_OLIVE = '#C9A26B'
const SKIN_DEEP = '#4A2E20'
const SKIN_DEEPEST = '#2E1C14'
export const SCENE_SKIN: readonly string[] = ['#F7D7B8', '#EDBB91', SKIN_OLIVE, '#D39A6A', '#A86B45', '#7A4A2E', SKIN_DEEP, SKIN_DEEPEST]

// The seeded draw keeps the old list's length and order, so every unchosen face stays the same.
export const SCENE_SKIN_DRAW: readonly string[] = ['#F7D7B8', '#EDBB91', '#D39A6A', '#A86B45', '#7A4A2E', '#EDBB91']

export const SCENE_HAIR = [
  '#2B1B17',
  '#5A3825',
  '#C26A2F',
  '#E8C26B',
  '#1B1B1B',
  '#8E3B5B',
  '#F2A541',
] as const

export const SCENE_PANTS = ['#3D1A3A', '#1F3A68', '#8E3B5B', '#1F6F78', '#5B2A6E', '#2B2B52'] as const

// Scene decor (feature 006, research R5), ported from the spike. Decor stays ≥ 60 RGB from every
// PERSON_COLORS entry (tests/unit/scene-colors.test.ts) so a prop never reads as an attendee;
// twelve spike hues were nudged to pass (e.g. #FF5A1F is 28 from #EA580C, now #FF6A4B).
export const FLOWER_COLOURS = ['#FF3EAC', '#FFD21F', '#2FA4FF', '#B857FF', '#FF6A4B', '#FFFFFF'] as const
export const FLOWER_STEM = '#3E722A'
export const HEART = '#FFC21A'
export const HEART_DARK = '#4E3415'

export type AnimalKind = 'bird' | 'duck' | 'dog' | 'cat' | 'frog' | 'goose' | 'owl' | 'butterfly'
export const ANIMAL_COLOURS: Record<AnimalKind, string> = {
  bird: '#2FA4FF',
  duck: '#FFFFFF',
  dog: '#C98A4B',
  cat: '#E8873A',
  frog: '#53CA42',
  goose: '#F4F1EA',
  owl: '#9A6A3E',
  butterfly: '#FF6A4B',
}
export const BEAK = '#FF9A1F'
// 009: #1E1222 was 45 RGB from Noir (#020202); lifted the smallest step that passes, still a dark plum.
export const EYE = '#28162C'
export const DOG_EAR = '#4A2C14'
export const OWL_BELLY = '#E9D2A6'
export const FROG_MOUTH = '#E85F52'
export const BUTTERFLY_SPOT = '#FFD21F'
export const PARROT = '#4BCE4C'
export const DOG_CREAM = '#F4EDE0'

export const WOOD = '#9C6B3F'
export const STONES = ['#8E8A80', '#7F7B73', '#A6A196', '#B0AB9F'] as const
export const ALLEY = '#E7B072'
export const BUNTING_B = '#7FE3CF'
export const SPIN_BLOCK = '#7A2E52'
export const SMOKE = '#C9B8C4'
export const SPIN_TRAIL = '#FFF1B8'

// Outfit items (feature 007, research R10): fixed per item so every wearer shares one geometry, each
// ≥ 60 RGB from every PERSON_COLORS entry (tests/unit/scene-colors.test.ts): an item never reads as a person.
export const OUTFIT_ITEM_COLOURS = {
  white: WHITE,
  ink: INK,
  sand: SAND,
  sun: SUN,
  coral: CORAL,
  lagoon: LAGOON,
  mango: MANGO,
  wood: WOOD,
  leaf: FLOWER_STEM,
  pink: '#FF4FB5',
  rose: '#FF3EAC',
  violet: '#B388FF',
  lime: '#A7E22E',
  cyan: '#22C3E6',
  mint: '#5ED6C6',
  sky: '#2FA4FF',
  flamingo: '#FF8FAB',
  chai: '#D9A877',
  glow: SUN_GLOW,
} as const

/**
 * Transparent clear colour of the single scene surface (was `0x000000` in the spike). Drawn at alpha 0, so
 * no viewer sees it: it is not decor and stays out of `SCENE_DECOR_COLORS` (009 D91, Noir).
 */
export const SCENE_CLEAR = '#000000'

export const SCENE_DECOR_COLORS: readonly string[] = [
  ...new Set([
    ...FLOWER_COLOURS,
    FLOWER_STEM,
    HEART,
    HEART_DARK,
    ...Object.values(ANIMAL_COLOURS),
    BEAK,
    EYE,
    DOG_EAR,
    OWL_BELLY,
    FROG_MOUTH,
    BUTTERFLY_SPOT,
    PARROT,
    DOG_CREAM,
    WOOD,
    ...STONES,
    ALLEY,
    BUNTING_B,
    SPIN_BLOCK,
    SMOKE,
    SPIN_TRAIL,
  ]),
]
