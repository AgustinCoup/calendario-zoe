import { PARCHMENT, fromOklab, mixOklab, scaleChroma, toOklab } from '../domain/colorMix'
import { AA_TEXT, CREAM_TEXT, INK_TEXT, contrastRatio, mix, textColorOn } from './contrast'

export { contrastRatio, CREAM_TEXT, INK_TEXT, PARCHMENT }

/** Empty-day parchment, same value as `--empty` in theme.css (a test checks they match). */
export const EMPTY_BG = '#d3c59f'
/** Off-month cells fade toward this forest green (the page backdrop) instead of using opacity, which cannot keep AA. */
export const DIM_TARGET = '#4a6a40'
const DIM_MIX = 0.4
const WHITE = '#ffffff'
const BLACK = '#000000'

/** Share of white mixed into the lightest corner of the cell gradient (base.css: `#fff 14%`; a test keeps them in sync). */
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
export function cellColors(tone: string, body: number, proximity: number): CellColors {
  const start = clamp01(body)
  const readable = (b: number): boolean => passesAA(tintColor(tone, b, proximity))
  if (readable(start)) return withContrast(tintColor(tone, start, proximity))
  // Too light for any text at the lightened stop: take MORE body (the colour only gets darker and further from
  // parchment, so a heavier cell never looks lighter than a lighter one). If even full body fails, darken it.
  if (!readable(1)) return withContrast(tintColor(tone, 1, proximity))
  return withContrast(tintColor(tone, firstReadableBody(readable, start), proximity))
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
export function tintColor(tone: string, body: number, proximity: number): string {
  const b = clamp01(body)
  if (b === 0) return PARCHMENT
  const sharpness = FAR_CHROMA_SHARE + (1 - FAR_CHROMA_SHARE) * clamp01(proximity)
  const mixed = mixOklab(toOklab(PARCHMENT), toOklab(tone), b)
  // Weighted by the body so that no body gives exactly parchment; monotone in proximity for any tone.
  return fromOklab(scaleChroma(mixed, 1 - (1 - sharpness) * b))
}

/** Colors for an off-month cell: `background` faded toward the forest, text still AA. */
export function dimColors(background: string): CellColors {
  return withContrast(mix(background, DIM_TARGET, DIM_MIX))
}

/** AA must hold on the whole cell gradient: its base colour and its lightened top-left stop. */
const reachesAA = (fg: string, base: string): boolean =>
  contrastRatio(fg, base) >= AA_TEXT && contrastRatio(fg, mix(base, WHITE, GRADIENT_LIGHTEN)) >= AA_TEXT

const passesAA = (background: string): boolean => reachesAA(textColorOn(background), background)

/**
 * The text colour for `base`; if it fails on the lightened stop the background is nudged DARKER, never lighter: a lighter
 * nudge would pull a heavier cell back toward parchment (the body of a cell must never look lighter than with less load).
 */
function withContrast(base: string): CellColors {
  const foreground = textColorOn(base)
  if (reachesAA(foreground, base)) return { background: base, foreground }

  for (let i = 1; i <= MAX_NUDGES; i++) {
    const darker = mix(base, BLACK, i * NUDGE_STEP)
    if (reachesAA(CREAM_TEXT, darker)) return { background: darker, foreground: CREAM_TEXT }
  }
  return { background: base, foreground }
}
