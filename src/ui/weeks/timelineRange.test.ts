import type { Item } from '../../domain/types'
import { FIT_MARGIN_MIN, FIT_MIN_WINDOW_MIN, activeRange, fitRange, unionRange } from './timelineRange'
import { TIMELINE_RANGES } from './timelineLayout'

const DAY = TIMELINE_RANGES.day
const task = (id: string, start: string | undefined, durationMin?: number): Item => ({
  id, title: id, date: '2026-11-24', folderId: 'general', done: false, createdAt: 1, start, durationMin,
})

describe('constants', () => {
  it('pads an hour each side and never shows less than 6 hours', () => {
    expect(FIT_MARGIN_MIN).toBe(60)
    expect(FIT_MIN_WINDOW_MIN).toBe(360)
  })
})

describe('fitRange (Review Focus 4)', () => {
  it('falls back to the Fixed preset when no task has an hour', () => {
    expect(fitRange([], DAY)).toBe(DAY)
    expect(fitRange([task('a', undefined)], TIMELINE_RANGES.work)).toBe(TIMELINE_RANGES.work)
  })

  it('a single 10:00-10:05 task gets a 6-hour window, on whole hours, that contains it with its margins', () => {
    const range = fitRange([task('a', '10:00', 5)], DAY)
    expect(range.endMin - range.startMin).toBe(FIT_MIN_WINDOW_MIN)
    expect(range.startMin % 60).toBe(0)
    expect(range.startMin).toBeLessThanOrEqual(9 * 60)
    expect(range.endMin).toBeGreaterThanOrEqual(12 * 60)
    expect(range).toEqual({ startMin: 7 * 60, endMin: 13 * 60 })
  })

  it('tasks at 00:00 and 23:55 give the whole day', () => {
    expect(fitRange([task('a', '00:00', 30), task('b', '23:55', 5)], DAY)).toEqual({ startMin: 0, endMin: 1440 })
  })

  it('a task outside the Fixed preset still fits (05:00 with the 06-24 preset starts by 04:00)', () => {
    const range = fitRange([task('a', '05:00', 60)], DAY)
    expect(range.startMin).toBeLessThanOrEqual(4 * 60)
    expect(range.endMin).toBeGreaterThanOrEqual(7 * 60)
  })

  it('rounds out to the hour, then adds an hour each side', () => {
    expect(fitRange([task('a', '08:20', 30), task('b', '17:10', 15)], DAY)).toEqual({ startMin: 7 * 60, endMin: 19 * 60 })
  })

  it('a start without an end lasts an hour, cut at 24:00 (23:30 -> to 24:00)', () => {
    expect(fitRange([task('a', '23:30')], DAY)).toEqual({ startMin: 18 * 60, endMin: 1440 })
    expect(fitRange([task('a', '14:00')], DAY)).toEqual({ startMin: 11 * 60, endMin: 17 * 60 })
  })

  it('a short window near an edge shifts inside the day instead of shrinking', () => {
    expect(fitRange([task('a', '00:30', 15)], DAY)).toEqual({ startMin: 0, endMin: 360 })
    expect(fitRange([task('a', '23:00', 5)], DAY)).toEqual({ startMin: 1080, endMin: 1440 })
  })

  it('an off-grid task (10:07, 37 min) fits between whole hours', () => {
    expect(fitRange([task('a', '10:07', 37)], DAY)).toEqual({ startMin: 7 * 60, endMin: 13 * 60 })
  })
})

describe('unionRange and activeRange', () => {
  it('spans both ranges', () => {
    expect(unionRange({ startMin: 420, endMin: 780 }, DAY)).toEqual({ startMin: 360, endMin: 1440 })
    expect(unionRange({ startMin: 0, endMin: 360 }, TIMELINE_RANGES.work)).toEqual({ startMin: 0, endMin: 1200 })
  })

  const timed = [task('a', '10:00', 60)]

  it('Fixed shows the preset whatever the tasks', () => {
    expect(activeRange(timed, DAY, 'fixed', false)).toBe(DAY)
    expect(activeRange(timed, DAY, 'fixed', true)).toBe(DAY)
  })

  it('Fit shows the fitted range, and while a drag is active the union with the preset', () => {
    expect(activeRange(timed, DAY, 'fit', false)).toEqual({ startMin: 7 * 60, endMin: 13 * 60 })
    expect(activeRange(timed, DAY, 'fit', true)).toEqual({ startMin: 6 * 60, endMin: 1440 })
    expect(activeRange(timed, TIMELINE_RANGES.work, 'fit', true)).toEqual({ startMin: 7 * 60, endMin: 20 * 60 })
  })
})
