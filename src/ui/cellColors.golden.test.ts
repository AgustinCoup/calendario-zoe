import golden from './cellColors.golden.json'
import { THEMES } from '../theme/themes'
import { cellColors, dimColors } from './heatColors'

/** The golden file was captured from the pre-theme colour code: routing colours through themes must not move a pixel. */
describe('cell colours over the old sweep', () => {
  const entries = Object.entries(golden as unknown as Record<string, [string, string, { background: string; foreground: string }]>)

  it('covers the whole sweep', () => {
    expect(entries.length).toBe(14 * 7 * 5)
  })

  it.each([undefined, THEMES.forest])('are identical (theme %#)', (theme) => {
    for (const [key, [background, foreground, dim]] of entries) {
      const [tone, body, proximity] = key.split('|')
      const c = cellColors(tone, Number(body), Number(proximity), theme)
      expect([key, c.background, c.foreground, dimColors(c.background, theme)]).toEqual([key, background, foreground, dim])
    }
  })
})
