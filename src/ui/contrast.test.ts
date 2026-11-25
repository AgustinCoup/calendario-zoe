import { contrastRatio, mix, overlay } from './contrast'
import { readStyle } from '../test-utils/cssSource'
import { resolveColor as resolve, tokens } from '../test-utils/tokens'
import { DIM_TARGET, EMPTY_BG, GRADIENT_LIGHTEN, PARCHMENT, dimColors, heatColors } from './heatColors'
import { DONE_SURFACE, PRIORITY_TAG } from './priorityPalette'
import { PRIORITY_STYLE } from './TaskBlock'

const baseCss = readStyle('base.css')
const dayCss = readStyle('day.css')

const AA = 4.5
const NON_TEXT = 3
const PANEL_STOPS = [tokens['parch-hi'], tokens['parch-lo']]


const rule = (css: string, selector: string): string => {
  const escaped = selector.split('.').join('\\.')
  const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css)
  if (!match) throw new Error(`rule ${selector} not found`)
  return match[1]
}

const declared = (css: string, selector: string, property: string): string => {
  const match = new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+);?`).exec(rule(css, selector))
  if (!match) throw new Error(`${property} not found in ${selector}`)
  return match[1].trim()
}

const HEATS = [0, 0.25, 0.5, 0.75, 1]

describe('tokens', () => {
  it('parses the real theme tokens', () => {
    expect(tokens.parch).toBe(PARCHMENT)
    expect(tokens.ink).toBeDefined()
  })
})

describe('one source for each colour', () => {
  const sheets = ['base.css', 'day.css', 'tray.css', 'focus.css', 'annotations.css']
  it.each(sheets)('%s refers to theme tokens instead of repeating their hex', (name) => {
    const css = readStyle(name).toLowerCase()
    for (const [token, hex] of Object.entries(tokens)) {
      expect(css, `--${token} (${hex}) written out in ${name}`).not.toContain(hex.toLowerCase())
    }
  })

  it('the panel gradient is built from the two parchment stops', () => {
    expect(readStyle('theme.css')).toMatch(/--panel-bg:\s*linear-gradient\(165deg, var\(--parch-hi\), var\(--parch-lo\)\)/)
    expect(declared(dayCss, '.day-panel', 'background')).toBe('var(--panel-bg)')
  })

  it('keeps the TypeScript dim target in step with the forest token', () => {
    expect(DIM_TARGET).toBe(tokens['forest-hi'])
  })
})

describe('cell text contrast (AA 4.5)', () => {
  it('ink on parchment', () => {
    expect(contrastRatio(tokens.ink, tokens.parch)).toBeGreaterThanOrEqual(AA)
  })
  it('ink on the empty-day parchment', () => {
    expect(contrastRatio(tokens.ink, tokens.empty)).toBeGreaterThanOrEqual(AA)
  })
  it('text on parchment at heat 0.5', () => {
    const { background, foreground } = heatColors(0.5)
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(AA)
  })
  it('cream on heat 1', () => {
    const { background, foreground } = heatColors(1)
    expect(foreground.toLowerCase()).toBe('#fff8e6')
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(AA)
  })
  it.each(Object.entries(PRIORITY_STYLE))('%s priority text on its fill', (_name, { background, color }) => {
    expect(contrastRatio(resolve(color), resolve(background))).toBeGreaterThanOrEqual(AA)
  })
})

describe('dimmed and finished text', () => {
  it('never dims with opacity (it cannot keep AA text)', () => {
    expect(baseCss).not.toMatch(/\.task\.done\s*\{[^}]*opacity/)
    expect(baseCss).not.toMatch(/\.cell\.off\s*\{[^}]*opacity/)
  })

  it('keeps the empty-day constant in sync with the theme', () => {
    expect(EMPTY_BG).toBe(tokens.empty)
  })

  it.each(HEATS)('off-month cell text at heat %s', (heat) => {
    const base = heat === 0 ? tokens.parch : heatColors(heat).background
    const { background, foreground } = dimColors(base)
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(AA)
    expect(background).not.toBe(base)
  })

  it('off-month empty cell text', () => {
    const { background, foreground } = dimColors(tokens.empty)
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(AA)
  })

  it('finished blocks and chips: ink on the muted surface', () => {
    expect(contrastRatio(resolve(DONE_SURFACE.color), resolve(DONE_SURFACE.background))).toBeGreaterThanOrEqual(AA)
  })

  it('finished rows in the day panel', () => {
    const color = resolve(declared(dayCss, '.day-item.done', 'color'))
    const bg = /background:\s*(#[0-9a-f]{6})([0-9a-f]{2})/i.exec(rule(dayCss, '.day-item.done'))!
    const alpha = parseInt(bg[2], 16) / 255
    const panel = PANEL_STOPS
    for (const base of [panel[0], panel[1], mix(panel[0], panel[1], 0.5)]) {
      expect(contrastRatio(color, overlay(bg[1], base, alpha))).toBeGreaterThanOrEqual(AA)
    }
  })

  it('the empty-day hint in the day panel', () => {
    const color = resolve(declared(dayCss, '.day-empty', 'color'))
    for (const base of PANEL_STOPS) {
      expect(contrastRatio(color, base)).toBeGreaterThanOrEqual(AA)
    }
  })
})

describe('focus ring', () => {
  it('the ink ring reaches 3:1 on parchment and the brass ring on the hottest cell', () => {
    expect(contrastRatio(tokens.ink, tokens.parch)).toBeGreaterThanOrEqual(NON_TEXT)
    expect(contrastRatio(tokens.brass2, heatColors(1).background)).toBeGreaterThanOrEqual(NON_TEXT)
  })
})

describe('the cell gradient', () => {
  const CELL_HEATS = [0, 0.5, 0.6, 0.7, 1]
  const percent = Number(/color-mix\(in srgb, var\(--bgc\), #fff (\d+)%\)/.exec(rule(baseCss, '.cell'))?.[1])

  it('uses the lightening the colour code assumes', () => {
    expect(percent / 100).toBe(GRADIENT_LIGHTEN)
  })

  const lightest = (base: string) => mix(base, '#ffffff', percent / 100)
  const colorsAt = (heat: number, isOffMonth: boolean) => {
    const base = heat === 0 ? { background: tokens.parch, foreground: tokens.ink } : heatColors(heat)
    return isOffMonth ? dimColors(base.background) : base
  }

  it.each(CELL_HEATS)('this-month text at heat %s holds AA at both gradient stops', (heat) => {
    const { background, foreground } = colorsAt(heat, false)
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(AA)
    expect(contrastRatio(foreground, lightest(background))).toBeGreaterThanOrEqual(AA)
  })

  it.each(CELL_HEATS)('other-month text at heat %s holds AA at both gradient stops', (heat) => {
    const { background, foreground } = colorsAt(heat, true)
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(AA)
    expect(contrastRatio(foreground, lightest(background))).toBeGreaterThanOrEqual(AA)
  })

  it('empty cells (this and other month) hold AA at both stops', () => {
    for (const { background, foreground } of [{ background: tokens.empty, foreground: tokens.ink }, dimColors(tokens.empty)]) {
      expect(contrastRatio(foreground, lightest(background))).toBeGreaterThanOrEqual(AA)
    }
  })
})

describe('finished block stripes', () => {
  it.each(Object.entries(PRIORITY_TAG))('%s stripe or its ink edge stands out from the surface (3:1)', (_p, { background }) => {
    const surface = resolve(DONE_SURFACE.background)
    const stripeOrEdge = Math.max(contrastRatio(resolve(background), surface), contrastRatio(resolve(DONE_SURFACE.color), surface))
    expect(stripeOrEdge).toBeGreaterThanOrEqual(NON_TEXT)
  })
})
