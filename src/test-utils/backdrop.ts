import { mix } from '../ui/contrast'
import { readStyle } from './cssSource'
import type { TokenTheme } from './tokens'

/**
 * A model of the painted `.app` backdrop (base.css), for AA checks of the text drawn straight on it. Layers, bottom
 * to top: the 160deg forest-hi -> forest-lo gradient, the forest-mid glow at the bottom, the sun at the top left
 * (33 % of --sun), then the `::before` vignette (transparent to --shade-6 from 60 % to 100 % of the farthest-corner
 * ellipse). Compositing is plain sRGB alpha blending, as browsers paint. The `::after` film grain (18 %, overlay blend
 * of a mid grey) is left out: overlay with mid grey is close to neutral. A test keeps these numbers in step with base.css.
 */
export const BACKDROP = {
  angleDeg: 160,
  sun: { share: 0.33, cx: 0.1, cy: 0, rx: 0.55, ry: 0.5, end: 0.7 },
  mid: { cx: 0.6, cy: 1.2, rx: 0.9, ry: 0.7, end: 0.65 },
  vignette: { start: 0.6 },
} as const

export interface Viewport { width: number; height: number }

/** Desktop sizes the checks sample (Playwright's default and a common laptop). */
export const VIEWPORTS: readonly Viewport[] = [{ width: 1280, height: 720 }, { width: 1440, height: 900 }]

/** A 4- or 8-digit hex token of a theme as colour + alpha, read from its own block (forest: `:root`). */
export function alphaToken(name: TokenTheme, token: string): { hex: string; alpha: number } {
  const css = readStyle('theme.css')
  const start = css.indexOf(name === 'forest' ? ':root {' : `:root[data-theme="${name}"] {`)
  if (start < 0) throw new Error(`theme.css has no block for ${name}`)
  const value = new RegExp(`--${token}:\\s*#([0-9a-f]{4}|[0-9a-f]{8})\\s*;`, 'i').exec(css.slice(start, css.indexOf('}', start)))?.[1]
  if (!value) throw new Error(`--${token} is not a 4- or 8-digit hex in the ${name} block`)
  const long = value.length === 4 ? [...value].map((c) => c + c).join('') : value
  return { hex: `#${long.slice(0, 6)}`, alpha: parseInt(long.slice(6), 16) / 255 }
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
/** --shade-6 per theme, read once (the model is evaluated at thousands of points). */
const shades = new Map<TokenTheme, { hex: string; alpha: number }>()
const vignetteShade = (theme: TokenTheme) => shades.get(theme) ?? shades.set(theme, alphaToken(theme, 'shade-6')).get(theme)!
const ellipse = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.hypot((x - cx) / rx, (y - cy) / ry)

/** The backdrop colour at pixel (x, y) of a viewport, for the theme tokens `t`. */
export function backdropAt(t: Record<string, string>, theme: TokenTheme, x: number, y: number, { width: w, height: h }: Viewport): string {
  const a = (BACKDROP.angleDeg * Math.PI) / 180
  const [dx, dy] = [Math.sin(a), -Math.cos(a)]
  const length = Math.abs(w * dx) + Math.abs(h * dy)
  let colour = mix(t['forest-hi'], t['forest-lo'], clamp01(0.5 + ((x - w / 2) * dx + (y - h / 2) * dy) / length))

  const { mid, sun, vignette } = BACKDROP
  colour = mix(colour, t['forest-mid'], clamp01(1 - ellipse(x, y, mid.cx * w, mid.cy * h, mid.rx * w, mid.ry * h) / mid.end))
  colour = mix(colour, t.sun, sun.share * clamp01(1 - ellipse(x, y, sun.cx * w, sun.cy * h, sun.rx * w, sun.ry * h) / sun.end))

  const shade = vignetteShade(theme)
  const r = ellipse(x, y, w / 2, h / 2, (w / 2) * Math.SQRT2, (h / 2) * Math.SQRT2)
  return mix(colour, shade.hex, shade.alpha * clamp01((r - vignette.start) / (1 - vignette.start)))
}

/** The backdrop along a horizontal line at `y` px, every `step` px, in every sampled viewport. */
export function backdropRow(t: Record<string, string>, theme: TokenTheme, y: number, step = 8): string[] {
  return VIEWPORTS.flatMap((v) => Array.from({ length: Math.floor(v.width / step) + 1 }, (_, i) => backdropAt(t, theme, Math.min(i * step, v.width), y, v)))
}

/** The declarations (property -> value, whitespace collapsed) of the `.app` rule and its `::before` in base.css. */
export function appBackdropCss(): { app: Record<string, string>; before: Record<string, string> } {
  const css = readStyle('base.css').replace(/\/\*[\s\S]*?\*\//g, '')
  const rule = (selector: string) => {
    const body = new RegExp(`(?:^|\\})\\s*${selector.replace(/[.:]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1]
    if (body === undefined) throw new Error(`no ${selector} rule in base.css`)
    return Object.fromEntries(
      body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).replace(/\s+/g, ' ').trim()]),
    )
  }
  return { app: rule('.app'), before: rule('.app::before') }
}
