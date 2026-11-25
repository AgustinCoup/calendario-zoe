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

  it('does not turn muddy: complementary colours keep the average lightness', () => {
    const pairs: Array<[string, string]> = [['#9a3329', '#8fc19a'], ['#d9a23c', '#35629a'], ['#6b4a8c', '#d6c45a']]
    for (const [x, y] of pairs) {
      const lightness = toOklab(blendTone([x, y])).L
      const mean = (toOklab(x).L + toOklab(y).L) / 2
      expect(Math.abs(lightness - mean)).toBeLessThan(0.02)
    }
  })

  it('weighs every colour equally', () => {
    const lab = toOklab(blendTone(['#000000', '#ffffff']))
    expect(lab.L).toBeGreaterThan(0.4)
    expect(lab.L).toBeLessThan(0.6)
  })
})
