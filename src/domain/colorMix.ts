/** Plain parchment: the colour of a day with no pending tasks (same value as `--parch` in theme.css; a test checks it). */
export const PARCHMENT = '#e2d4ad'

export interface Oklab {
  L: number
  a: number
  b: number
}

const parse = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const fromLinear = (c: number): number => {
  const v = Math.min(1, Math.max(0, c))
  return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
}

/** `#rrggbb` -> OKLab (Ottosson), a perceptual space where averages do not turn muddy. */
export function toOklab(hex: string): Oklab {
  const [r, g, b] = parse(hex).map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  }
}

/** OKLab -> `#rrggbb`; colours outside the sRGB gamut are clamped. */
export function fromOklab({ L, a, b }: Oklab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
  return '#' + rgb.map((v) => Math.round(fromLinear(v) * 255).toString(16).padStart(2, '0')).join('')
}

/** Linear blend of two OKLab colours: `t` = 0 gives `x`, 1 gives `y`. */
export const mixOklab = (x: Oklab, y: Oklab, t: number): Oklab => ({
  L: x.L + (y.L - x.L) * t,
  a: x.a + (y.a - x.a) * t,
  b: x.b + (y.b - x.b) * t,
})

/** The same lightness and hue with the chroma multiplied by `k`. */
export const scaleChroma = ({ L, a, b }: Oklab, k: number): Oklab => ({ L, a: a * k, b: b * k })

/** Equal-weight OKLab average of `#rrggbb` colours; one colour comes back exactly, none gives parchment. */
export function blendTone(colors: readonly string[]): string {
  if (colors.length === 0) return PARCHMENT
  const labs = colors.map(toOklab)
  const mean = (pick: (c: Oklab) => number) => labs.reduce((sum, c) => sum + pick(c), 0) / labs.length
  return fromOklab({ L: mean((c) => c.L), a: mean((c) => c.a), b: mean((c) => c.b) })
}
