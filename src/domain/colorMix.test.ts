import { FOLDER_PALETTE } from './folders'
import { PARCHMENT, blendTone, fromOklab, toOklab } from './colorMix'

describe('OKLab round trip', () => {
  it.each([...FOLDER_PALETTE, '#000000', '#ffffff', '#ffff00', '#0000ff', '#808080', '#c2b28e'])('keeps %s exactly', (hex) => {
    expect(fromOklab(toOklab(hex))).toBe(hex)
  })
})

describe('blendTone', () => {
  it('is parchment with no colours', () => expect(blendTone([])).toBe(PARCHMENT))

  it('returns a single colour (or the same colour repeated) exactly', () => {
    for (const hex of FOLDER_PALETTE) expect(blendTone([hex])).toBe(hex)
    expect(blendTone(['#27706e', '#27706e', '#27706e'])).toBe('#27706e')
  })

  it('does not depend on the order', () => {
    const [a, b, c] = ['#9a3329', '#4d6e3a', '#35629a']
    const expected = blendTone([a, b, c])
    for (const order of [[a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]) expect(blendTone(order)).toBe(expected)
  })

  // Pinned OKLab results (Ottosson matrices). An sRGB-channel average gives other values for every row,
  // e.g. black + white -> #808080 (L 0.60), red + green -> #808000.
  it.each([
    [['#000000', '#ffffff'], '#636363'],
    [['#9a3329', '#8fc19a'], '#a07e61'],
    [['#d9a23c', '#35629a'], '#89867c'],
    [['#6b4a8c', '#d6c45a'], '#9d8880'],
    [['#ff0000', '#00ff00'], '#d0a800'],
    [['#9a3329', '#4d6e3a', '#35629a'], '#685d59'],
  ])('blends %j into the OKLab average %s', (colors, expected) => {
    expect(blendTone(colors)).toBe(expected)
  })

  it('averages lightness and chroma of the pairs the OKLab way (not the sRGB way)', () => {
    // [pair, expected L, expected chroma] from the OKLab mean of the pair.
    const cases: Array<[[string, string], number, number]> = [
      [['#000000', '#ffffff'], 0.4997, 0],
      [['#9a3329', '#8fc19a'], 0.6184, 0.0591],
      [['#d9a23c', '#35629a'], 0.6197, 0.0151],
      [['#ff0000', '#00ff00'], 0.7462, 0.1526],
    ]
    for (const [pair, lightness, chroma] of cases) {
      const lab = toOklab(blendTone(pair))
      expect(lab.L).toBeCloseTo(lightness, 3)
      expect(Math.hypot(lab.a, lab.b)).toBeCloseTo(chroma, 3)
    }
  })
})
