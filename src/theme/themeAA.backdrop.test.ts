import { COLOR_VARS } from '../annotations/brush'
import { VIEWPORTS, backdropAt, backdropRow } from '../test-utils/backdrop'
import { readStyle } from '../test-utils/cssSource'
import { resolveColor, tokensFor } from '../test-utils/tokens'
import { AA_TEXT, contrastRatio, mix, overlay } from '../ui/contrast'
import type { ThemeName } from './themes'

/**
 * AA of what is drawn outside the paper: the text on the painted backdrop (top bar, day names), the tray, the outer
 * focus ring, and the brush, burn and "hoy" marks over the cells. Every pair runs for every theme, with no exemption.
 * The backdrop is the painted one (gradient, glows and the ::before vignette, see test-utils/backdrop.ts), sampled along
 * the whole text row; the tray is measured where its glyphs sit. The burn's ember, glow and ash specks are decorative
 * (they fly off and fade): the visible burn front is its --ember-dark char edge, which is what is checked.
 */
const NON_TEXT = 3
const ALL_THEMES: ThemeName[] = ['forest', 'dark', 'blue']
const THEME_CSS = readStyle('theme.css')
const px = (token: string) => Number(new RegExp(`--${token}:\\s*(\\d+)px`).exec(THEME_CSS)![1])
/** Text rows on the backdrop: the top bar's middle, and the day-name row under it. */
const BAR_Y = px('margin') + px('bar-h') / 2
const DOW_Y = px('margin') + px('bar-h') + px('dow-h') / 2
/** The tray text sits in the middle of the 26 px wood gradient: its glyphs cover 30-70 % of it. */
const TRAY_TEXT_SPAN = [0.3, 0.4, 0.5, 0.6, 0.7]
/** `.tray-empty` itself (not `.strip-panel .tray-empty`, which is ink-soft on the panel): its colour and opacity. */
const TRAY_EMPTY = /(?:^|\})\s*\.tray-empty\s*\{([^}]*)\}/.exec(readStyle('tray.css'))![1]
const TRAY_EMPTY_COLOR = /(?:^|[;\s])color:\s*([^;]+)/.exec(TRAY_EMPTY)![1].trim()
const TRAY_EMPTY_ALPHA = Number(/opacity:\s*([\d.]+)/.exec(TRAY_EMPTY)?.[1] ?? 1)
const GRID_STEP_PX = 20
const GRID_BOTTOM_PX = 30

type Pair = { min: number; ratio: number }

/** Each named pair: its measured worst ratio in the theme and the threshold it must reach. */
function pairs(name: ThemeName): Record<string, Pair> {
  const t = tokensFor(name, { requireBlock: true })
  const worst = (fg: string, bgs: string[]) => Math.min(...bgs.map((bg) => contrastRatio(fg, bg)))
  const bar = backdropRow(t, name, BAR_Y)
  const dow = backdropRow(t, name, DOW_Y)
  const trayText = TRAY_TEXT_SPAN.map((s) => mix(t['wood-hi'], t['wood-lo'], s))
  const trayAll = Array.from({ length: 11 }, (_, i) => mix(t['wood-hi'], t['wood-lo'], i / 10))
  // The backdrop showing in the gaps between cells, next to the "hoy" border.
  const gaps = VIEWPORTS.flatMap((v) => {
    const points: string[] = []
    for (let y = DOW_Y; y < v.height - GRID_BOTTOM_PX; y += GRID_STEP_PX) for (let x = 0; x <= v.width; x += GRID_STEP_PX) points.push(backdropAt(t, name, x, y, v))
    return points
  })
  const text = (ratio: number): Pair => ({ min: AA_TEXT, ratio })
  const mark = (ratio: number): Pair => ({ min: NON_TEXT, ratio })
  return {
    'top bar title and buttons (--brass2)': text(worst(t.brass2, bar)),
    'top bar subtitle (--mist)': text(worst(t.mist, bar)),
    'body text (--cream) on the top bar row': text(worst(t.cream, bar)),
    'day names (--mist)': text(worst(t.mist, dow)),
    'outer focus ring (--brass2) on backdrop and tray': mark(worst(t.brass2, [...bar, ...dow, ...trayAll])),
    'tray text (--brass2)': text(worst(t.brass2, trayText)),
    'tray empty hint (its colour at its opacity)': text(
      Math.min(...trayText.map((w) => contrastRatio(overlay(resolveColor(TRAY_EMPTY_COLOR, t), w, TRAY_EMPTY_ALPHA), w))),
    ),
    ...Object.fromEntries(Object.entries(COLOR_VARS).map(([k, ref]) => [`brush ${k} on --parch`, mark(contrastRatio(resolveColor(ref, t), t.parch))])),
    'burn front char (--ember-dark) on --parch': mark(contrastRatio(t['ember-dark'], t.parch)),
    '"hoy" border (--today) on the cell or the backdrop beside it': mark(Math.max(worst(t.today, [t.parch, t.empty]), worst(t.today, gaps))),
  }
}


describe.each(ALL_THEMES)('%s theme: AA beyond the paper', (name) => {
  const measured = pairs(name)

  it.each(Object.keys(measured))('%s', (pair) => {
    const { min, ratio } = measured[pair]
    expect(ratio, `${name}: ${pair}`).toBeGreaterThanOrEqual(min)
  })
})
