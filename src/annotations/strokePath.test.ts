import { strokeToPath, toNormalized } from './strokePath'

const RECT = { left: 100, top: 50, width: 400, height: 200 } as DOMRect

describe('toNormalized', () => {
  it('maps the centre of the rect to 0.5, 0.5', () => {
    expect(toNormalized(300, 150, RECT)).toEqual({ x: 0.5, y: 0.5 })
  })

  it('stays inside [0, 1] when the pointer leaves the rect', () => {
    expect(toNormalized(-900, 9999, RECT)).toEqual({ x: 0, y: 1 })
    expect(toNormalized(9999, -900, RECT)).toEqual({ x: 1, y: 0 })
  })

  it('does not produce NaN for a zero-size rect or a non-finite coordinate', () => {
    const empty = { left: 0, top: 0, width: 0, height: 0 } as DOMRect
    expect(toNormalized(10, 10, empty)).toEqual({ x: 0, y: 0 })
    expect(toNormalized(Number.NaN, Infinity, RECT)).toEqual({ x: 0, y: 1 })
  })
})

describe('strokeToPath', () => {
  const size = { w: 400, h: 200 }

  it('returns an empty string for no points', () => {
    expect(strokeToPath([], size)).toBe('')
  })

  it('draws a single point as a zero-length segment (a dot with round caps)', () => {
    expect(strokeToPath([{ x: 0.5, y: 0.5 }], size)).toBe('M200 100L200 100')
  })

  it('joins two points with a straight segment', () => {
    expect(strokeToPath([{ x: 0, y: 0 }, { x: 1, y: 1 }], size)).toBe('M0 0L400 200')
  })

  it('smooths three or more points with quadratic curves ending on midpoints and the last point', () => {
    const d = strokeToPath([{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 0.5, y: 0.5 }], size)
    expect(d).toBe('M0 0Q200 0 200 100')
  })

  it('never emits NaN', () => {
    expect(strokeToPath([{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }, { x: 0.9, y: 0.9 }], { w: 0, h: 0 })).not.toContain('NaN')
  })

  it('converts 2 000 points in under 50 ms', () => {
    const points = Array.from({ length: 2000 }, (_, i) => ({ x: (i % 100) / 100, y: ((i * 7) % 100) / 100 }))
    const start = performance.now()
    const d = strokeToPath(points, size)
    expect(performance.now() - start).toBeLessThan(50)
    expect(d.startsWith('M')).toBe(true)
  })
})
