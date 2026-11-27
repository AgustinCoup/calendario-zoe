import { clampDuration, formatMinutes, resolveTimeDrop, stepCursor } from './timeDrop'

const DAY = { startMin: 360, endMin: 1440 }
const FULL = { startMin: 0, endMin: 1440 }
// 1080 px for 18 h: exactly one pixel per minute.
const cell = { top: 100, height: 1080 }

describe('resolveTimeDrop', () => {
  it('maps the top edge to the range start and snaps to 15 minutes', () => {
    expect(resolveTimeDrop(100, cell, DAY)).toEqual({ start: '06:00' })
    expect(resolveTimeDrop(100 + 60, cell, DAY)).toEqual({ start: '07:00' })
  })

  it('rounds to the nearest step (7 min down, 8 min up)', () => {
    expect(resolveTimeDrop(100 + 60 + 7, cell, DAY)).toEqual({ start: '07:00' })
    expect(resolveTimeDrop(100 + 60 + 8, cell, DAY)).toEqual({ start: '07:15' })
  })

  it('clamps above the top and below the bottom so the task stays inside the day', () => {
    expect(resolveTimeDrop(-500, cell, DAY)).toEqual({ start: '06:00' })
    expect(resolveTimeDrop(100 + 1080, cell, DAY)).toEqual({ start: '23:45' })
    expect(resolveTimeDrop(9999, cell, DAY)).toEqual({ start: '23:45' })
  })

  it('works on the full 00:00-24:00 range', () => {
    expect(resolveTimeDrop(50, { top: 0, height: 1440 }, FULL)).toEqual({ start: '00:45' })
    expect(resolveTimeDrop(0, { top: 0, height: 1440 }, FULL)).toEqual({ start: '00:00' })
  })

  it('falls back to the range start for a collapsed cell', () => {
    expect(resolveTimeDrop(10, { top: 0, height: 0 }, DAY)).toEqual({ start: '06:00' })
  })
})

describe('formatMinutes and clampDuration', () => {
  it('pads hours and minutes', () => {
    expect(formatMinutes(0)).toBe('00:00')
    expect(formatMinutes(9 * 60 + 5)).toBe('09:05')
    expect(formatMinutes(23 * 60 + 45)).toBe('23:45')
  })

  it('keeps the end at or before 24:00 and the duration at least one step', () => {
    expect(clampDuration(23 * 60, 120)).toBe(60)
    expect(clampDuration(10 * 60, 90)).toBe(90)
    expect(clampDuration(10 * 60, 5)).toBe(15)
    expect(clampDuration(0, 5000)).toBe(1440)
  })
})

describe('stepCursor (keyboard drag in weeks)', () => {
  const at = (date: string, minutes: number | null) => ({ date, minutes })

  it('moves 15 minutes with the arrows and 60 with Shift', () => {
    expect(stepCursor(at('2026-12-03', 600), 'ArrowDown', false, DAY)).toEqual(at('2026-12-03', 615))
    expect(stepCursor(at('2026-12-03', 600), 'ArrowUp', false, DAY)).toEqual(at('2026-12-03', 585))
    expect(stepCursor(at('2026-12-03', 600), 'ArrowDown', true, DAY)).toEqual(at('2026-12-03', 660))
    expect(stepCursor(at('2026-12-03', 600), 'ArrowUp', true, DAY)).toEqual(at('2026-12-03', 540))
  })

  it('goes past 24:00 to the next day at the range start (06:00 on "day", 00:00 on "full")', () => {
    expect(stepCursor(at('2026-12-03', 1425), 'ArrowDown', false, DAY)).toEqual(at('2026-12-04', 360))
    expect(stepCursor(at('2026-12-03', 1425), 'ArrowDown', false, FULL)).toEqual(at('2026-12-04', 0))
    expect(stepCursor(at('2026-12-03', 1400), 'ArrowDown', true, DAY)).toEqual(at('2026-12-04', 360))
  })

  it('goes before the range start to the previous day at 23:45', () => {
    expect(stepCursor(at('2026-12-03', 360), 'ArrowUp', false, DAY)).toEqual(at('2026-12-02', 1425))
    expect(stepCursor(at('2026-12-03', 0), 'ArrowUp', false, FULL)).toEqual(at('2026-12-02', 1425))
    expect(stepCursor(at('2026-12-03', 390), 'ArrowUp', true, DAY)).toEqual(at('2026-12-02', 1425))
  })

  it('crosses month and year ends without skipping a day', () => {
    expect(stepCursor(at('2026-12-31', 1425), 'ArrowDown', false, FULL)).toEqual(at('2027-01-01', 0))
    expect(stepCursor(at('2026-03-01', 0), 'ArrowUp', false, FULL)).toEqual(at('2026-02-28', 1425))
  })

  it('changes day with left and right keeping the hour', () => {
    expect(stepCursor(at('2026-12-03', 615), 'ArrowRight', false, DAY)).toEqual(at('2026-12-04', 615))
    expect(stepCursor(at('2026-12-03', 615), 'ArrowLeft', false, DAY)).toEqual(at('2026-12-02', 615))
    expect(stepCursor(at('2026-12-03', null), 'ArrowRight', false, DAY)).toEqual(at('2026-12-04', null))
  })

  it('leaves the all-day row for the range start on the first up or down', () => {
    expect(stepCursor(at('2026-12-03', null), 'ArrowDown', false, DAY)).toEqual(at('2026-12-03', 360))
    expect(stepCursor(at('2026-12-03', null), 'ArrowUp', false, FULL)).toEqual(at('2026-12-03', 0))
  })
})

describe('stepCursor with a task before the range start', () => {
  const at = (date: string, minutes: number | null) => ({ date, minutes })

  it('down moves later (never back a day) from 00:00 and 03:00', () => {
    expect(stepCursor(at('2026-12-03', 0), 'ArrowDown', false, DAY)).toEqual(at('2026-12-03', 375))
    expect(stepCursor(at('2026-12-03', 180), 'ArrowDown', false, DAY)).toEqual(at('2026-12-03', 375))
  })

  it('up goes to the previous day at 23:45', () => {
    expect(stepCursor(at('2026-12-03', 180), 'ArrowUp', false, DAY)).toEqual(at('2026-12-02', 1425))
  })

  it('left and right bring the hour into the visible range', () => {
    expect(stepCursor(at('2026-12-03', 180), 'ArrowRight', false, DAY)).toEqual(at('2026-12-04', 360))
    expect(stepCursor(at('2026-12-03', 0), 'ArrowLeft', false, DAY)).toEqual(at('2026-12-02', 360))
  })
})
