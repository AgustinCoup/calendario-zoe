import { growFromRect, insetOf } from './growFromRect'

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect

test('reveals exactly the part of the panel covered by the cell', () => {
  const target = rect(200, 100, 560, 600)
  const origin = rect(300, 150, 150, 100)
  expect(insetOf(origin, target)).toBe('inset(50px 310px 450px 100px)')
})

test('grows to the full panel', () => {
  const { from, to } = growFromRect(rect(300, 150, 150, 100), rect(200, 100, 560, 600))
  expect(from).toBe('inset(50px 310px 450px 100px)')
  expect(to).toBe('inset(0px 0px 0px 0px)')
})

test('a cell that sticks out of the panel is clamped to its edges', () => {
  expect(insetOf(rect(100, 50, 800, 900), rect(200, 100, 560, 600))).toBe('inset(0px 0px 0px 0px)')
})
