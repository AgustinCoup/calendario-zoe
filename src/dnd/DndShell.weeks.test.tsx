import { act, render, screen } from '@testing-library/react'
import type { DndContextProps } from '@dnd-kit/core'
import { useContext } from 'react'
import type { Item } from '../domain/types'
import { DndShell, handleDragEnd } from './DndShell'
import { DragPreview } from './DragPreview'
import { readStyle } from '../test-utils/cssSource'
import { buildElasticScale, scaleAt } from '../ui/weeks/elasticScale'
import { WeekDragContext } from './WeekDragContext'

let captured: DndContextProps
vi.mock('@dnd-kit/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@dnd-kit/core')>()),
  DndContext: (props: DndContextProps) => {
    captured = props
    return <>{props.children}</>
  },
}))

const RANGE = { startMin: 360, endMin: 1440 }
const item: Item = { id: 'a', title: 'Tarea', date: '2026-12-03', start: '09:00', durationMin: 45, folderId: 'general', done: false, createdAt: 1 }
const rectOf = (top: number, height: number) => ({ top, height, left: 0, right: 0, bottom: top + height, width: 0, x: 0, y: top, toJSON: () => ({}) })

const weekOver = (date: string) => ({ id: `day:${date}`, data: { current: { week: RANGE } } })
const eventOf = (over: object | null, extra: object = {}, data: object = { itemId: 'a', title: 'Tarea', date: item.date, start: item.start }) =>
  ({ active: { id: 'grid-drag:a', data: { current: data }, rect: { current: { initial: { top: 300 } } } }, over, ...extra }) as never
const pointerAt = (clientY: number) => new MouseEvent('pointerdown', { clientY })

const Probe = () => {
  const { target, durationMin, onResize } = useContext(WeekDragContext)
  return (
    <div>
      <output data-testid="target">{target ? `${target.date} ${target.start}` : 'none'}</output>
      <output data-testid="duration">{durationMin}</output>
      <button onClick={() => onResize('a', 30)}>resize</button>
    </div>
  )
}

const setup = (items: Item[] = [item]) => {
  const dispatch = vi.fn()
  render(
    <DndShell items={items} dispatch={dispatch}>
      <Probe />
      <div role="gridcell" data-date="2026-12-04">
        <div className="day-timeline" />
      </div>
    </DndShell>,
  )
  return { dispatch }
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const rects: Record<string, ReturnType<typeof rectOf>> = { 'day-timeline': rectOf(100, 1080) }
    return (rects[[...this.classList][0]] ?? rectOf(0, 0)) as DOMRect
  })
})
afterEach(() => vi.restoreAllMocks())

describe('handleDragEnd over a week cell', () => {
  it('a pointer drop schedules the day and the hour under the block top', () => {
    const dispatch = vi.fn()
    // block top: initial 300 + 130 = 430 -> minute 360 + (430 - 100) = 690 = 11:30
    const event = eventOf(weekOver('2026-12-04'), { activatorEvent: pointerAt(320), delta: { x: 0, y: 130 } })
    render(<div role="gridcell" data-date="2026-12-04"><div className="day-timeline" /></div>)
    expect(handleDragEnd(event, [item], dispatch)).toEqual({ type: 'scheduleItem', id: 'a', date: '2026-12-04', start: '11:30' })
    expect(dispatch).toHaveBeenCalledOnce()
  })

  it('a pointer drop on an elastic row lands on the hour drawn under the block top (the drawn 14:00 line: 14:00)', () => {
    const dispatch = vi.fn()
    const crowd: Item[] = Array.from({ length: 12 }, (_, i) => ({ ...item, id: `t${i}`, start: `${String(8 + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`, durationMin: 5 }))
    const scale = buildElasticScale(crowd, RANGE, 1080)
    const line = 100 + scaleAt(scale, 14 * 60) * 1080
    const over = { id: 'day:2026-12-04', data: { current: { week: RANGE, scale, stepMin: 15 } } }
    render(<div role="gridcell" data-date="2026-12-04"><div className="day-timeline" /></div>)
    const event = eventOf(over, { activatorEvent: pointerAt(320), delta: { x: 0, y: line - 300 } })
    expect(handleDragEnd(event, [item], dispatch)).toEqual({ type: 'scheduleItem', id: 'a', date: '2026-12-04', start: '14:00' })
  })

  it('a keyboard drop follows the cursor', () => {
    const dispatch = vi.fn()
    const event = eventOf(weekOver('2026-12-03'), { activatorEvent: new KeyboardEvent('keydown') })
    expect(handleDragEnd(event, [item], dispatch, { date: '2026-12-05', minutes: 1425 })).toEqual({
      type: 'scheduleItem', id: 'a', date: '2026-12-05', start: '23:45',
    })
  })

  it('dropping where the task already is dispatches nothing', () => {
    const dispatch = vi.fn()
    const event = eventOf(weekOver('2026-12-03'), { activatorEvent: new KeyboardEvent('keydown') })
    expect(handleDragEnd(event, [item], dispatch, { date: '2026-12-03', minutes: 540 })).toBeNull()
    expect(dispatch).not.toHaveBeenCalled()
  })
})

describe('DndShell in the weeks', () => {
  it('tracks the target while dragging and clears it when the drag ends', () => {
    setup()
    const move = eventOf(weekOver('2026-12-04'), { activatorEvent: pointerAt(320), delta: { x: 0, y: 130 } })
    act(() => captured.onDragStart?.(eventOf(null)))
    act(() => captured.onDragMove?.(move))
    expect(screen.getByTestId('target')).toHaveTextContent('2026-12-04 11:30')
    expect(screen.getByTestId('duration')).toHaveTextContent('45')
    act(() => captured.onDragOver?.(eventOf(null)))
    expect(screen.getByTestId('target')).toHaveTextContent('none')
    act(() => captured.onDragMove?.(move))
    act(() => captured.onDragCancel?.({} as never))
    expect(screen.getByTestId('target')).toHaveTextContent('none')
  })

  it('a pointer drop on a week cell dispatches the schedule', () => {
    const { dispatch } = setup()
    act(() => captured.onDragStart?.(eventOf(null)))
    act(() => captured.onDragEnd?.(eventOf(weekOver('2026-12-04'), { activatorEvent: pointerAt(320), delta: { x: 0, y: 130 } })))
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'scheduleItem', id: 'a', date: '2026-12-04', start: '11:30' })
    expect(screen.getByTestId('target')).toHaveTextContent('none')
  })

  it('measures the dragged block when the drag begins, so a range that widens under it (Fit) does not move the drop', () => {
    const { dispatch } = setup()
    const block = document.createElement('div')
    block.className = 'task'
    block.dataset.itemId = 'a'
    document.querySelector('.day-timeline')!.append(block)
    let blockTop = 250
    const measure = vi.mocked(Element.prototype.getBoundingClientRect)
    const base = measure.getMockImplementation()!
    measure.mockImplementation(function (this: Element) {
      return this === block ? (rectOf(blockTop, 28) as DOMRect) : base.call(this)
    })
    act(() => captured.onDragStart?.(eventOf(null, { activatorEvent: pointerAt(320) })))
    blockTop = 700
    // 250 + 130 = 380 -> minute 360 + 280 = 10:45; the block's new place (700) must not count.
    act(() => captured.onDragEnd?.(eventOf(weekOver('2026-12-04'), { activatorEvent: pointerAt(320), delta: { x: 0, y: 130 } })))
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'scheduleItem', id: 'a', date: '2026-12-04', start: '10:45' })
  })

  it('the resize callback saves the new duration', () => {
    const { dispatch } = setup()
    act(() => screen.getByText('resize').click())
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'scheduleItem', id: 'a', date: '2026-12-03', start: '09:00', durationMin: 30 })
  })

  it('a keyboard drag follows its cursor and the collision picks that day whatever the geometry', () => {
    setup()
    const getter = (captured.sensors as unknown as { options: { coordinateGetter: (e: KeyboardEvent, a: never) => unknown } }[])[1].options.coordinateGetter
    const containers = new Map(
      ['2026-12-03', '2026-12-04'].map((d) => [`day:${d}`, { id: `day:${d}`, data: { current: { week: RANGE } } }]),
    )
    const rect = (col: number) => ({ left: col * 100, top: 0, width: 100, height: 1000 })
    const args = {
      context: {
        active: { id: 'grid-drag:a', data: { current: { itemId: 'a', title: 'Tarea', date: '2026-12-03', start: '09:00' } } },
        collisionRect: { left: 0, top: 400, width: 100, height: 50 },
        droppableRects: new Map([['day:2026-12-03', rect(0)], ['day:2026-12-04', rect(1)]]),
        droppableContainers: { get: (id: string) => containers.get(id), getEnabled: () => [...containers.values()] },
      },
      currentCoordinates: { x: 0, y: 0 },
    } as never
    act(() => captured.onDragStart?.(eventOf(null)))
    act(() => {
      getter(new KeyboardEvent('keydown', { code: 'ArrowRight' }), args)
    })
    const hits = captured.collisionDetection?.({
      droppableContainers: [...containers.values()],
      pointerCoordinates: null,
      collisionRect: { left: 0, top: 0, width: 100, height: 50 },
      droppableRects: new Map(),
      active: {},
    } as never)
    expect(hits?.map((h) => h.id)).toEqual(['day:2026-12-04'])
    const { dispatch } = { dispatch: vi.fn() }
    expect(handleDragEnd(eventOf(weekOver('2026-12-03'), { activatorEvent: new KeyboardEvent('keydown') }), [item], dispatch, { date: '2026-12-04', minutes: 540 })).toMatchObject({ date: '2026-12-04', start: '09:00' })
  })
})

describe('DragPreview target does not resize the overlay', () => {
  // A keyboard drag measures the overlay for its collisions: if the label made it wider or taller, the rect would
  // change between the announcement and the drop (seen as a drop on the neighbour tab). The label hangs below it.
  const rule = (selector: string) => {
    const start = readStyle('base.css').indexOf(selector + ' {')
    return start < 0 ? '' : readStyle('base.css').slice(start, readStyle('base.css').indexOf('}', start))
  }

  it('the label is out of the flow and the preview has no size of its own for it', () => {
    expect(rule('.drag-target')).toMatch(/position:\s*absolute/)
    expect(rule('.drag-preview.with-target')).not.toMatch(/width|height/)
  })
})

describe('DragPreview target', () => {
  it('shows the day and the hour when the drag is over a week cell', () => {
    render(<DragPreview item={item} target={{ date: '2026-12-03', start: '10:15' }} />)
    expect(screen.getByTestId('drag-preview')).toHaveTextContent('jueves 3 de diciembre, 10:15')
  })

  it('shows nothing extra without a target', () => {
    render(<DragPreview item={item} />)
    expect(screen.getByTestId('drag-preview')).not.toHaveTextContent('diciembre')
  })
})
