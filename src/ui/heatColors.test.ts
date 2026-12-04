import { FOLDER_PALETTE } from '../domain/folders'
import { toOklab } from '../domain/colorMix'
import { GRADIENT_LIGHTEN, INK_TEXT, PARCHMENT, cellColors, contrastRatio, dimColors, tintColor } from './heatColors'
import { loadBody } from '../domain/heat'
import { mix } from './contrast'
import { THEMES } from '../theme/themes'

const MIN = 4.5
const EXTREMES = ['#000000', '#ffffff', '#ffff00', '#0000ff']
const TONES = [...FOLDER_PALETTE, ...EXTREMES]
const STEPS = Array.from({ length: 11 }, (_, i) => i / 10)
const lightened = (bg: string) => mix(bg, '#ffffff', GRADIENT_LIGHTEN)

const chroma = (hex: string) => {
  const { a, b } = toOklab(hex)
  return Math.hypot(a, b)
}
const awayFromParchment = (hex: string) => {
  const [x, y] = [toOklab(hex), toOklab(PARCHMENT)]
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b)
}

describe('cellColors', () => {
  it('is plain parchment with ink text when there is no body', () => {
    for (const p of STEPS) expect(cellColors('#4d6e3a', 0, p)).toEqual({ background: PARCHMENT, foreground: INK_TEXT })
  })

  it('with full body and proximity the cell is the tone itself (when AA allows)', () => {
    expect(cellColors('#d9a23c', 1, 1).background).toBe('#d9a23c')
  })

  it('moves further from parchment as the body grows, for every tone and proximity', () => {
    for (const tone of TONES) {
      for (const p of [0, 0.35, 1]) {
        let previous = -1
        for (const body of STEPS) {
          const away = awayFromParchment(tintColor(tone, body, p))
          expect(away, `${tone} body ${body} proximity ${p}`).toBeGreaterThanOrEqual(previous - 1e-9)
          previous = away
        }
      }
    }
  })

  it('never looks lighter-toward-parchment with more pending tasks, on the FINAL colour (after the AA adjustment)', () => {
    const PROXIMITIES = Array.from({ length: 21 }, (_, i) => i / 20)
    for (const tone of TONES) {
      for (const p of PROXIMITIES) {
        let previous = -1
        for (let pending = 0; pending <= 7; pending++) {
          const away = awayFromParchment(cellColors(tone, loadBody(pending), p).background)
          expect(away, `${tone} pending ${pending} proximity ${p}`).toBeGreaterThanOrEqual(previous - 1e-9)
          previous = away
        }
      }
    }
  })

  it('has more chroma as the date gets closer, for the same tone and body', () => {
    for (const tone of FOLDER_PALETTE) {
      for (const body of [0.25, 0.7, 1]) {
        const far = chroma(tintColor(tone, body, 0))
        const mid = chroma(tintColor(tone, body, 0.5))
        const near = chroma(tintColor(tone, body, 1))
        expect(far, `${tone} body ${body}`).toBeLessThan(near)
        expect(mid).toBeGreaterThanOrEqual(far)
        expect(near).toBeGreaterThanOrEqual(mid)
      }
    }
  })

  it('clamps out-of-range inputs', () => {
    expect(cellColors('#4d6e3a', -1, -1)).toEqual(cellColors('#4d6e3a', 0, 0))
    expect(cellColors('#4d6e3a', 5, 5)).toEqual(cellColors('#4d6e3a', 1, 1))
  })

  it('holds AA at both gradient stops for body x proximity x (palette + extremes), this month and other months', () => {
    for (const tone of TONES) {
      for (const body of STEPS) {
        for (const p of STEPS) {
          const base = cellColors(tone, body, p)
          for (const { background, foreground } of [base, dimColors(base.background)]) {
            const label = `${tone} body ${body} proximity ${p}`
            expect(contrastRatio(foreground, background), label).toBeGreaterThanOrEqual(MIN)
            expect(contrastRatio(foreground, lightened(background)), label).toBeGreaterThanOrEqual(MIN)
          }
        }
      }
    }
  })
})

describe('the AA nudge goes away from the theme parchment', () => {
  // A mid grey where neither text colour reaches AA on the lightened stop: the background has to move.
  const MID_GREY = '#6f6f6f'
  const lum = (hex: string) => contrastRatio(hex, '#000000')

  it('darker with cream text on a light parchment (forest)', () => {
    const { background, foreground } = cellColors(MID_GREY, 1, 1, THEMES.forest)
    expect(foreground).toBe(THEMES.forest.creamText)
    expect(lum(background)).toBeLessThan(lum(MID_GREY))
  })

  it('lighter with ink text on a dark parchment (dark theme), so more load never sinks back into the charcoal', () => {
    const { background, foreground } = cellColors(MID_GREY, 1, 1, THEMES.dark)
    expect(foreground).toBe(THEMES.dark.inkText)
    expect(lum(background)).toBeGreaterThan(lum(MID_GREY))
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(MIN)
    expect(contrastRatio(foreground, lightened(background))).toBeGreaterThanOrEqual(MIN)
  })
})

describe('dimColors', () => {
  it('fades the background toward the forest and keeps AA text', () => {
    const base = cellColors('#4d6e3a', 0.7, 1).background
    const dim = dimColors(base)
    expect(dim.background).not.toBe(base)
    expect(contrastRatio(dim.foreground, dim.background)).toBeGreaterThanOrEqual(MIN)
  })
})

describe('contrastRatio', () => {
  it('is 21 for black on white and symmetric', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5)
  })
})
