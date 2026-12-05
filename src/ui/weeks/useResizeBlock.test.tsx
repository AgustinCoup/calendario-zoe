import { cleanup, fireEvent, screen } from '@testing-library/react'
import { mk, mockTimeline, pressKey as press, setupResize as setup } from '../../test-utils/resizeProbe'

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

describe('the gesture reports itself (Fit opens the hours while a block is stretched)', () => {
  it('R starts it; Enter, Escape and blur end it, each once', () => {
    const onActiveChange = vi.fn()
    const { block } = setup(mk(), { onActiveChange })
    press(block, 'r')
    expect(onActiveChange.mock.calls).toEqual([[true]])
    press(block, 'ArrowDown')
    press(block, 'Enter')
    expect(onActiveChange.mock.calls).toEqual([[true], [false]])
    press(block, 'r')
    press(block, 'Escape')
    press(block, 'r')
    fireEvent.blur(block)
    fireEvent.blur(block)
    expect(onActiveChange.mock.calls).toEqual([[true], [false], [true], [false], [true], [false]])
  })

  it('a pointer press starts it only once it moves past the click threshold, and the release ends it', () => {
    mockTimeline()
    const onActiveChange = vi.fn()
    setup(mk(), { onActiveChange })
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: 400, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: 400, pointerId: 1 })
    expect(onActiveChange).not.toHaveBeenCalled()
    fireEvent.pointerDown(handle, { clientY: 400, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: 440, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: 460, pointerId: 1 })
    expect(onActiveChange.mock.calls).toEqual([[true]])
    fireEvent.pointerUp(handle, { clientY: 460, pointerId: 1 })
    expect(onActiveChange.mock.calls).toEqual([[true], [false]])
  })

  it('a block unmounted mid-gesture ends it', () => {
    const onActiveChange = vi.fn()
    const { block } = setup(mk(), { onActiveChange })
    press(block, 'r')
    cleanup()
    expect(onActiveChange.mock.calls).toEqual([[true], [false]])
  })
})
