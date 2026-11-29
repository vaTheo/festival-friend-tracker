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

export const SKY_DANCEFLOOR: Sky = {
  top: '#3D1A3A',
  mid: '#B5179E',
  low: '#FF8A4C',
  sun: '#FFC93C',
  hill: '#5B1E4E',
  ground: '#A84A3E',
}

export const SKY_CIRCUS: Sky = {
  top: '#4A1A45',
  mid: '#E0457B',
  low: '#FFB25B',
  sun: '#FFD166',
  hill: '#7A2E52',
  ground: '#D2924A',
}

export const SKY_RIVER: Sky = {
  top: '#3D1A3A',
  mid: '#D9487A',
  low: '#FFB36B',
  sun: '#FFE08A',
  hill: '#6E2B55',
  ground: '#EBC07F',
}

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

export const SCENE_SKIN = ['#F7D7B8', '#EDBB91', '#D39A6A', '#A86B45', '#7A4A2E', '#F2C7A5'] as const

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
