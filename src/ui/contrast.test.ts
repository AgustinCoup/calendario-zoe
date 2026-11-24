import { contrastRatio, mix, overlay } from './contrast'
import { readStyle } from './cssSource'
import { EMPTY_BG, dimColors, heatColors } from './heatColors'
import { DONE_SURFACE } from './priorityPalette'
import { PRIORITY_STYLE } from './TaskBlock'

const baseCss = readStyle('base.css')
const dayCss = readStyle('day.css')
const themeCss = readStyle('theme.css')

const AA = 4.5
const NON_TEXT = 3
const HEXES = /#[0-9a-f]{6}\b/gi

const tokens = Object.fromEntries(
  [...themeCss.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]),
) as Record<string, string>

const resolve = (value: string): string => {
  const ref = /^var\(--([\w-]+)\)$/.exec(value)
  return ref ? tokens[ref[1]] : value
}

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
    expect(tokens.parch).toBe('#e2d4ad')
    expect(tokens.ink).toBeDefined()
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
    expect(contrastRatio(DONE_SURFACE.color, DONE_SURFACE.background)).toBeGreaterThanOrEqual(AA)
  })

  it('finished rows in the day panel', () => {
    const color = declared(dayCss, '.day-item.done', 'color')
    const bg = /background:\s*(#[0-9a-f]{6})([0-9a-f]{2})/i.exec(rule(dayCss, '.day-item.done'))!
    const alpha = parseInt(bg[2], 16) / 255
    const panel = declared(dayCss, '.day-panel', 'background').match(HEXES)!
    for (const base of [panel[0], panel[1], mix(panel[0], panel[1], 0.5)]) {
      expect(contrastRatio(color, overlay(bg[1], base, alpha))).toBeGreaterThanOrEqual(AA)
    }
  })

  it('the empty-day hint in the day panel', () => {
    const color = declared(dayCss, '.day-empty', 'color')
    for (const base of declared(dayCss, '.day-panel', 'background').match(HEXES)!) {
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
