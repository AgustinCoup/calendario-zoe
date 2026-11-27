import { isScrollingInside } from './innerScroll'

function scroller(over: { scrollHeight: number; clientHeight: number; scrollTop: number }) {
  const boundary = document.createElement('div')
  const box = document.createElement('div')
  box.className = 'week-scroll'
  const child = document.createElement('span')
  box.append(child)
  boundary.append(box)
  for (const [k, v] of Object.entries(over)) Object.defineProperty(box, k, { value: v, configurable: true })
  return { boundary, child }
}
const wheel = (target: Element, deltaY: number) => ({ target, deltaY }) as unknown as WheelEvent

describe('isScrollingInside', () => {
  it('is true while a scrolling cell can still move in the wheel direction', () => {
    const { boundary, child } = scroller({ scrollHeight: 500, clientHeight: 100, scrollTop: 0 })
    expect(isScrollingInside(wheel(child, 100), boundary)).toBe(true)
    expect(isScrollingInside(wheel(child, -100), boundary)).toBe(false)
  })

  it('is false at the end of the cell, so the gesture can step', () => {
    const { boundary, child } = scroller({ scrollHeight: 500, clientHeight: 100, scrollTop: 400 })
    expect(isScrollingInside(wheel(child, 100), boundary)).toBe(false)
    expect(isScrollingInside(wheel(child, -100), boundary)).toBe(true)
  })

  it('is false when the cell does not overflow or the target is elsewhere', () => {
    const { boundary, child } = scroller({ scrollHeight: 100, clientHeight: 100, scrollTop: 0 })
    expect(isScrollingInside(wheel(child, 100), boundary)).toBe(false)
    expect(isScrollingInside(wheel(boundary, 100), boundary)).toBe(false)
  })
})
