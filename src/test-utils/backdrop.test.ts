import { mix } from '../ui/contrast'
import { BACKDROP, VIEWPORTS, alphaToken, appBackdropCss, backdropAt, backdropRow } from './backdrop'
import { tokensFor } from './tokens'

const GREY = '#808080'
const pct = (share: number) => Math.round(share * 100)
const flat = { ...tokensFor('forest'), 'forest-hi': GREY, 'forest-lo': GREY, 'forest-mid': GREY, sun: GREY }

describe('the backdrop model', () => {
  it('is exactly the .app background (same layers, same order) and vignette written in base.css, with nothing else painting', () => {
    const { app, before } = appBackdropCss()
    const { sun, mid, vignette, angleDeg } = BACKDROP
    // Top layer first, as in CSS: the sun, the forest-mid glow, then the gradient.
    expect(app.background).toBe(
      [
        `radial-gradient(ellipse ${pct(sun.rx)}% ${pct(sun.ry)}% at ${pct(sun.cx)}% ${pct(sun.cy)}%, color-mix(in srgb, var(--sun) ${pct(sun.share)}%, transparent) 0%, transparent ${pct(sun.end)}%)`,
        `radial-gradient(ellipse ${pct(mid.rx)}% ${pct(mid.ry)}% at ${pct(mid.cx)}% ${pct(mid.cy)}%, var(--forest-mid) 0%, transparent ${pct(mid.end)}%)`,
        `linear-gradient(${angleDeg}deg, var(--forest-hi), var(--forest-lo))`,
      ].join(', '),
    )
    expect(before.background).toBe(`radial-gradient(ellipse at center, transparent ${pct(vignette.start)}%, var(--shade-6) 100%)`)
    for (const decls of [app, before]) {
      const painting = Object.keys(decls).filter((p) => /^(background-|opacity$|filter$|mix-blend-mode$|backdrop-filter$)/.test(p))
      expect(painting).toEqual([])
    }
  })

  it('is the plain gradient midpoint at the centre (no sun, glow or vignette reach it)', () => {
    const t = tokensFor('forest')
    for (const v of VIEWPORTS) expect(backdropAt(t, 'forest', v.width / 2, v.height / 2, v)).toBe(mix(t['forest-hi'], t['forest-lo'], 0.5))
  })

  it('darkens a corner by the full --shade-6 alpha, and the centre not at all', () => {
    const v = VIEWPORTS[0]
    expect(backdropAt(flat, 'forest', 0, 0, v)).toBe(mix(GREY, '#000000', 0.4))
    expect(backdropAt(flat, 'forest', v.width / 2, v.height / 2, v)).toBe(GREY)
  })

  it('samples a whole row in every viewport', () => {
    expect(backdropRow(flat, 'forest', 10, 8).length).toBe(VIEWPORTS.reduce((n, v) => n + Math.floor(v.width / 8) + 1, 0))
  })
})

describe('alphaToken', () => {
  it('reads 4- and 8-digit hex tokens from a theme block', () => {
    expect(alphaToken('forest', 'shade-6')).toEqual({ hex: '#000000', alpha: 0x66 / 255 })
    expect(alphaToken('forest', 'done-glass')).toEqual({ hex: '#e8dcb8', alpha: 0xaa / 255 })
    expect(alphaToken('dark', 'done-glass').hex).toBe('#4a4339')
  })
  it('throws for an opaque or missing token', () => {
    expect(() => alphaToken('forest', 'parch')).toThrow(/parch/)
    expect(() => alphaToken('forest', 'nope')).toThrow(/nope/)
  })
})
