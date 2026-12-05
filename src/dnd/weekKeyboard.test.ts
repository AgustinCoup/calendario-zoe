import type { TimeCursor } from './timeDrop'
import { createWeekKeyboardGetter } from './weekKeyboard'

const RANGE = { startMin: 360, endMin: 1440 }
const SIZE = 100
const cellRect = (col: number) => ({ left: col * SIZE, top: 0, width: SIZE, height: 1000 })

// Three consecutive days, 2026-12-02 .. 2026-12-04, in columns 0..2.
const DAYS = ['2026-12-02', '2026-12-03', '2026-12-04']
const dropData = { current: { week: RANGE, stepMin: 15 } as { week: { startMin: number; endMin: number }; stepMin: number } }
const containers = new Map(DAYS.map((d) => [`day:${d}`, { id: `day:${d}`, data: dropData }]))
const key = (code: string, shiftKey = false) => ({ code, shiftKey, preventDefault: vi.fn() }) as unknown as KeyboardEvent

const argsFor = (data: object | undefined, at = { x: 150, y: 400 }) =>
  ({
    context: {
      active: data ? { id: 'grid-drag:a', data: { current: data } } : null,
      collisionRect: { left: 100, top: 350, width: 100, height: 100 },
      droppableRects: new Map(DAYS.map((d, i) => [`day:${d}`, cellRect(i)])),
      droppableContainers: { get: (id: string) => containers.get(id), getEnabled: () => [...containers.values()] },
    },
    currentCoordinates: at,
  }) as never

const lifted = { itemId: 'a', title: 'A', date: '2026-12-03', start: '10:00' }
const setup = (cursor: TimeCursor | null = null) => {
  const ref = { current: cursor }
  return { ref, getter: createWeekKeyboardGetter(ref) }
}

describe('createWeekKeyboardGetter', () => {
  it('down moves the cursor 15 minutes and parks the preview a little lower', () => {
    const { ref, getter } = setup()
    const event = key('ArrowDown')
    const next = getter(event, argsFor(lifted)) as { x: number; y: number }
    expect(ref.current).toEqual({ date: '2026-12-03', minutes: 615 })
    expect(event.preventDefault).toHaveBeenCalled()
    // y = 1000 * (0.15 + 0.7 * 615 / 1440) = 448.96, and the item centre was already at y 400.
    expect(next.y).toBeCloseTo(448.96, 1)
  })

  it('every step changes the coordinates, so the move is always announced', () => {
    const { getter } = setup()
    const a = getter(key('ArrowDown'), argsFor(lifted)) as { y: number }
    const b = getter(key('ArrowDown'), argsFor(lifted)) as { y: number }
    expect(b.y).not.toBe(a.y)
  })

  it('Shift moves an hour', () => {
    const { ref, getter } = setup()
    getter(key('ArrowDown', true), argsFor(lifted))
    expect(ref.current).toEqual({ date: '2026-12-03', minutes: 660 })
  })

  it('left and right change the day and keep the hour', () => {
    const { ref, getter } = setup()
    const next = getter(key('ArrowRight'), argsFor(lifted)) as { x: number }
    expect(ref.current).toEqual({ date: '2026-12-04', minutes: 600 })
    expect(next.x).toBeCloseTo(250)
  })

  it('crossing the end of the day enters the next one at 06:00', () => {
    const { ref, getter } = setup({ date: '2026-12-03', minutes: 1425 })
    getter(key('ArrowDown'), argsFor(lifted))
    expect(ref.current).toEqual({ date: '2026-12-04', minutes: 360 })
  })

  it('stays put at the edge of the visible days', () => {
    const { ref, getter } = setup({ date: '2026-12-04', minutes: 600 })
    expect(getter(key('ArrowRight'), argsFor(lifted))).toBeUndefined()
    expect(ref.current).toEqual({ date: '2026-12-04', minutes: 600 })
  })

  it('an untimed task starts from the all-day row', () => {
    const { ref, getter } = setup()
    getter(key('ArrowLeft'), argsFor({ itemId: 'a', title: 'A', date: '2026-12-03' }))
    expect(ref.current).toEqual({ date: '2026-12-02', minutes: null })
  })

  it('other keys are left to the default handler', () => {
    const { getter } = setup()
    const event = key('KeyX')
    expect(getter(event, argsFor(lifted))).toBeUndefined()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it('a task that is not on a visible week cell keeps the neighbour jumps', () => {
    const { ref, getter } = setup()
    const next = getter(key('ArrowRight'), argsFor({ itemId: 'a', title: 'A', date: null })) as { x: number }
    expect(ref.current).toBeNull()
    // The neighbour jump goes to the next cell centre to the right of the item (150 -> 250).
    expect(next.x).toBeGreaterThan(150)
  })
})

describe('createWeekKeyboardGetter uses the step and the range the week cell carries', () => {
  afterEach(() => {
    dropData.current = { week: RANGE, stepMin: 15 }
  })

  it('one week: 5 minutes, and an off-grid 10:07 first aligns (up 10:05, down 10:10)', () => {
    dropData.current = { week: RANGE, stepMin: 5 }
    const offGrid = { ...lifted, start: '10:07' }
    const up = setup()
    up.getter(key('ArrowUp'), argsFor(offGrid))
    expect(up.ref.current).toEqual({ date: '2026-12-03', minutes: 605 })
    const down = setup()
    down.getter(key('ArrowDown'), argsFor(offGrid))
    expect(down.ref.current).toEqual({ date: '2026-12-03', minutes: 610 })
    down.getter(key('ArrowDown'), argsFor(offGrid))
    expect(down.ref.current).toEqual({ date: '2026-12-03', minutes: 615 })
  })

  it('three weeks: an hour per arrow', () => {
    dropData.current = { week: RANGE, stepMin: 60 }
    const { ref, getter } = setup()
    getter(key('ArrowDown'), argsFor(lifted))
    expect(ref.current).toEqual({ date: '2026-12-03', minutes: 660 })
  })

  it('three weeks: 23:30 up aligns to 23:00 and right keeps 23:30 (the last step of the range is not skipped)', () => {
    dropData.current = { week: RANGE, stepMin: 60 }
    const up = setup({ date: '2026-12-03', minutes: 1410 })
    up.getter(key('ArrowUp'), argsFor(lifted))
    expect(up.ref.current).toEqual({ date: '2026-12-03', minutes: 1380 })
    const right = setup({ date: '2026-12-03', minutes: 1410 })
    right.getter(key('ArrowRight'), argsFor(lifted))
    expect(right.ref.current).toEqual({ date: '2026-12-04', minutes: 1410 })
  })

  it('reads the range live: a range widened during the drag (Fit) lets the cursor reach the new hours', () => {
    dropData.current = { week: { startMin: 540, endMin: 900 }, stepMin: 60 }
    const { ref, getter } = setup({ date: '2026-12-03', minutes: 540 })
    getter(key('ArrowUp'), argsFor(lifted))
    expect(ref.current).toEqual({ date: '2026-12-02', minutes: 840 })
    dropData.current = { week: { startMin: 360, endMin: 1440 }, stepMin: 60 }
    ref.current = { date: '2026-12-03', minutes: 540 }
    getter(key('ArrowUp'), argsFor(lifted))
    expect(ref.current).toEqual({ date: '2026-12-03', minutes: 480 })
  })
})

describe('createWeekKeyboardGetter only serves drags lifted from a week block', () => {
  const withId = (id: string, panel = false) => {
    const a = argsFor(lifted) as unknown as { context: Record<string, unknown> }
    const all = [...containers.values(), ...(panel ? [{ id: 'panel:day', data: { current: undefined } }] : [])]
    a.context.active = { id, data: { current: lifted } }
    a.context.droppableContainers = { get: (k: string) => containers.get(k), getEnabled: () => all }
    return a as never
  }

  it.each(['day-drag:a', 'tray-drag:a'])('%s keeps the neighbour jumps and leaves the cursor alone', (id) => {
    const { ref, getter } = setup()
    getter(key('ArrowDown'), withId(id))
    expect(ref.current).toBeNull()
  })

  it('with the day panel open even a grid drag keeps the neighbour jumps', () => {
    const { ref, getter } = setup()
    getter(key('ArrowDown'), withId('grid-drag:a', true))
    expect(ref.current).toBeNull()
  })

  it('a grid block drag uses the cursor', () => {
    const { ref, getter } = setup()
    getter(key('ArrowDown'), withId('grid-drag:a'))
    expect(ref.current).not.toBeNull()
  })
})
