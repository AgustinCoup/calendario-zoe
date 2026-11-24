import { renderHook } from '@testing-library/react'
import { countFitting, fitFromBottoms, useFitCount } from './useFitCount'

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

describe('useFitCount with hidden, zero-size and tiny containers', () => {
  const ITEM_HEIGHT = 20
  const MORE_HEIGHT = 16

  /** A body shaped like DayCell's, with stubbed geometry: list height `listHeight`, `rects` client rects. */
  function makeBody(opts: { listHeight: number; rects: number; items: number }): HTMLElement {
    const body = document.createElement('div')
    const list = document.createElement('div')
    list.setAttribute('data-fit-list', '')
    Object.defineProperty(list, 'clientHeight', { value: opts.listHeight })
    list.getBoundingClientRect = () => ({ top: 0, bottom: opts.listHeight, height: opts.listHeight }) as DOMRect
    for (let i = 0; i < opts.items; i++) {
      const child = document.createElement('div')
      child.getBoundingClientRect = () => ({ bottom: (i + 1) * ITEM_HEIGHT }) as DOMRect
      list.appendChild(child)
    }
    const more = document.createElement('button')
    more.setAttribute('data-fit-more', '')
    more.getBoundingClientRect = () => ({ height: MORE_HEIGHT }) as DOMRect
    body.append(list, more)
    body.getClientRects = () => (opts.rects > 0 ? ([{}] as unknown as DOMRectList) : ([] as unknown as DOMRectList))
    return body
  }

  const run = (body: HTMLElement, items: number) =>
    renderHook(() => useFitCount({ current: body }, items, 'sig')).result.current

  it('a hidden container (no client rects) shows everything and is not stuck measuring', () => {
    const result = run(makeBody({ listHeight: 0, rects: 0, items: 3 }), 3)
    expect(result).toEqual({ fit: 3, fullNotes: false, measuring: false })
  })

  it('a laid-out container with zero height shows no blocks and leaves the "+N más" row', () => {
    const result = run(makeBody({ listHeight: 0, rects: 1, items: 3 }), 3)
    expect(result.measuring).toBe(false)
    expect(result.fit).toBe(0)
  })

  it('a very small cell shows only the blocks that fit', () => {
    const result = run(makeBody({ listHeight: 25, rects: 1, items: 4 }), 4)
    expect(result.fit).toBe(1)
    expect(result.measuring).toBe(false)
  })

  it('a roomy cell shows all blocks with full notes', () => {
    const result = run(makeBody({ listHeight: 200, rects: 1, items: 4 }), 4)
    expect(result).toEqual({ fit: 4, fullNotes: true, measuring: false })
  })
})
