import { loadBody } from './heat'

describe('loadBody', () => {
  it('is 0 for no pending tasks and 1 from six on', () => {
    expect(loadBody(0)).toBe(0)
    expect(loadBody(6)).toBe(1)
    expect(loadBody(40)).toBe(1)
  })
  it('gives the documented anchors', () => {
    expect(loadBody(1)).toBeCloseTo(0.25)
    expect(loadBody(2)).toBeCloseTo(0.45)
    expect(loadBody(4)).toBeCloseTo(0.7)
  })
  it('is monotone and stays within 0..1', () => {
    let previous = -1
    for (let n = 0; n <= 10; n += 0.5) {
      const value = loadBody(n)
      expect(value).toBeGreaterThanOrEqual(previous)
      expect(value).toBeLessThanOrEqual(1)
      previous = value
    }
  })
  it('treats a negative count as 0', () => expect(loadBody(-3)).toBe(0))
})
