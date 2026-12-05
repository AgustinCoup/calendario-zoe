import { fireEvent, screen } from '@testing-library/react'
import { Probe, mk, mockTimeline, pressKey as press, setupResize as setup } from '../../test-utils/resizeProbe'
import { buildElasticScale, linearScale, scaleAt } from './elasticScale'
import { TIMELINE_RANGES } from './timelineLayout'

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

describe('the pointer goes through the row scale (spec §6.4)', () => {
  // mockTimeline: the timeline is 1080 px tall, its top at 100.
  const yOf = (scale: ReturnType<typeof linearScale>, minute: number) => 100 + scaleAt(scale, minute) * 1080

  it('on an elastic row the end lands on the hour drawn under the pointer', () => {
    mockTimeline()
    const item = mk({ start: '10:00', durationMin: 15 })
    // Short tasks on other days of the row stretch 10:30-11:50: linear px would overshoot by about 100 minutes.
    const others = [30, 40, 50, 60, 70, 80, 90, 100, 110].map((m) => mk({ id: `o${m}`, date: '2026-11-25', start: `${10 + Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, durationMin: 5 }))
    const scale = buildElasticScale([item, ...others], TIMELINE_RANGES.day, 1080)
    const { onResize } = setup(item, { scale, stepMin: 5 })
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: yOf(scale, 615), pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: yOf(scale, 720), pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: yOf(scale, 720), pointerId: 1 })
    // 10:00-12:00, wherever 12:00 is drawn on this row.
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 120)
  })

  it('keeps the grab offset: a press a few px above the drawn end moves the end by what the pointer moved', () => {
    mockTimeline()
    const scale = buildElasticScale([mk()], TIMELINE_RANGES.day, 1080)
    const { onResize } = setup(mk(), { scale, stepMin: 5 })
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: yOf(scale, 660) - 3, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: yOf(scale, 690) - 3, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: yOf(scale, 690) - 3, pointerId: 1 })
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 90)
  })

  it('the range widening at the threshold (Fit) causes no jump: the end follows the pointer on the current scale', () => {
    mockTimeline()
    const fitted = linearScale({ startMin: 420, endMin: 780 })
    const opened = linearScale(TIMELINE_RANGES.day)
    const onActiveChange = vi.fn()
    const { onResize, rerender } = setup(mk(), { scale: fitted, onActiveChange })
    const handle = screen.getByTestId('handle')
    // The block ends at 11:00, drawn at 820 on 07:00-13:00 (3 px a minute).
    fireEvent.pointerDown(handle, { clientY: 820, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: 830, pointerId: 1 })
    expect(onActiveChange).toHaveBeenLastCalledWith(true)
    // The owner opens the hours to 06:00-24:00 (1 px a minute): the next move reads the pointer on that scale.
    rerender(<Probe item={mk()} onResize={onResize} scale={opened} onActiveChange={onActiveChange} />)
    fireEvent.pointerMove(handle, { clientY: yOf(opened, 13 * 60), pointerId: 1 })
    expect(screen.getByTestId('block')).toHaveTextContent('180')
    fireEvent.pointerUp(handle, { clientY: yOf(opened, 13 * 60), pointerId: 1 })
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 180)
  })
})

describe('blocks drawn cut or pinned by a Fixed range keep their real length (relative gesture)', () => {
  // mockTimeline: 1080 px from y 100. On 08-20 that is 1.5 px a minute; on 06-24, one.
  const WORK = linearScale(TIMELINE_RANGES.work)
  const DAY = linearScale(TIMELINE_RANGES.day)
  const stretch = (from: number, to: number) => {
    const handle = screen.getByTestId('handle')
    fireEvent.pointerDown(handle, { clientY: from, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientY: to, pointerId: 1 })
    return handle
  }

  it('on 08-20 a 19:00-21:00 task (drawn cut at 20:00) moved down does not shorten', () => {
    mockTimeline()
    const { onResize, block } = setup(mk({ start: '19:00', durationMin: 120 }), { scale: WORK, stepMin: 60 })
    const handle = stretch(1177, 1181)
    expect(block).toHaveTextContent('120')
    fireEvent.pointerUp(handle, { clientY: 1181, pointerId: 1 })
    expect(onResize).not.toHaveBeenCalled()
  })

  it('on 08-20 the same task moved up shortens by what the pointer travelled', () => {
    mockTimeline()
    const { onResize } = setup(mk({ start: '19:00', durationMin: 120 }), { scale: WORK, stepMin: 5 })
    const handle = stretch(1177, 1147)
    fireEvent.pointerUp(handle, { clientY: 1147, pointerId: 1 })
    // 30 px up on 08-20 is 20 minutes: 21:00 -> 20:40.
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 100)
  })

  it('on 08-20 a task pinned after the range (21:00, 60 min) does not collapse to 5 minutes', () => {
    mockTimeline()
    const { onResize, block } = setup(mk({ start: '21:00', durationMin: 60 }), { scale: WORK, stepMin: 5 })
    const handle = stretch(1177, 1181)
    expect(block).toHaveTextContent('60')
    fireEvent.pointerMove(handle, { clientY: 1162, pointerId: 1 })
    fireEvent.pointerUp(handle, { clientY: 1162, pointerId: 1 })
    // 15 px up is 10 minutes: ends at 21:50.
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 50)
  })

  it('on 06-24 a task pinned before the range (03:00-04:00, drawn 06:00-06:15) does not jump to 06:20', () => {
    mockTimeline()
    const { onResize } = setup(mk({ start: '03:00', durationMin: 60 }), { scale: DAY, stepMin: 5 })
    const handle = stretch(112, 116)
    fireEvent.pointerUp(handle, { clientY: 116, pointerId: 1 })
    // 4 px is 4 minutes: 04:04, on the 5-minute grid 04:05.
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', 65)
  })

  it.each([
    ['19:00', 120, 'work', 60, 180],
    ['21:00', 60, 'work', 5, 65],
    ['03:00', 60, 'day', 5, 65],
  ] as const)('R and down on %s (%i min, %s range, step %i) gives %i', (start, durationMin, range, stepMin, expected) => {
    const { onResize, block } = setup(mk({ start, durationMin }), { scale: linearScale(TIMELINE_RANGES[range]), stepMin })
    press(block, 'r')
    expect(block).toHaveTextContent(String(durationMin))
    press(block, 'ArrowDown')
    press(block, 'Enter')
    expect(onResize).toHaveBeenCalledExactlyOnceWith('a', expected)
  })
})
