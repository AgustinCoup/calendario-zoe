import { countFitting, fitFromBottoms } from './useFitCount'

describe('countFitting', () => {
  it('counts blocks whose bottom is within the available height', () => {
    expect(countFitting([20, 40, 60], 45)).toBe(2)
  })
  it('includes a block that fits exactly', () => {
    expect(countFitting([20, 40, 60], 40)).toBe(2)
    expect(countFitting([20, 40, 60], 39)).toBe(1)
  })
  it('returns 0 when nothing fits (zero height too)', () => {
    expect(countFitting([20, 40], 10)).toBe(0)
    expect(countFitting([20, 40], 0)).toBe(0)
  })
  it('handles many items', () => {
    const bottoms = Array.from({ length: 50 }, (_, i) => (i + 1) * 43)
    expect(countFitting(bottoms, 100)).toBe(2)
  })
})

describe('fitFromBottoms', () => {
  const noted = [43, 86, 129, 172]
  it('keeps room for the "+N más" row when not everything fits', () => {
    // 100px list (button already reserved): 2 blocks of 43px fit, the other two are hidden.
    expect(fitFromBottoms(noted, 100, 21)).toBe(2)
  })
  it('shows everything when all fit once the button is not needed', () => {
    expect(fitFromBottoms(noted, 160, 21)).toBe(4)
  })
  it('shows none when not even the first fits', () => {
    expect(fitFromBottoms(noted, 30, 21)).toBe(0)
  })
  it('returns 0 for an empty list', () => {
    expect(fitFromBottoms([], 100, 21)).toBe(0)
  })
})
