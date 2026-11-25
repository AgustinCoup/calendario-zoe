import { contrastRatio, mix } from './contrast'

export { contrastRatio }

export const INK_TEXT = '#1b140a'
export const CREAM_TEXT = '#fff8e6'

export const PARCHMENT = '#e2d4ad'
const WARM = '#b24a38'
const DEEP = '#7a2e24'
/** Empty-day parchment, same value as `--empty` in theme.css (a test checks they match). */
export const EMPTY_BG = '#d3c59f'
/** Off-month cells fade toward this forest green (the page backdrop) instead of using opacity, which cannot keep AA. */
export const DIM_TARGET = '#4a6a40'
const DIM_MIX = 0.4
const WHITE = '#ffffff'
const BLACK = '#000000'

/** Share of white mixed into the lightest corner of the cell gradient (base.css: `#fff 14%`; a test keeps them in sync). */
export const GRADIENT_LIGHTEN = 0.14
const WARM_AT = 0.6
const MIN_CONTRAST = 4.5
const NUDGE_STEP = 0.02
const MAX_NUDGES = 50

const bestForeground = (bg: string): string =>
  contrastRatio(INK_TEXT, bg) >= contrastRatio(CREAM_TEXT, bg) ? INK_TEXT : CREAM_TEXT

export interface CellColors {
  background: string
  foreground: string
}

/**
 * Cell colors for a heat in 0..1: parchment -> warm red -> deeper red. The foreground is
 * ink or cream, whichever contrasts more; if neither reaches AA the background is nudged
 * (lighter for ink, darker for cream) in small steps until one does.
 */
export function heatColors(heat: number): CellColors {
  const h = Math.min(1, Math.max(0, heat))
  const base = h <= WARM_AT ? mix(PARCHMENT, WARM, h / WARM_AT) : mix(WARM, DEEP, (h - WARM_AT) / (1 - WARM_AT))
  return withContrast(base)
}

/** Colors for an off-month cell: `background` faded toward the forest, text still AA. */
export function dimColors(background: string): CellColors {
  return withContrast(mix(background, DIM_TARGET, DIM_MIX))
}

/** AA must hold on the whole cell gradient: its base colour and its lightened top-left stop. */
const reachesAA = (fg: string, base: string): boolean =>
  contrastRatio(fg, base) >= MIN_CONTRAST && contrastRatio(fg, mix(base, WHITE, GRADIENT_LIGHTEN)) >= MIN_CONTRAST

function withContrast(base: string): CellColors {
  const foreground = bestForeground(base)
  if (reachesAA(foreground, base)) return { background: base, foreground }

  for (let i = 1; i <= MAX_NUDGES; i++) {
    const lighter = mix(base, WHITE, i * NUDGE_STEP)
    const darker = mix(base, BLACK, i * NUDGE_STEP)
    if (reachesAA(INK_TEXT, lighter)) return { background: lighter, foreground: INK_TEXT }
    if (reachesAA(CREAM_TEXT, darker)) return { background: darker, foreground: CREAM_TEXT }
  }
  return { background: base, foreground }
}
