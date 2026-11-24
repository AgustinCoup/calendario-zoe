export const INK_TEXT = '#1b140a'
export const CREAM_TEXT = '#fff8e6'

const PARCHMENT = '#e2d4ad'
const WARM = '#b24a38'
const DEEP = '#7a2e24'
const WHITE = '#ffffff'
const BLACK = '#000000'

const WARM_AT = 0.6
const MIN_CONTRAST = 4.5
const NUDGE_STEP = 0.02
const MAX_NUDGES = 50

type Rgb = [number, number, number]

const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const toHex = (rgb: Rgb): string =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

function mix(a: string, b: string, t: number): string {
  const [ra, rb] = [toRgb(a), toRgb(b)]
  return toHex(ra.map((v, i) => v + (rb[i] - v) * t) as Rgb)
}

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

const bestForeground = (bg: string): string =>
  contrastRatio(INK_TEXT, bg) >= contrastRatio(CREAM_TEXT, bg) ? INK_TEXT : CREAM_TEXT

/**
 * Cell colors for a heat in 0..1: parchment -> warm red -> deeper red. The foreground is
 * ink or cream, whichever contrasts more; if neither reaches AA the background is nudged
 * (lighter for ink, darker for cream) in small steps until one does.
 */
export function heatColors(heat: number): { background: string; foreground: string } {
  const h = Math.min(1, Math.max(0, heat))
  const base = h <= WARM_AT ? mix(PARCHMENT, WARM, h / WARM_AT) : mix(WARM, DEEP, (h - WARM_AT) / (1 - WARM_AT))
  const foreground = bestForeground(base)
  if (contrastRatio(foreground, base) >= MIN_CONTRAST) return { background: base, foreground }

  for (let i = 1; i <= MAX_NUDGES; i++) {
    const lighter = mix(base, WHITE, i * NUDGE_STEP)
    const darker = mix(base, BLACK, i * NUDGE_STEP)
    if (contrastRatio(INK_TEXT, lighter) >= MIN_CONTRAST) return { background: lighter, foreground: INK_TEXT }
    if (contrastRatio(CREAM_TEXT, darker) >= MIN_CONTRAST) return { background: darker, foreground: CREAM_TEXT }
  }
  return { background: base, foreground }
}
