import type { Item } from '../domain/types'
import { buildElasticScale, scaleAt } from '../ui/weeks/elasticScale'
import { clampDuration, formatMinutes, resolveTimeDrop, stepCursor } from './timeDrop'

const DAY = { startMin: 360, endMin: 1440 }
const FULL = { startMin: 0, endMin: 1440 }
const STEP = { one: 5, two: 15, three: 60 }
// 1080 px for 18 h: exactly one pixel per minute.
const cell = { top: 100, height: 1080 }

describe('resolveTimeDrop', () => {
  it('maps the top edge to the range start', () => {
    expect(resolveTimeDrop(100, cell, DAY, STEP.two)).toEqual({ start: '06:00' })
    expect(resolveTimeDrop(100 + 60, cell, DAY, STEP.two)).toEqual({ start: '07:00' })
  })

  it('rounds to the nearest step of the view on the clock grid (1/2/3 weeks: 5/15/60 minutes)', () => {
    // 07:07 and 07:08 (one pixel per minute from 06:00).
    expect(resolveTimeDrop(100 + 67, cell, DAY, STEP.one)).toEqual({ start: '07:05' })
    expect(resolveTimeDrop(100 + 68, cell, DAY, STEP.one)).toEqual({ start: '07:10' })
    expect(resolveTimeDrop(100 + 67, cell, DAY, STEP.two)).toEqual({ start: '07:00' })
    expect(resolveTimeDrop(100 + 68, cell, DAY, STEP.two)).toEqual({ start: '07:15' })
    expect(resolveTimeDrop(100 + 68, cell, DAY, STEP.three)).toEqual({ start: '07:00' })
    expect(resolveTimeDrop(100 + 97, cell, DAY, STEP.three)).toEqual({ start: '08:00' })
  })

  it('clamps above the top and below the bottom so the task starts at least one step before 24:00', () => {
    expect(resolveTimeDrop(-500, cell, DAY, STEP.two)).toEqual({ start: '06:00' })
    expect(resolveTimeDrop(100 + 1080, cell, DAY, STEP.two)).toEqual({ start: '23:45' })
    expect(resolveTimeDrop(9999, cell, DAY, STEP.one)).toEqual({ start: '23:55' })
    expect(resolveTimeDrop(9999, cell, DAY, STEP.three)).toEqual({ start: '23:00' })
  })

  it('works on the full 00:00-24:00 range and on a fitted one', () => {
    expect(resolveTimeDrop(50, { top: 0, height: 1440 }, FULL, STEP.two)).toEqual({ start: '00:45' })
    expect(resolveTimeDrop(0, { top: 0, height: 1440 }, FULL, STEP.two)).toEqual({ start: '00:00' })
    // 07:00-13:00 over 360 px: pixel 187 is 10:07.
    expect(resolveTimeDrop(187, { top: 0, height: 360 }, { startMin: 420, endMin: 780 }, STEP.one)).toEqual({ start: '10:05' })
    expect(resolveTimeDrop(9999, { top: 0, height: 360 }, { startMin: 420, endMin: 780 }, STEP.three)).toEqual({ start: '12:00' })
  })

  it('falls back to the range start for a collapsed cell', () => {
    expect(resolveTimeDrop(10, { top: 0, height: 0 }, DAY, STEP.two)).toEqual({ start: '06:00' })
  })

  describe('through an elastic row scale (spec §6.4)', () => {
    const task = (id: string, start: string, durationMin: number): Item => ({
      id, title: id, date: '2026-11-25', folderId: 'general', done: false, createdAt: 1, start, durationMin,
    })
    // A crowded morning on a 300 px row: 14:00 is drawn far from where it would be linearly.
    const crowd = Array.from({ length: 12 }, (_, i) => task(`t${i}`, formatMinutes(480 + i * 15), 5))
    const scale = buildElasticScale(crowd, DAY, 300)
    const row = { top: 100, height: 300 }
    const yOf = (minute: number) => row.top + scaleAt(scale, minute) * row.height

    it('a pointer on the drawn 14:00 line lands at 14:00 (step 15), not where linear px would put it', () => {
      expect(resolveTimeDrop(yOf(840), row, DAY, STEP.two, scale)).toEqual({ start: '14:00' })
      expect(resolveTimeDrop(yOf(840), row, DAY, STEP.two)).not.toEqual({ start: '14:00' })
    })

    it('in an over-demanded row free hours stay reachable: the bottom is 23:xx and a free hour line lands on its hour', () => {
      const packed = Array.from({ length: 30 }, (_, i) => task(`p${i}`, formatMinutes(540 + ((i * 2) % 56)), 5))
      const tight = buildElasticScale(packed, DAY, 180)
      const box = { top: 0, height: 180 }
      expect(resolveTimeDrop(179.9, box, DAY, STEP.two, tight)).toEqual({ start: '23:45' })
      expect(resolveTimeDrop(scaleAt(tight, 18 * 60) * 180, box, DAY, STEP.two, tight)).toEqual({ start: '18:00' })
      expect(resolveTimeDrop(scaleAt(tight, 7 * 60) * 180, box, DAY, STEP.three, tight)).toEqual({ start: '07:00' })
    })

    it('rounds on the clock grid after unscaling, and keeps the range ends', () => {
      expect(resolveTimeDrop(yOf(487), row, DAY, STEP.one, scale)).toEqual({ start: '08:05' })
      expect(resolveTimeDrop(yOf(488), row, DAY, STEP.one, scale)).toEqual({ start: '08:10' })
      expect(resolveTimeDrop(row.top - 50, row, DAY, STEP.two, scale)).toEqual({ start: '06:00' })
      expect(resolveTimeDrop(row.top + 999, row, DAY, STEP.three, scale)).toEqual({ start: '23:00' })
    })
  })
})

describe('formatMinutes and clampDuration', () => {
  it('pads hours and minutes', () => {
    expect(formatMinutes(0)).toBe('00:00')
    expect(formatMinutes(9 * 60 + 5)).toBe('09:05')
    expect(formatMinutes(23 * 60 + 45)).toBe('23:45')
  })

  it('keeps the end at or before 24:00 and the duration at least 5 minutes', () => {
    expect(clampDuration(23 * 60, 120)).toBe(60)
    expect(clampDuration(10 * 60, 90)).toBe(90)
    expect(clampDuration(10 * 60, 2)).toBe(5)
    expect(clampDuration(0, 5000)).toBe(1440)
  })
})

const at = (date: string, minutes: number | null) => ({ date, minutes })

describe('stepCursor (keyboard drag in weeks)', () => {
  it('moves one step of the view with the arrows and an hour with Shift', () => {
    expect(stepCursor(at('2026-12-03', 600), 'ArrowDown', false, DAY, STEP.two)).toEqual(at('2026-12-03', 615))
    expect(stepCursor(at('2026-12-03', 600), 'ArrowUp', false, DAY, STEP.two)).toEqual(at('2026-12-03', 585))
    expect(stepCursor(at('2026-12-03', 600), 'ArrowDown', false, DAY, STEP.one)).toEqual(at('2026-12-03', 605))
    expect(stepCursor(at('2026-12-03', 600), 'ArrowDown', false, DAY, STEP.three)).toEqual(at('2026-12-03', 660))
    expect(stepCursor(at('2026-12-03', 600), 'ArrowDown', true, DAY, STEP.one)).toEqual(at('2026-12-03', 660))
    expect(stepCursor(at('2026-12-03', 600), 'ArrowUp', true, DAY, STEP.two)).toEqual(at('2026-12-03', 540))
  })

  it('from an off-grid 10:07 in one week: up 10:05, down 10:10; Shift goes to the whole hour on that side', () => {
    expect(stepCursor(at('2026-12-03', 607), 'ArrowUp', false, DAY, STEP.one)).toEqual(at('2026-12-03', 605))
    expect(stepCursor(at('2026-12-03', 607), 'ArrowDown', false, DAY, STEP.one)).toEqual(at('2026-12-03', 610))
    expect(stepCursor(at('2026-12-03', 607), 'ArrowDown', true, DAY, STEP.one)).toEqual(at('2026-12-03', 660))
    expect(stepCursor(at('2026-12-03', 607), 'ArrowUp', true, DAY, STEP.one)).toEqual(at('2026-12-03', 600))
  })

  it('goes past the range end to the next day at the range start (06:00 on "day", 00:00 on "full")', () => {
    expect(stepCursor(at('2026-12-03', 1425), 'ArrowDown', false, DAY, STEP.two)).toEqual(at('2026-12-04', 360))
    expect(stepCursor(at('2026-12-03', 1425), 'ArrowDown', false, FULL, STEP.two)).toEqual(at('2026-12-04', 0))
    expect(stepCursor(at('2026-12-03', 1400), 'ArrowDown', true, DAY, STEP.two)).toEqual(at('2026-12-04', 360))
    expect(stepCursor(at('2026-12-03', 1380), 'ArrowDown', false, DAY, STEP.three)).toEqual(at('2026-12-04', 360))
    expect(stepCursor(at('2026-12-03', 1435), 'ArrowDown', false, DAY, STEP.one)).toEqual(at('2026-12-04', 360))
  })

  it('goes before the range start to the previous day at the range end minus one step', () => {
    expect(stepCursor(at('2026-12-03', 360), 'ArrowUp', false, DAY, STEP.two)).toEqual(at('2026-12-02', 1425))
    expect(stepCursor(at('2026-12-03', 0), 'ArrowUp', false, FULL, STEP.two)).toEqual(at('2026-12-02', 1425))
    expect(stepCursor(at('2026-12-03', 420), 'ArrowUp', true, DAY, STEP.two)).toEqual(at('2026-12-03', 360))
    expect(stepCursor(at('2026-12-03', 360), 'ArrowUp', true, DAY, STEP.two)).toEqual(at('2026-12-02', 1425))
    // Shift walks the hour grid: 06:30 first aligns to 06:00, still inside the day.
    expect(stepCursor(at('2026-12-03', 390), 'ArrowUp', true, DAY, STEP.two)).toEqual(at('2026-12-03', 360))
    expect(stepCursor(at('2026-12-03', 360), 'ArrowUp', false, DAY, STEP.three)).toEqual(at('2026-12-02', 1380))
    expect(stepCursor(at('2026-12-03', 360), 'ArrowUp', false, DAY, STEP.one)).toEqual(at('2026-12-02', 1435))
  })

  it('wraps at both ends of a narrower range (08-20) with an hour step', () => {
    const work = { startMin: 480, endMin: 1200 }
    expect(stepCursor(at('2026-12-03', 1140), 'ArrowDown', false, work, STEP.three)).toEqual(at('2026-12-04', 480))
    expect(stepCursor(at('2026-12-03', 480), 'ArrowUp', false, work, STEP.three)).toEqual(at('2026-12-02', 1140))
  })

  it('crosses month and year ends without skipping a day', () => {
    expect(stepCursor(at('2026-12-31', 1425), 'ArrowDown', false, FULL, STEP.two)).toEqual(at('2027-01-01', 0))
    expect(stepCursor(at('2026-03-01', 0), 'ArrowUp', false, FULL, STEP.two)).toEqual(at('2026-02-28', 1425))
  })

  it('a start in the last step of the range first aligns to the grid, never skipping that point (review fix 1)', () => {
    const work = { startMin: 480, endMin: 1200 }
    expect(stepCursor(at('2026-12-03', 1410), 'ArrowUp', false, DAY, STEP.three)).toEqual(at('2026-12-03', 1380))
    expect(stepCursor(at('2026-12-03', 1410), 'ArrowDown', false, DAY, STEP.three)).toEqual(at('2026-12-04', 360))
    expect(stepCursor(at('2026-12-03', 1170), 'ArrowUp', false, work, STEP.three)).toEqual(at('2026-12-03', 1140))
    expect(stepCursor(at('2026-12-03', 1437), 'ArrowUp', true, DAY, STEP.one)).toEqual(at('2026-12-03', 1380))
  })

  it('a start after the range end steps from the range end (08-20, 21:00)', () => {
    const work = { startMin: 480, endMin: 1200 }
    expect(stepCursor(at('2026-12-03', 1260), 'ArrowUp', false, work, STEP.three)).toEqual(at('2026-12-03', 1140))
    expect(stepCursor(at('2026-12-03', 1260), 'ArrowDown', false, work, STEP.three)).toEqual(at('2026-12-04', 480))
  })

  it('left and right keep any hour inside the range, also in its last step (review fix 2)', () => {
    expect(stepCursor(at('2026-12-03', 1410), 'ArrowRight', false, DAY, STEP.three)).toEqual(at('2026-12-04', 1410))
    expect(stepCursor(at('2026-12-03', 1170), 'ArrowRight', false, { startMin: 480, endMin: 1200 }, STEP.three)).toEqual(at('2026-12-04', 1170))
    expect(stepCursor(at('2026-12-03', 1435), 'ArrowLeft', false, DAY, STEP.three)).toEqual(at('2026-12-02', 1435))
    // Only a start with no room for 5 minutes (23:57) comes back to the latest valid one, 23:55.
    expect(stepCursor(at('2026-12-03', 1437), 'ArrowRight', false, DAY, STEP.one)).toEqual(at('2026-12-04', 1435))
  })

  it('changes day with left and right keeping the hour, even off the grid', () => {
    expect(stepCursor(at('2026-12-03', 615), 'ArrowRight', false, DAY, STEP.two)).toEqual(at('2026-12-04', 615))
    expect(stepCursor(at('2026-12-03', 615), 'ArrowLeft', false, DAY, STEP.two)).toEqual(at('2026-12-02', 615))
    expect(stepCursor(at('2026-12-03', 607), 'ArrowRight', false, DAY, STEP.three)).toEqual(at('2026-12-04', 607))
    expect(stepCursor(at('2026-12-03', null), 'ArrowRight', false, DAY, STEP.two)).toEqual(at('2026-12-04', null))
  })

  it('leaves the all-day row for the range start on the first up or down', () => {
    expect(stepCursor(at('2026-12-03', null), 'ArrowDown', false, DAY, STEP.two)).toEqual(at('2026-12-03', 360))
    expect(stepCursor(at('2026-12-03', null), 'ArrowUp', false, FULL, STEP.two)).toEqual(at('2026-12-03', 0))
  })
})

describe('stepCursor with a task outside the range', () => {
  it('down moves later (never back a day) from 00:00 and 03:00', () => {
    expect(stepCursor(at('2026-12-03', 0), 'ArrowDown', false, DAY, STEP.two)).toEqual(at('2026-12-03', 375))
    expect(stepCursor(at('2026-12-03', 180), 'ArrowDown', false, DAY, STEP.two)).toEqual(at('2026-12-03', 375))
  })

  it('up goes to the previous day at the range end minus one step', () => {
    expect(stepCursor(at('2026-12-03', 180), 'ArrowUp', false, DAY, STEP.two)).toEqual(at('2026-12-02', 1425))
  })

  it('left and right bring the hour into the visible range', () => {
    expect(stepCursor(at('2026-12-03', 180), 'ArrowRight', false, DAY, STEP.two)).toEqual(at('2026-12-04', 360))
    expect(stepCursor(at('2026-12-03', 0), 'ArrowLeft', false, DAY, STEP.two)).toEqual(at('2026-12-02', 360))
    expect(stepCursor(at('2026-12-03', 1290), 'ArrowLeft', false, { startMin: 480, endMin: 1200 }, STEP.two)).toEqual(at('2026-12-02', 1185))
  })

  it('a 23:57 task (no room for 5 minutes) steps up from inside the day', () => {
    expect(stepCursor(at('2026-12-03', 1437), 'ArrowUp', false, DAY, STEP.one)).toEqual(at('2026-12-03', 1435))
    expect(stepCursor(at('2026-12-03', 1437), 'ArrowDown', false, DAY, STEP.one)).toEqual(at('2026-12-04', 360))
  })
})
