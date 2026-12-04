import { COLOR_VARS } from '../annotations/brush'
import { backdropRow } from '../test-utils/backdrop'
import { readStyle } from '../test-utils/cssSource'
import { resolveColor, tokensFor } from '../test-utils/tokens'
import { AA_TEXT, contrastRatio, mix, overlay } from '../ui/contrast'
import type { ThemeName } from './themes'

/**
 * AA of what is drawn outside the paper: the text on the painted backdrop (top bar, day names), the tray, the outer
 * focus ring, and the brush and burn marks over the cells. Every pair runs for every theme, with no exemption.
 * The backdrop is the painted one (gradient, glows and the ::before vignette, see test-utils/backdrop.ts), sampled
 * over the whole height of each text band; the tray is measured where its glyphs sit. The burn's ember, glow and ash
 * specks are decorative (they fly off and fade): the visible burn front is its --ember-dark char edge, which is checked.
 * The "hoy" border and glow are not a contrast-bearing mark: today is carried by the "hoy" label (its AA is checked in
 * themeAA.test.ts) and by aria-current="date" (keyboard.test.tsx, App.test.tsx), so WCAG 1.4.11 does not apply to them.
 */
const NON_TEXT = 3
const ALL_THEMES: ThemeName[] = ['forest', 'dark', 'blue']
const THEME_CSS = readStyle('theme.css')
const px = (token: string) => Number(new RegExp(`--${token}:\\s*(\\d+)px`).exec(THEME_CSS)![1])
/**
 * Text bands on the backdrop, sampled every 2 px over their whole height (the glyphs of the 20 px title, its subtitle
 * and the 22-24 px buttons fill the 28 px bar): the top bar, and the day-name row under it.
 */
const BAND_STEP_PX = 2
const band = (top: number, height: number) => Array.from({ length: height / BAND_STEP_PX + 1 }, (_, i) => top + i * BAND_STEP_PX)
const BAR_BAND = band(px('margin'), px('bar-h'))
const DOW_BAND = band(px('margin') + px('bar-h'), px('dow-h'))
/** The tray text sits in the middle of the 26 px wood gradient: its glyphs cover 30-70 % of it. */
const TRAY_TEXT_SPAN = [0.3, 0.4, 0.5, 0.6, 0.7]
/** `.tray-empty` itself (not `.strip-panel .tray-empty`, which is ink-soft on the panel): its colour and opacity. */
const TRAY_EMPTY = /(?:^|\})\s*\.tray-empty\s*\{([^}]*)\}/.exec(readStyle('tray.css'))![1]
const TRAY_EMPTY_COLOR = /(?:^|[;\s])color:\s*([^;]+)/.exec(TRAY_EMPTY)![1].trim()
const TRAY_EMPTY_ALPHA = Number(/opacity:\s*([\d.]+)/.exec(TRAY_EMPTY)?.[1] ?? 1)

type Pair = { min: number; ratio: number }

/** Each named pair: its measured worst ratio in the theme and the threshold it must reach. */
function pairs(name: ThemeName): Record<string, Pair> {
  const t = tokensFor(name, { requireBlock: true })
  const worst = (fg: string, bgs: string[]) => Math.min(...bgs.map((bg) => contrastRatio(fg, bg)))
  const bar = BAR_BAND.flatMap((y) => backdropRow(t, name, y))
  const dow = DOW_BAND.flatMap((y) => backdropRow(t, name, y))
  const trayText = TRAY_TEXT_SPAN.map((s) => mix(t['wood-hi'], t['wood-lo'], s))
  const trayAll = Array.from({ length: 11 }, (_, i) => mix(t['wood-hi'], t['wood-lo'], i / 10))
  const text = (ratio: number): Pair => ({ min: AA_TEXT, ratio })
  const mark = (ratio: number): Pair => ({ min: NON_TEXT, ratio })
  return {
    'top bar title and buttons (--brass2)': text(worst(t.brass2, bar)),
    'top bar subtitle (--mist)': text(worst(t.mist, bar)),
    'body text (--cream) on the top bar band': text(worst(t.cream, bar)),
    'day names (--mist)': text(worst(t.mist, dow)),
    'outer focus ring (--brass2) on backdrop and tray': mark(worst(t.brass2, [...bar, ...dow, ...trayAll])),
    'tray text (--brass2)': text(worst(t.brass2, trayText)),
    'tray empty hint (its colour at its opacity)': text(
      Math.min(...trayText.map((w) => contrastRatio(overlay(resolveColor(TRAY_EMPTY_COLOR, t), w, TRAY_EMPTY_ALPHA), w))),
    ),
    ...Object.fromEntries(Object.entries(COLOR_VARS).map(([k, ref]) => [`brush ${k} on --parch`, mark(contrastRatio(resolveColor(ref, t), t.parch))])),
    'burn front char (--ember-dark) on --parch': mark(contrastRatio(t['ember-dark'], t.parch)),
  }
}

describe.each(ALL_THEMES)('%s theme: AA beyond the paper', (name) => {
  const measured = pairs(name)

  it.each(Object.keys(measured))('%s', (pair) => {
    const { min, ratio } = measured[pair]
    expect(ratio, `${name}: ${pair}`).toBeGreaterThanOrEqual(min)
  })
})
