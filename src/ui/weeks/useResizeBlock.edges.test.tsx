import { fireEvent, screen } from '@testing-library/react'
import { mk, mockTimeline, pressKey as press, setupResize as setup } from '../../test-utils/resizeProbe'

// Spec §6.6 and Review Focus 1: the end on the clock grid of the view's step; off-grid data left alone.
afterEach(() => vi.restoreAllMocks())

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
