import { jumpToNeighbourTarget, pickNeighbour } from './keyboardCoordinates'
import type { TargetRect } from './keyboardCoordinates'

const SIZE = 100
const at = (id: string, col: number, row: number): TargetRect => ({ id, left: col * SIZE, top: row * SIZE, width: SIZE, height: SIZE })

// A 3x3 board of 100px cells; the item sits in the middle one (top half of it).
const board = [0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => at(`c${col}${row}`, col, row)))
const from = { x: 150, y: 120 }
const center = (col: number, row: number) => ({ x: col * SIZE + SIZE / 2, y: row * SIZE + SIZE / 2 })

describe('pickNeighbour', () => {
  test.each([
    ['ArrowRight', center(2, 1)],
    ['ArrowLeft', center(0, 1)],
    ['ArrowDown', center(1, 2)],
    ['ArrowUp', center(1, 0)],
  ] as const)('%s jumps to the adjacent target, skipping the cell the item sits in', (dir, expected) => {
    expect(pickNeighbour(dir, from, board)).toEqual(expected)
  })

  test('the first press from the top half of a cell never picks that same cell', () => {
    const own = at('own', 0, 0)
    const next = at('next', 1, 0)
    expect(pickNeighbour('ArrowRight', { x: 50, y: 20 }, [own, next])).toEqual(center(1, 0))
  })

  test('with nothing in that direction it stays put', () => {
    expect(pickNeighbour('ArrowRight', { x: 250, y: 250 }, board)).toBeNull()
    expect(pickNeighbour('ArrowUp', { x: 50, y: 50 }, board)).toBeNull()
  })

  test('the nearest target wins over a farther one in the same direction', () => {
    const near = at('near', 1, 0)
    const far = at('far', 3, 0)
    expect(pickNeighbour('ArrowRight', { x: 50, y: 50 }, [far, near])).toEqual(center(1, 0))
  })

  test('ties resolve to the smaller id whatever the input order', () => {
    const below = { id: 'b', left: 0, top: 200, width: 100, height: 100 }
    const above = { id: 'a', left: 200, top: 200, width: 100, height: 100 }
    const origin = { x: 150, y: 50 }
    // Both centres are equally far below the origin point.
    expect(pickNeighbour('ArrowDown', origin, [below, above])).toEqual(pickNeighbour('ArrowDown', origin, [above, below]))
    expect(pickNeighbour('ArrowDown', origin, [below, above])).toEqual({ x: 250, y: 250 })
  })
})

describe('jumpToNeighbourTarget', () => {
  const rect = (left: number, top: number) => ({ left, top, width: SIZE, height: SIZE })
  const key = (code: string) => ({ code, preventDefault: vi.fn() }) as unknown as KeyboardEvent
  const args = (collisionRect: object | null, rects: Record<string, object>, ids = Object.keys(rects)) =>
    ({
      context: {
        collisionRect,
        droppableRects: new Map(Object.entries(rects)),
        droppableContainers: { getEnabled: () => ids.map((id) => ({ id })) },
      },
      currentCoordinates: { x: 1000, y: 1000 },
    }) as never

  test('an arrow moves the drag by the distance to the neighbour centre', () => {
    const event = key('ArrowRight')
    const next = jumpToNeighbourTarget(event, args(rect(0, 0), { 'day:a': rect(0, 0), 'day:b': rect(100, 0) }))
    expect(next).toEqual({ x: 1100, y: 1000 })
    expect(event.preventDefault).toHaveBeenCalled()
  })

  test('a container without a measured rect is ignored', () => {
    const context = args(rect(0, 0), { 'day:b': rect(100, 0) }, ['day:ghost', 'day:b'])
    expect(jumpToNeighbourTarget(key('ArrowRight'), context)).toEqual({ x: 1100, y: 1000 })
  })

  test('with nowhere to go in that direction it returns nothing, but still claims the key', () => {
    const event = key('ArrowLeft')
    expect(jumpToNeighbourTarget(event, args(rect(0, 0), { 'day:a': rect(0, 0) }))).toBeUndefined()
    expect(event.preventDefault).toHaveBeenCalled()
  })

  test('other keys, or a drag that is not measured yet, are left to the default handler', () => {
    const event = key('KeyX')
    expect(jumpToNeighbourTarget(event, args(rect(0, 0), {}))).toBeUndefined()
    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(jumpToNeighbourTarget(key('ArrowDown'), args(null, {}))).toBeUndefined()
  })
})

describe('pickNeighbour with a slightly off-centre item', () => {
  test('a cell in the column the item sits in is not "ahead" when it is only a pixel or two sideways', () => {
    // The hovered-task shift leaves the lifted block a couple of px left of its column's centre.
    const above = at('above', 1, 1)
    const right = at('right', 6, 2)
    expect(pickNeighbour('ArrowRight', { x: 149, y: 250 }, [above, right])).toEqual(center(6, 2))
  })
})
