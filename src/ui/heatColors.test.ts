// @ts-expect-error @types/node is not installed; vitest runs in Node so the module exists.
import { readFileSync } from 'node:fs'
import { effectiveHeat } from '../domain/heat'
import { CREAM_TEXT, GRADIENT_LIGHTEN, INK_TEXT, contrastRatio, dimColors, heatColors } from './heatColors'
import { mix } from './contrast'
import { resolveColor } from '../test-utils/tokens'
import { PRIORITY_STYLE } from './TaskBlock'

const MIN = 4.5

describe('heatColors', () => {
  it('reaches AA contrast at every heat from 0 to 1', () => {
    for (let i = 0; i <= 100; i++) {
      const { background, foreground } = heatColors(i / 100)
      expect(contrastRatio(foreground, background), `heat ${i / 100}`).toBeGreaterThanOrEqual(MIN)
    }
  })

  it('is plain parchment with ink text at heat 0', () => {
    expect(heatColors(0)).toEqual({ background: '#e2d4ad', foreground: INK_TEXT })
  })

  it('switches from ink to cream text as the cell heats up', () => {
    expect(heatColors(0.41).foreground).toBe(INK_TEXT)
    expect(heatColors(0.71).foreground).toBe(CREAM_TEXT)
  })

  it('clamps out-of-range heat', () => {
    expect(heatColors(-1)).toEqual(heatColors(0))
    expect(heatColors(5)).toEqual(heatColors(1))
  })
})

describe('heat reddened by proximity', () => {
  const lightened = (bg: string) => mix(bg, '#ffffff', GRADIENT_LIGHTEN)

  it('holds AA at both gradient stops for every load x proximity pair, this month and other months', () => {
    for (let h = 0; h <= 20; h++) {
      for (let p = 0; p <= 20; p++) {
        const base = heatColors(effectiveHeat(h / 20, p / 20))
        for (const { background, foreground } of [base, dimColors(base.background)]) {
          const label = `heat ${h / 20} proximity ${p / 20}`
          expect(contrastRatio(foreground, background), label).toBeGreaterThanOrEqual(MIN)
          expect(contrastRatio(foreground, lightened(background)), label).toBeGreaterThanOrEqual(MIN)
        }
      }
    }
  })
})

describe('contrastRatio', () => {
  it('is 21 for black on white and symmetric', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5)
  })
})

describe('priority fills', () => {
  const theme: string = readFileSync('src/styles/theme.css', 'utf8')
  const hexOf = (name: string) => new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(theme)![1]

  it.each([
    ['high', 'hi'],
    ['medium', 'md'],
    ['low', 'lo'],
  ] as const)('%s text reaches AA on its fill', (priority, variable) => {
    expect(PRIORITY_STYLE[priority].background).toBe(`var(--${variable})`)
    expect(contrastRatio(resolveColor(PRIORITY_STYLE[priority].color), hexOf(variable))).toBeGreaterThanOrEqual(MIN)
  })
})
