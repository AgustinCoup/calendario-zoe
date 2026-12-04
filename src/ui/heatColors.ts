import { PARCHMENT, fromOklab, mixOklab, scaleChroma, toOklab } from '../domain/colorMix'
import { THEMES, type ThemeColors } from '../theme/themes'
import { AA_TEXT, CREAM_TEXT, INK_TEXT, contrastRatio, mix, textColorOn } from './contrast'

export { contrastRatio, CREAM_TEXT, INK_TEXT, PARCHMENT }

/** Empty-day parchment, same value as `--empty` in theme.css (a test checks they match). */
export const EMPTY_BG = THEMES.forest.empty
/** Off-month cells fade toward this forest green (the page backdrop) instead of using opacity, which cannot keep AA. */
export const DIM_TARGET = THEMES.forest.dimTarget
const DIM_MIX = 0.4
const WHITE = '#ffffff'
const BLACK = '#000000'

/** Share of white mixed into the lightest corner of the cell gradient (base.css: `var(--white) 14%`; a test keeps them in sync). */
export const GRADIENT_LIGHTEN = 0.14
/** Share of the chroma a cell keeps when its date is far away (proximity 0): a grey-ish tone instead of a vivid one. */
export const FAR_CHROMA_SHARE = 0.4
const NUDGE_STEP = 0.02
const MAX_NUDGES = 50
const BISECT_STEPS = 20

export interface CellColors {
  background: string
  foreground: string
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n))

/**
 * Colours of a day cell. `tone` is the blend of its pending tasks' folder colours; `body` (0..1, from the load)
 * is how far the cell moves from parchment toward it; `proximity` (0..1) sets the sharpness: the tone's chroma
 * grows from `FAR_CHROMA_SHARE` of its value (far date) to all of it (today or overdue).
 */
export function cellColors(tone: string, body: number, proximity: number, theme: ThemeColors = THEMES.forest): CellColors {
  const start = clamp01(body)
  const readable = (b: number): boolean => passesAA(tintColor(tone, b, proximity, theme), theme)
  if (readable(start)) return withContrast(tintColor(tone, start, proximity, theme), theme)
  // No text reaches AA at the lightened stop: take MORE body (the colour only moves further from the
  // parchment, so a heavier cell never looks closer to it than a lighter one). If even full body fails, nudge it away.
  if (!readable(1)) return withContrast(tintColor(tone, 1, proximity, theme), theme)
  return withContrast(tintColor(tone, firstReadableBody(readable, start), proximity, theme), theme)
}

/** Smallest body in (from, 1] for which `readable` holds (bisection: readability grows with the body). */
function firstReadableBody(readable: (body: number) => boolean, from: number): number {
  let [low, high] = [from, 1]
  for (let i = 0; i < BISECT_STEPS; i++) {
    const middle = (low + high) / 2
    if (readable(middle)) high = middle
    else low = middle
  }
  return high
}

/** The cell background before the AA adjustment: parchment moved toward the tone, then its chroma scaled by the sharpness. */
export function tintColor(tone: string, body: number, proximity: number, theme: ThemeColors = THEMES.forest): string {
  const b = clamp01(body)
  if (b === 0) return theme.parch
  const sharpness = FAR_CHROMA_SHARE + (1 - FAR_CHROMA_SHARE) * clamp01(proximity)
  const mixed = mixOklab(toOklab(theme.parch), toOklab(tone), b)
  // Weighted by the body so that no body gives exactly parchment; monotone in proximity for any tone.
  return fromOklab(scaleChroma(mixed, 1 - (1 - sharpness) * b))
}

/** Colors for an off-month cell: `background` faded toward the forest, text still AA. */
export function dimColors(background: string, theme: ThemeColors = THEMES.forest): CellColors {
  return withContrast(mix(background, theme.dimTarget, DIM_MIX), theme)
}

/** AA must hold on the whole cell gradient: its base colour and its lightened top-left stop. */
const reachesAA = (fg: string, base: string): boolean =>
  contrastRatio(fg, base) >= AA_TEXT && contrastRatio(fg, mix(base, WHITE, GRADIENT_LIGHTEN)) >= AA_TEXT

const passesAA = (background: string, theme: ThemeColors): boolean => reachesAA(textColorOn(background, theme), background)

/**
 * Where a failing background is nudged: AWAY from the parchment, never toward it, or a heavier cell would sink back
 * into the plain paper (the body of a cell must never look closer to it than with less load). On a light parchment (forest,
 * blue) that is darker with the cream text; on a dark one (the dark theme's charcoal) lighter with the ink text.
 */
function nudgeAway(theme: ThemeColors): { target: string; text: string } {
  const lightPaper = contrastRatio(BLACK, theme.parch) >= contrastRatio(WHITE, theme.parch)
  return lightPaper ? { target: BLACK, text: theme.creamText } : { target: WHITE, text: theme.inkText }
}

/** The text colour for `base`; if it fails on the lightened stop the background is nudged away from the parchment. */
function withContrast(base: string, theme: ThemeColors): CellColors {
  const foreground = textColorOn(base, theme)
  if (reachesAA(foreground, base)) return { background: base, foreground }

  const { target, text } = nudgeAway(theme)
  for (let i = 1; i <= MAX_NUDGES; i++) {
    const nudged = mix(base, target, i * NUDGE_STEP)
    if (reachesAA(text, nudged)) return { background: nudged, foreground: text }
  }
  return { background: base, foreground }
}
