import { makePostIt } from './fixtures'
import {
  clampPostIt, dragPostIt, pointerDeltaToNormalized, resizePostIt,
  POSTIT_MAX_SIZE, POSTIT_MIN_SIZE,
} from './postItGeometry'

const SQUARE = { w: 1000, h: 1000 }
const WIDE = { w: 1000, h: 500 }

describe('clampPostIt', () => {
  it('leaves a post-it that already fits untouched', () => {
    const p = makePostIt('a', { x: 0.2, y: 0.3, w: 0.2, h: 0.15 })
    expect(clampPostIt(p)).toEqual(p)
  })

  it('pulls a post-it dragged past the right and bottom edges back inside', () => {
    const p = clampPostIt(makePostIt('a', { x: 0.95, y: 0.9, w: 0.2, h: 0.2 }))
    expect(p.x).toBeCloseTo(0.8)
    expect(p.y).toBeCloseTo(0.8)
  })

  it('pulls a post-it dragged past the left and top edges back to 0', () => {
    const p = clampPostIt(makePostIt('a', { x: -0.3, y: -2 }))
    expect([p.x, p.y]).toEqual([0, 0])
  })

  it('applies the minimum and maximum sizes', () => {
    expect(POSTIT_MIN_SIZE).toBe(0.08)
    expect(POSTIT_MAX_SIZE).toBe(0.6)
    const small = clampPostIt(makePostIt('a', { w: 0.01, h: 0.02 }))
    expect([small.w, small.h]).toEqual([0.08, 0.08])
    const big = clampPostIt(makePostIt('a', { x: 0, y: 0, w: 1, h: 0.9 }))
    expect([big.w, big.h]).toEqual([0.6, 0.6])
  })

  it('keeps x + w and y + h within 1 after the size limits', () => {
    const p = clampPostIt(makePostIt('a', { x: 0.9, y: 0.9, w: 0.9, h: 0.9 }))
    expect(p.x + p.w).toBeLessThanOrEqual(1 + 1e-9)
    expect(p.y + p.h).toBeLessThanOrEqual(1 + 1e-9)
    expect([p.w, p.h]).toEqual([0.6, 0.6])
  })

  it('does not mutate its input and keeps the other fields', () => {
    const p = makePostIt('a', { x: 2, text: 'hola', color: 'clay' })
    const copy = { ...p }
    const out = clampPostIt(p)
    expect(p).toEqual(copy)
    expect(out).not.toBe(p)
    expect(out).toMatchObject({ id: 'a', text: 'hola', color: 'clay' })
  })
})

describe('pointerDeltaToNormalized', () => {
  it('divides x by the width and y by the height separately', () => {
    expect(pointerDeltaToNormalized(100, 100, WIDE)).toEqual({ dx: 0.1, dy: 0.2 })
  })

  it('returns no movement for a zero-size layer', () => {
    expect(pointerDeltaToNormalized(50, 50, { w: 0, h: 0 })).toEqual({ dx: 0, dy: 0 })
    expect(pointerDeltaToNormalized(50, 50, { w: 0, h: 400 })).toEqual({ dx: 0, dy: 0 })
  })
})

describe('dragPostIt', () => {
  const origin = makePostIt('a', { x: 0.2, y: 0.3, w: 0.2, h: 0.2 })

  it('moves by the pointer delta in layer pixels', () => {
    const p = dragPostIt(origin, 100, 50, SQUARE)
    expect(p.x).toBeCloseTo(0.3)
    expect(p.y).toBeCloseTo(0.35)
  })

  it('converts a non-square layer with width for x and height for y', () => {
    const p = dragPostIt(origin, 100, 100, WIDE)
    expect(p.x).toBeCloseTo(0.3)
    expect(p.y).toBeCloseTo(0.5)
  })

  it('stops at the layer edges', () => {
    const p = dragPostIt(origin, 5000, -5000, SQUARE)
    expect(p.x).toBeCloseTo(0.8)
    expect(p.y).toBe(0)
  })

  it('does not move on a zero-size layer', () => {
    expect(dragPostIt(origin, 40, 40, { w: 0, h: 0 })).toEqual(origin)
  })
})

describe('resizePostIt', () => {
  const origin = makePostIt('a', { x: 0.2, y: 0.3, w: 0.2, h: 0.2 })

  it('grows from the bottom-right corner keeping the top-left fixed', () => {
    const p = resizePostIt(origin, 100, 100, SQUARE)
    expect([p.x, p.y]).toEqual([0.2, 0.3])
    expect(p.w).toBeCloseTo(0.3)
    expect(p.h).toBeCloseTo(0.3)
  })

  it('converts a non-square layer with width for w and height for h', () => {
    const p = resizePostIt(origin, 100, 100, WIDE)
    expect(p.w).toBeCloseTo(0.3)
    expect(p.h).toBeCloseTo(0.4)
  })

  it('respects the minimum and maximum sizes', () => {
    const small = resizePostIt(origin, -900, -900, SQUARE)
    expect([small.w, small.h]).toEqual([0.08, 0.08])
    const big = resizePostIt(origin, 900, 900, SQUARE)
    expect([big.w, big.h]).toEqual([0.6, 0.6])
  })

  it('shrinks instead of sliding when the corner reaches the layer edge', () => {
    const edge = makePostIt('a', { x: 0.7, y: 0.75, w: 0.2, h: 0.2 })
    const p = resizePostIt(edge, 900, 900, SQUARE)
    expect([p.x, p.y]).toEqual([0.7, 0.75])
    expect(p.w).toBeCloseTo(0.3)
    expect(p.h).toBeCloseTo(0.25)
  })

  it('does not resize on a zero-size layer', () => {
    expect(resizePostIt(origin, 40, 40, { w: 0, h: 0 })).toEqual(origin)
  })
})
