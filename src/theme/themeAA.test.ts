import { COLOR_VARS } from '../annotations/brush'
import { POSTIT_COLORS } from '../annotations/types'
import { toOklab } from '../domain/colorMix'
import { FOLDER_PALETTE } from '../domain/folders'
import { loadBody } from '../domain/heat'
import { readStyle } from '../test-utils/cssSource'
import { resolveColor, tokensFor } from '../test-utils/tokens'
import { baseColors } from '../ui/DayCell'
import { AA_TEXT, contrastRatio, mix, overlay, textColorOn } from '../ui/contrast'
import { GRADIENT_LIGHTEN, cellColors, dimColors, tintColor, type CellColors } from '../ui/heatColors'
import { doneStripeEdge, doneSurface } from '../ui/folderColors'
import { THEMES, themedFolderColor, type ThemeName } from './themes'

/**
 * WCAG AA per theme, on the real tokens of each theme block (`requireBlock`: a missing or misspelt block fails
 * instead of silently testing forest). Text needs 4.5:1; rings, strokes and other non-text marks 3:1.
 */
const NON_TEXT = 3
const BODIES = [0, 0.25, 0.45, 0.7, 1]
const PROXIMITIES = [0, 0.35, 0.75, 1]
const FREE_COLOURS = ['#ffffff', '#000000', '#ffff00', '#808080']
const ALL_THEMES: ThemeName[] = ['forest', 'dark', 'blue']
/** Forest predates these checks and is frozen pixel for pixel (its measured gaps are in the Task 34 report). */
const NEW_THEMES: ThemeName[] = ['dark', 'blue']
const DONE_GLASS = /^(#[0-9a-f]{6})([0-9a-f]{2})$/i
/** `.day-item` is the card colour at 80 % over the panel; `.tray-empty` is brass2 at 70 % over the tray. */
const DAY_ITEM_ALPHA = 0.8
const TRAY_EMPTY_ALPHA = 0.7
const SUN_SHARE = 0.33
/** Text on the panel gradient: the panels themselves, the soft ink lines and the form error. */
const PANEL_TEXT: [string, string][] = [
  ['base.css', '.popover'], ['base.css', '.item-form'], ['day.css', '.day-panel'], ['tray.css', '.strip-panel'],
  ['base.css', '.pop-date'], ['base.css', '.note-count'], ['day.css', '.day-empty'], ['folders.css', '.folder-fixed-name'],
  ['base.css', '.form-error'],
]

const lightened = (bg: string) => mix(bg, '#ffffff', GRADIENT_LIGHTEN)
const bothStops = ({ background }: CellColors) => [background, lightened(background)]
const ratio = (fg: string, bg: string) => contrastRatio(fg, bg)
const worst = (fg: string, bgs: string[]) => Math.min(...bgs.map((bg) => ratio(fg, bg)))
/** The `color` declared by the first rule whose selector is exactly `selector`. */
function colorOf(sheet: string, selector: string): string {
  const escaped = selector.replace(/\./g, '\\.')
  const value = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{[^}]*?(?:^|[;\\s])color:\\s*([^;}]+)`, 'm').exec(readStyle(sheet))?.[1]
  if (!value) throw new Error(`no color in ${selector} (${sheet})`)
  return value.trim()
}

/** An 8-digit (alpha) token of a theme, read from its own block (`tokensFor` only reads opaque colours). */
function alphaToken(name: ThemeName, token: string): string {
  const css = readStyle('theme.css')
  const start = css.indexOf(name === 'forest' ? ':root {' : `:root[data-theme="${name}"] {`)
  if (start < 0) throw new Error(`theme.css has no block for ${name}`)
  const value = new RegExp(`--${token}:\\s*(#[0-9a-f]{8})\\s*;`, 'i').exec(css.slice(start, css.indexOf('}', start)))?.[1]
  if (!value) throw new Error(`--${token} is not an 8-digit hex in the ${name} block`)
  return value
}

function setup(name: ThemeName) {
  const t = tokensFor(name, { requireBlock: true })
  const theme = THEMES[name]
  const tones = [...FOLDER_PALETTE.map((c) => themedFolderColor(c, theme)), theme.general]
  const panel = [t['parch-hi'], t['parch-lo'], mix(t['parch-hi'], t['parch-lo'], 0.5)]
  const glass = DONE_GLASS.exec(alphaToken(name, 'done-glass'))!
  /** Every cell this theme can paint: the sweep, the empty and finished-only days, and all of them off-month. */
  const cells: CellColors[] = []
  for (const tone of [...tones, ...FREE_COLOURS]) {
    for (const body of BODIES) for (const p of PROXIMITIES) cells.push(cellColors(tone, body, p, theme))
  }
  cells.push(baseColors(0, 0, theme.general, 0, theme), baseColors(2, 0, theme.general, 0, theme))
  cells.push(...cells.map((c) => dimColors(c.background, theme)))
  return { t, theme, tones, panel, glass, cells }
}

describe.each(ALL_THEMES)('%s theme: AA', (name) => {
  const { t, theme, tones, panel, glass, cells } = setup(name)

  it('cell text at both gradient stops over load x proximity x palette, General and free colours, this and other months', () => {
    expect(cells.length).toBe(2 * ((tones.length + FREE_COLOURS.length) * BODIES.length * PROXIMITIES.length + 2))
    for (const c of cells) expect(worst(c.foreground, bothStops(c)), JSON.stringify(c)).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('an empty day of this month (the stylesheet ink on --empty) and the parchment', () => {
    for (const bg of [t.empty, t.parch]) expect(worst(t.ink, [bg, lightened(bg)]), bg).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('more pending tasks never pull the cell back toward parchment, and nearer dates are more saturated', () => {
    const away = (hex: string) => {
      const [x, y] = [toOklab(hex), toOklab(theme.parch)]
      return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b)
    }
    const chroma = (hex: string) => Math.hypot(toOklab(hex).a, toOklab(hex).b)
    for (const tone of [...tones, ...FREE_COLOURS]) {
      for (let i = 0; i <= 20; i++) {
        let previous = -1
        for (let pending = 0; pending <= 7; pending++) {
          const d = away(cellColors(tone, loadBody(pending), i / 20, theme).background)
          expect(d, `${tone} pending ${pending} proximity ${i / 20}`).toBeGreaterThanOrEqual(previous - 1e-9)
          previous = d
        }
      }
    }
    for (const tone of tones) {
      for (const body of [0.25, 0.7, 1]) {
        expect(chroma(tintColor(tone, body, 0, theme)), `${tone} ${body}`).toBeLessThan(chroma(tintColor(tone, body, 1, theme)))
      }
    }
  })

  it('task surfaces: the folder colours, free colours and the finished surface', () => {
    for (const bg of [...tones, ...FREE_COLOURS]) expect(ratio(textColorOn(bg, theme), bg), bg).toBeGreaterThanOrEqual(AA_TEXT)
    const done = doneSurface(theme)
    expect(ratio(done.color, resolveColor(done.background, t))).toBeGreaterThanOrEqual(AA_TEXT)
    const edge = /inset 1px 0 0 (#[0-9a-f]{6})/.exec(doneStripeEdge(theme))![1]
    expect(ratio(edge, t.done)).toBeGreaterThanOrEqual(NON_TEXT)
  })

  it('panels, fields, rows, buttons and post-its', () => {
    // The text colours the stylesheets really declare on the panels (popover, form, day panel, strip panel, dialogs).
    const declared = PANEL_TEXT.map(([sheet, selector]) => resolveColor(colorOf(sheet, selector), t))
    for (const fg of [t.ink, t['ink-soft'], t.error, ...declared]) expect(worst(fg, panel), fg).toBeGreaterThanOrEqual(AA_TEXT)
    const rows = panel.map((p) => overlay(t.card, p, DAY_ITEM_ALPHA))
    expect(worst(t.ink, [t.field, t['field-hi'], t.card, ...rows])).toBeGreaterThanOrEqual(AA_TEXT)
    const doneRows = panel.map((p) => overlay(glass[1], p, parseInt(glass[2], 16) / 255))
    expect(worst(t['ink-soft'], doneRows)).toBeGreaterThanOrEqual(AA_TEXT)
    expect(ratio(t['on-ok'], t.ok)).toBeGreaterThanOrEqual(AA_TEXT)
    expect(ratio(t['on-hi'], t.hi)).toBeGreaterThanOrEqual(AA_TEXT)
    expect(worst(t['on-brass'], [t.brass, t.brass2])).toBeGreaterThanOrEqual(AA_TEXT)
    expect(worst(t.ink, POSTIT_COLORS.map((c) => t[`postit-${c}`]))).toBeGreaterThanOrEqual(AA_TEXT)
    expect(ratio(t.edge, t['field-hi'])).toBeGreaterThanOrEqual(NON_TEXT)
  })

  it('focus rings: one of the two tones (ink line, inner band) reaches 3:1 on every surface they sit on', () => {
    const surfaces = [
      ...cells.flatMap(bothStops),
      ...tones,
      ...FREE_COLOURS,
      t.done,
      t.card,
      t.field,
      ...POSTIT_COLORS.map((c) => t[`postit-${c}`]),
    ]
    for (const s of surfaces) {
      expect(Math.max(ratio(t.ink, s), ratio(t['focus-band'], s)), s).toBeGreaterThanOrEqual(NON_TEXT)
    }
  })
})

describe.each(NEW_THEMES)('%s theme: AA beyond the paper', (name) => {
  const { t } = setup(name)
  const backdrop = [t.forest, t['forest-hi'], t['forest-lo'], mix(t['forest-hi'], t.sun, SUN_SHARE)]
  const tray = [t['wood-hi'], t['wood-lo']]

  it('top bar, day names and body text on the backdrop; the outer focus ring around them', () => {
    for (const fg of [t.brass2, t.mist, t.cream]) expect(worst(fg, backdrop), fg).toBeGreaterThanOrEqual(AA_TEXT)
    expect(worst(t.brass2, [...backdrop, ...tray])).toBeGreaterThanOrEqual(NON_TEXT)
  })

  it('tray text, its empty hint and its buttons', () => {
    expect(worst(t.brass2, tray)).toBeGreaterThanOrEqual(AA_TEXT)
    for (const w of tray) expect(ratio(overlay(t.brass2, w, TRAY_EMPTY_ALPHA), w), w).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('brush colours stand out from the parchment', () => {
    for (const ref of Object.values(COLOR_VARS)) expect(ratio(resolveColor(ref, t), t.parch), ref).toBeGreaterThanOrEqual(NON_TEXT)
  })

  it('the burn ghost char, the fire front, the embers and the ash stand out from the parchment', () => {
    for (const k of ['ember-dark', 'ember', 'glow', 'ash']) expect(ratio(t[k], t.parch), k).toBeGreaterThanOrEqual(NON_TEXT)
  })

  it('the "hoy" border stands out from the cell', () => {
    for (const bg of [t.parch, t.empty]) expect(ratio(t.today, bg), bg).toBeGreaterThanOrEqual(NON_TEXT)
  })
})
