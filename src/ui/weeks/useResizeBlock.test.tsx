import { fireEvent, render, screen } from '@testing-library/react'
import type { Item } from '../../domain/types'
import { TIMELINE_RANGES } from './timelineLayout'
import { useResizeBlock } from './useResizeBlock'

const DAY = TIMELINE_RANGES.day
const mk = (o: Partial<Item> = {}): Item => ({
  id: 'a', title: 'A', date: '2026-11-24', folderId: 'general', done: false, createdAt: 1, start: '10:00', durationMin: 60, ...o,
})

interface ProbeProps {
  item: Item
  onResize: (id: string, d: number) => void
  onParentDown?: () => void
  onParentClick?: () => void
  isDragging?: boolean
  /** The view's drag step: 5 (one week), 15 (two weeks) or 60 (three weeks). */
  stepMin?: number
}

function Probe({ item, onResize, onParentDown, onParentClick, isDragging = false, stepMin = 15 }: ProbeProps) {
  const resize = useResizeBlock(item, DAY, onResize, stepMin)
  return (
    <div className="day-timeline" data-testid="timeline">
      <button data-testid="block" onKeyDown={(e) => resize.handleKey(e, isDragging)} onBlur={resize.cancel} onPointerDown={onParentDown} onClick={onParentClick}>
        {resize.durationMin ?? 'idle'}
        <span data-testid="handle" {...resize.handle} />
      </button>
      <p data-testid="status">{resize.status}</p>
    </div>
  )
}

// 1080 px for 18 h: one pixel per minute, top at 100.
const mockTimeline = () =>
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const isTimeline = this.classList.contains('day-timeline')
    return { top: isTimeline ? 100 : 0, height: isTimeline ? 1080 : 0, left: 0, right: 0, bottom: 0, width: 0, x: 0, y: 0, toJSON: () => ({}) }
  })

const setup = (item = mk(), extra: Partial<ProbeProps> = {}) => {
  const onResize = vi.fn()
  render(<Probe item={item} onResize={onResize} {...extra} />)
  return { onResize, block: screen.getByTestId('block') }
}
const press = (el: HTMLElement, key: string) => fireEvent.keyDown(el, { key })

afterEach(() => vi.restoreAllMocks())

describe('keyboard resize (R)', () => {
  it('R starts, arrows change by one step of the view (15 minutes in two weeks), Enter accepts', () => {
    const { onResize, block } = setup()
    press(block, 'r')
    expect(block).toHaveTextContent('60')
    press(block, 'ArrowDown')
    press(block, 'ArrowDown')
    press(block, 'ArrowUp')
    expect(block).toHaveTextContent('75')
    expect(screen.getByTestId('status')).toHaveTextContent('1 h 15 min')
    press(block, 'Enter')
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 75)
    expect(block).toHaveTextContent('idle')
  })

  it('Escape cancels without committing', () => {
    const { onResize, block } = setup()
    press(block, 'R')
    press(block, 'ArrowDown')
    press(block, 'Escape')
    expect(onResize).not.toHaveBeenCalled()
    expect(block).toHaveTextContent('idle')
  })

  it('never ends before the first grid point 5 minutes after the start (15 min in two weeks, 5 in one)', () => {
    const { onResize, block } = setup(mk({ durationMin: 15 }))
    press(block, 'r')
    press(block, 'ArrowUp')
    expect(block).toHaveTextContent('15')
    press(block, 'Enter')
    expect(onResize).not.toHaveBeenCalled()
  })

  it('never yields less than 5 minutes in one week', () => {
    const { onResize, block } = setup(mk({ durationMin: 10 }), { stepMin: 5 })
    press(block, 'r')
    press(block, 'ArrowUp')
    press(block, 'ArrowUp')
    expect(block).toHaveTextContent('5')
    press(block, 'Enter')
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 5)
  })

  it.each([
    [5, '65', '5 min'],
    [60, '120', '1 h'],
  ])('with a %i-minute view step the arrows move the end that much', (stepMin, after, phrase) => {
    const { block } = setup(mk(), { stepMin })
    press(block, 'r')
    press(block, 'ArrowDown')
    expect(block).toHaveTextContent(after)
    expect(screen.getByTestId('status')).toHaveTextContent(`Flechas arriba y abajo cambian ${phrase}`)
  })

  it('never ends after 24:00', () => {
    const { onResize, block } = setup(mk({ start: '23:00' }))
    press(block, 'r')
    press(block, 'ArrowDown')
    expect(block).toHaveTextContent('60')
    press(block, 'Enter')
    expect(onResize).not.toHaveBeenCalled()
  })

  it('uses the default hour for a task without a duration', () => {
    const { block } = setup(mk({ durationMin: undefined }))
    press(block, 'r')
    expect(block).toHaveTextContent('60')
  })

  it('ignores other keys when idle and R with a modifier', () => {
    const { block } = setup()
    expect(fireEvent.keyDown(block, { key: 'ArrowDown' })).toBe(true)
    fireEvent.keyDown(block, { key: 'r', ctrlKey: true })
    expect(block).toHaveTextContent('idle')
  })

  it('does nothing for an untimed task', () => {
    const { block } = setup(mk({ start: undefined, durationMin: undefined }))
    press(block, 'r')
    expect(block).toHaveTextContent('idle')
  })

  it('keeps Enter and Escape from reaching other handlers while resizing, and cancels on blur', () => {
    const { onResize, block } = setup()
    press(block, 'r')
    expect(fireEvent.keyDown(block, { key: 'Enter' })).toBe(false)
    press(block, 'r')
    expect(fireEvent.keyDown(block, { key: 'Escape' })).toBe(false)
    press(block, 'r')
    fireEvent.blur(block)
    expect(block).toHaveTextContent('idle')
    expect(onResize).not.toHaveBeenCalled()
  })
})

describe('resize mode keeps its keys to itself', () => {
  it.each(['1', '2', '3', '4', 'n', 'N', 'a', 'ArrowLeft', 'm'])('claims and stops %s while resizing (no view switch, no form)', (key) => {
    const { onResize, block } = setup()
    press(block, 'r')
    const outside = vi.fn()
    document.addEventListener('keydown', outside)
    const notPrevented = fireEvent.keyDown(block, { key })
    document.removeEventListener('keydown', outside)
    expect(outside).not.toHaveBeenCalled()
    expect(notPrevented).toBe(false)
    expect(block).toHaveTextContent('60')
    expect(onResize).not.toHaveBeenCalled()
  })

  it('leaves Tab alone (focus may leave, which cancels)', () => {
    const { block } = setup()
    press(block, 'r')
    expect(fireEvent.keyDown(block, { key: 'Tab' })).toBe(true)
  })

  it('ignores R while a keyboard drag is active (the drag keeps its arrows)', () => {
    const { block } = setup(mk(), { isDragging: true })
    const outside = vi.fn()
    document.addEventListener('keydown', outside)
    expect(fireEvent.keyDown(block, { key: 'r' })).toBe(true)
    document.removeEventListener('keydown', outside)
    expect(outside).toHaveBeenCalled()
    expect(block).toHaveTextContent('idle')
  })
})

describe('pointer resize (bottom handle)', () => {
  // 10:00 + 60 min ends at 11:00 = minute 660 = pixel 400 (one pixel per minute, timeline top at 100).
  const PRESS = 400
  const press = () => {
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: PRESS, pointerId: 1 })
    return handle
  }
  const dragTo = (to: number) => {
    const handle = press()
    fireEvent.pointerMove(handle, { clientY: to, pointerId: 1 })
    return handle
  }

  it('changes the duration by how far the pointer moved, the end snapped to the 15-minute grid in two weeks', () => {
    mockTimeline()
    const { onResize, block } = setup()
    const handle = dragTo(PRESS + 35)
    expect(block).toHaveTextContent('90')
    fireEvent.pointerUp(handle, { clientY: PRESS + 35, pointerId: 1 })
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 90)
  })

  it('clamps to the first grid point 5 minutes after the start and to the end of the day', () => {
    mockTimeline()
    const { onResize, block } = setup()
    const handle = dragTo(0)
    expect(block).toHaveTextContent('15')
    fireEvent.pointerMove(handle, { clientY: 99999, pointerId: 1 })
    expect(block).toHaveTextContent('840')
    fireEvent.pointerUp(handle, { clientY: 99999, pointerId: 1 })
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 840)
  })

  it('a click without movement (or a tiny wobble) changes nothing, wherever on the handle it lands', () => {
    mockTimeline()
    const { onResize, block } = setup(mk({ durationMin: 15 }))
    const handle = press()
    fireEvent.pointerUp(handle, { clientY: PRESS, pointerId: 1 })
    expect(onResize).not.toHaveBeenCalled()
    fireEvent.pointerDown(handle, { clientY: PRESS - 5, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: PRESS - 3, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: PRESS - 3, pointerId: 1 })
    expect(onResize).not.toHaveBeenCalled()
    expect(block).toHaveTextContent('idle')
  })

  it.each([
    [5, 95],
    [60, 120],
  ])('with a %i-minute step the end lands on that grid (%i min)', (stepMin, expected) => {
    mockTimeline()
    const { onResize } = setup(mk(), { stepMin })
    const handle = dragTo(PRESS + 36)
    fireEvent.pointerUp(handle, { clientY: PRESS + 36, pointerId: 1 })
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', expected)
  })

  it('a click without movement does not touch an off-grid stored duration', () => {
    mockTimeline()
    const { onResize } = setup(mk({ durationMin: 83 }))
    const handle = press()
    fireEvent.pointerUp(handle, { clientY: PRESS, pointerId: 1 })
    expect(onResize).not.toHaveBeenCalled()
  })

  it('an unchanged duration is not committed, and a cancelled gesture restores it', () => {
    mockTimeline()
    const { onResize, block } = setup()
    const handle = dragTo(PRESS + 20)
    fireEvent.pointerMove(handle, { clientY: PRESS, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: PRESS, pointerId: 1 })
    expect(onResize).not.toHaveBeenCalled()
    dragTo(PRESS + 100)
    fireEvent.pointerCancel(handle, { pointerId: 1 })
    expect(block).toHaveTextContent('idle')
    expect(onResize).not.toHaveBeenCalled()
  })

  it('moves are ignored when no press started the gesture', () => {
    mockTimeline()
    const { block } = setup()
    fireEvent.pointerMove(screen.getByTestId('handle'), { clientY: 500, pointerId: 1 })
    expect(block).toHaveTextContent('idle')
  })

  it('swallows the press and the click so no drag starts and the popover does not open', () => {
    const onParentDown = vi.fn()
    const onParentClick = vi.fn()
    setup(mk(), { onParentDown, onParentClick })
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { pointerId: 1 })
    fireEvent.click(handle)
    expect(onParentDown).not.toHaveBeenCalled()
    expect(onParentClick).not.toHaveBeenCalled()
  })
})

describe('off-grid starts and durations (Review Focus 1)', () => {
  it.each([5, 15, 60])('R then Enter on a stored 10:07 / 37 min task changes nothing (step %i)', (stepMin) => {
    const { onResize, block } = setup(mk({ start: '10:07', durationMin: 37 }), { stepMin })
    press(block, 'r')
    expect(block).toHaveTextContent('37')
    press(block, 'Enter')
    expect(onResize).not.toHaveBeenCalled()
  })

  it('the first arrow aligns the end (10:44) to the grid in that direction, then moves a whole step', () => {
    const down = setup(mk({ start: '10:07', durationMin: 37 }), { stepMin: 5 })
    press(down.block, 'r')
    press(down.block, 'ArrowDown')
    expect(down.block).toHaveTextContent('38')
    press(down.block, 'ArrowDown')
    expect(down.block).toHaveTextContent('43')
    press(down.block, 'Enter')
    expect(down.onResize).toHaveBeenCalledExactlyOnceWith('a', 43)
  })

  it('up from 10:44 in one week ends at 10:40 (33 min)', () => {
    const { block } = setup(mk({ start: '10:07', durationMin: 37 }), { stepMin: 5 })
    press(block, 'r')
    press(block, 'ArrowUp')
    expect(block).toHaveTextContent('33')
  })

  it('pointer resize of a 10:07 task ends on the clock grid (11:30 in two weeks: 83 min)', () => {
    mockTimeline()
    const { onResize } = setup(mk({ start: '10:07', durationMin: 60 }))
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: 400, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: 430, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: 430, pointerId: 1 })
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 83)
  })

  it('in three weeks a 10:37 task stretched ends at 11:00, never 11:37', () => {
    mockTimeline()
    const { onResize } = setup(mk({ start: '10:37', durationMin: 30 }), { stepMin: 60 })
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: 400, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: 405, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: 405, pointerId: 1 })
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 23)
  })

  it('a 22:07 task stretched past 24:00 ends at 24:00 (113 min)', () => {
    mockTimeline()
    const { onResize } = setup(mk({ start: '22:07', durationMin: 60 }))
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: 400, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: 9999, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: 9999, pointerId: 1 })
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 113)
  })

  it('R on a 22:07 task in three weeks goes to 24:00 and no further', () => {
    const { block } = setup(mk({ start: '22:07', durationMin: 60 }), { stepMin: 60 })
    press(block, 'r')
    press(block, 'ArrowDown')
    expect(block).toHaveTextContent('113')
    press(block, 'ArrowDown')
    expect(block).toHaveTextContent('113')
  })

  it('R on a 23:50 task gives the 10 minutes left', () => {
    const { block } = setup(mk({ start: '23:50', durationMin: 10 }))
    press(block, 'r')
    press(block, 'ArrowDown')
    expect(block).toHaveTextContent('10')
  })

  it('a start without an end after 23:00 (23:30, assumed 60) shows the 30 minutes left; Enter alone changes nothing', () => {
    const { onResize, block } = setup(mk({ start: '23:30', durationMin: undefined }), { stepMin: 5 })
    press(block, 'r')
    expect(block).toHaveTextContent('30')
    press(block, 'Enter')
    expect(onResize).not.toHaveBeenCalled()
    press(block, 'r')
    press(block, 'ArrowUp')
    press(block, 'Enter')
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 25)
  })

  it('a start in 23:56-23:59 has no room for 5 minutes: neither R nor the handle resizes it', () => {
    mockTimeline()
    const { onResize, block } = setup(mk({ start: '23:57', durationMin: undefined }), { stepMin: 5 })
    press(block, 'r')
    expect(block).toHaveTextContent('idle')
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: 400, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: 300, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: 300, pointerId: 1 })
    expect(block).toHaveTextContent('idle')
    expect(onResize).not.toHaveBeenCalled()
  })

  it('a pointer press with a tiny wobble on a 10:07 / 37 task saves nothing', () => {
    mockTimeline()
    const { onResize } = setup(mk({ start: '10:07', durationMin: 37 }), { stepMin: 60 })
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: 400, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: 402, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: 402, pointerId: 1 })
    expect(onResize).not.toHaveBeenCalled()
  })
})
