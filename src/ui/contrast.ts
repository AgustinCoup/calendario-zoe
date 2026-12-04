import { THEMES, type ThemeColors } from '../theme/themes'

type Rgb = [number, number, number]

const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const toHex = (rgb: Rgb): string =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** Linear blend of two `#rrggbb` colors: `t` = 0 gives `a`, 1 gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const [ra, rb] = [toRgb(a), toRgb(b)]
  return toHex(ra.map((v, i) => v + (rb[i] - v) * t) as Rgb)
}

/** The color a `fg` layer of the given opacity produces over an opaque `bg`. */
export const overlay = (fg: string, bg: string, opacity: number): string => mix(bg, fg, opacity)

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.x contrast ratio between two `#rrggbb` colors. */
export function contrastRatio(fg: string, bg: string): number {
  const [a, b] = [luminance(fg), luminance(bg)]
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

export const INK_TEXT = THEMES.forest.inkText
export const CREAM_TEXT = THEMES.forest.creamText
const BLACK_TEXT = '#000000'
const WHITE_TEXT = '#ffffff'
/** WCAG AA for normal text. */
export const AA_TEXT = 4.5

const better = (a: string, b: string, bg: string): string => (contrastRatio(a, bg) >= contrastRatio(b, bg) ? a : b)

/**
 * The text colour for a background: ink or cream, whichever contrasts more; when neither reaches AA
 * (mid-tones, a free colour) pure black or white, whichever contrasts more (always >= 4.58).
 */
export function textColorOn(background: string, theme: ThemeColors = THEMES.forest): string {
  const themed = better(theme.inkText, theme.creamText, background)
  return contrastRatio(themed, background) >= AA_TEXT ? themed : better(BLACK_TEXT, WHITE_TEXT, background)
}
