import { findStrokeIdsAlong } from './eraser'

const WORST_CASE_BOUND_MS = 50 // measured under 8 ms; generous for coverage runs (budget ~16 ms per move)
import { makeStroke } from './fixtures'

const SIZE = { w: 1000, h: 500 }
/** A point is a zero-length swipe. */
const findStrokeIdsAt = (strokes: Parameters<typeof findStrokeIdsAlong>[0], p: { x: number; y: number }, size: typeof SIZE) =>
  findStrokeIdsAlong(strokes, p, p, size)
const line = (id: string, y: number) =>
  makeStroke(id, 0, { points: [{ x: 0.1, y }, { x: 0.9, y }] })

describe('findStrokeIdsAt', () => {
  it('finds strokes whose polyline passes under the point', () => {
    const strokes = [line('a', 0.5), line('b', 0.9)]
    expect(findStrokeIdsAt(strokes, { x: 0.5, y: 0.5 }, SIZE)).toEqual(['a'])
  })

  it('misses a stroke that is clearly away', () => {
    expect(findStrokeIdsAt([line('a', 0.5)], { x: 0.5, y: 0.7 }, SIZE)).toEqual([])
  })

  it('hits a dot (single point) and not the empty space around it', () => {
    const dot = makeStroke('d', 0, { points: [{ x: 0.3, y: 0.3 }] })
    expect(findStrokeIdsAt([dot], { x: 0.3, y: 0.3 }, SIZE)).toEqual(['d'])
    expect(findStrokeIdsAt([dot], { x: 0.6, y: 0.6 }, SIZE)).toEqual([])
  })

  it('returns every stroke under the point', () => {
    expect(findStrokeIdsAt([line('a', 0.5), line('b', 0.5)], { x: 0.5, y: 0.5 }, SIZE)).toEqual(['a', 'b'])
  })

  it('rejects 500 strokes of 5 000 points by bounding box quickly (best case)', () => {
    const points = Array.from({ length: 5000 }, (_, i) => ({ x: (i % 1000) / 1000, y: 0.1 + (i % 2) * 0.0001 }))
    const strokes = Array.from({ length: 500 }, (_, i) => makeStroke(`s${i}`, 0, { points }))
    findStrokeIdsAt(strokes, { x: 0.5, y: 0.9 }, SIZE) // first pass computes and caches the boxes
    const start = performance.now()
    findStrokeIdsAt(strokes, { x: 0.5, y: 0.9 }, SIZE) // bbox prefilter rejects all
    expect(performance.now() - start).toBeLessThan(100)
  })
})

describe('findStrokeIdsAlong', () => {
  const vertical = makeStroke('v', 0, { points: [{ x: 0.5, y: 0.2 }, { x: 0.5, y: 0.8 }] })

  it('finds a stroke crossed by a jump much larger than the reach', () => {
    expect(findStrokeIdsAlong([vertical], { x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }, SIZE)).toEqual(['v'])
  })

  it('does not find a stroke the jump passes beside', () => {
    expect(findStrokeIdsAlong([vertical], { x: 0.2, y: 0.9 }, { x: 0.8, y: 0.9 }, SIZE)).toEqual([])
    expect(findStrokeIdsAlong([vertical], { x: 0.2, y: 0.5 }, { x: 0.45, y: 0.5 }, SIZE)).toEqual([])
  })

  it('finds a single-point stroke the jump goes across', () => {
    const dot = makeStroke('d', 0, { points: [{ x: 0.5, y: 0.5 }] })
    expect(findStrokeIdsAlong([dot], { x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }, SIZE)).toEqual(['d'])
    expect(findStrokeIdsAlong([dot], { x: 0.2, y: 0.6 }, { x: 0.8, y: 0.6 }, SIZE)).toEqual([])
  })

  it('handles the worst case (pointer inside every box, off every line) within a generous bound', () => {
    const points = Array.from({ length: 5000 }, (_, i) => ({ x: (i % 1000) / 1000, y: i < 2500 ? 0.1 : 0.9 }))
    const strokes = Array.from({ length: 500 }, (_, i) => makeStroke(`w${i}`, 0, { points }))
    findStrokeIdsAlong(strokes, { x: 0.7, y: 0.5 }, { x: 0.7, y: 0.5 }, SIZE) // warm the boxes
    const start = performance.now()
    expect(findStrokeIdsAlong(strokes, { x: 0.7, y: 0.5 }, { x: 0.71, y: 0.5 }, SIZE)).toEqual([])
    expect(performance.now() - start).toBeLessThan(WORST_CASE_BOUND_MS)
  })
})
