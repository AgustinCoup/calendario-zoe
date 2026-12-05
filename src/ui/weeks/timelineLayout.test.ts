import { describe, expect, it } from 'vitest'
import type { Item } from '../../domain/types'
import { buildElasticScale, scaleAt } from './elasticScale'
import { ALLDAY_MAX_LINES, PINNED_SPAN_MIN, TICK_MIN_PX, TIMELINE_RANGES, allDayLinesOf, hourLabels, layoutTimeline } from './timelineLayout'

const DAY = TIMELINE_RANGES.day
const FULL = TIMELINE_RANGES.full
const SPAN = DAY.endMin - DAY.startMin

const task = (id: string, start?: string, durationMin?: number, date = '2026-11-25'): Item => ({
  id, title: id, date, folderId: 'general', done: false, createdAt: 1, start, durationMin,
})
const byId = (tasks: Item[], range = DAY) => Object.fromEntries(layoutTimeline(tasks, range).map((b) => [b.id, b]))

describe('layoutTimeline', () => {
  it('positions a block as a fraction of the range', () => {
    const b = byId([task('a', '12:00', 90)]).a
    expect(b.top).toBeCloseTo((720 - DAY.startMin) / SPAN)
    expect(b.height).toBeCloseTo(90 / SPAN)
    expect([b.column, b.columns]).toEqual([0, 1])
  })

  it('assumes 60 minutes without a duration', () => {
    expect(byId([task('a', '09:00')]).a.height).toBeCloseTo(60 / SPAN)
  })

  it('leaves the untimed tasks out', () => {
    expect(layoutTimeline([task('a'), task('b', '10:00')], DAY).map((b) => b.id)).toEqual(['b'])
  })

  it('keeps tasks that do not overlap in one full-width column', () => {
    const l = byId([task('a', '09:00', 60), task('b', '10:00', 60)])
    expect([l.a.columns, l.b.columns, l.a.column, l.b.column]).toEqual([1, 1, 0, 0])
  })

  it('shares columns among three tasks that overlap', () => {
    const l = byId([task('a', '09:00', 120), task('b', '09:30', 60), task('c', '10:00', 120)])
    expect([l.a.column, l.b.column, l.c.column]).toEqual([0, 1, 2])
    expect([l.a.columns, l.b.columns, l.c.columns]).toEqual([3, 3, 3])
  })

  it('reuses a free column but keeps the whole cluster the same width', () => {
    const l = byId([task('a', '09:00', 60), task('b', '09:30', 60), task('c', '10:00', 60)])
    expect([l.a.column, l.b.column, l.c.column]).toEqual([0, 1, 0])
    expect([l.a.columns, l.b.columns, l.c.columns]).toEqual([2, 2, 2])
  })

  it('does not widen a later cluster with an earlier one', () => {
    const l = byId([task('a', '09:00', 60), task('b', '09:00', 60), task('c', '12:00', 60)])
    expect([l.a.columns, l.c.columns]).toEqual([2, 1])
  })

  it('lets a task end exactly at 24:00', () => {
    const b = byId([task('a', '23:00', 60)]).a
    expect(b.top + b.height).toBeCloseTo(1)
  })

  it('cuts a duration that would pass 24:00', () => {
    const b = byId([task('a', '23:30', 120)]).a
    expect(b.top + b.height).toBeCloseTo(1)
  })

  it('starts at the very top for 00:00 in the full range', () => {
    const b = byId([task('a', '00:00', 60)], FULL).a
    expect(b.top).toBe(0)
    expect(b.height).toBeCloseTo(60 / 1440)
  })

  it('clamps a task that starts before the range into it', () => {
    const l = byId([task('a', '05:00', 120), task('b', '02:00', 60)])
    expect(l.a.top).toBe(0)
    expect(l.a.height).toBeCloseTo(60 / SPAN)
    expect(l.b.top).toBe(0)
    expect(l.b.height).toBeGreaterThan(0)
  })

  it('offers the 08:00-20:00 preset', () => {
    expect(TIMELINE_RANGES.work).toEqual({ startMin: 480, endMin: 1200 })
  })

  it('on 08-20 a task after the range end is pinned at the bottom edge, one pinned span tall, and one across it is cut', () => {
    const WORK = TIMELINE_RANGES.work
    const l = byId([task('a', '21:00', 60), task('b', '19:30', 60), task('c', '20:00', 30)], WORK)
    expect(l.a.top + l.a.height).toBeCloseTo(1)
    expect(l.a.height).toBeCloseTo(PINNED_SPAN_MIN / 720)
    expect(l.c.top + l.c.height).toBeCloseTo(1)
    expect(l.c.height).toBeGreaterThan(0)
    expect(l.b.top).toBeCloseTo(690 / 720)
    expect(l.b.height).toBeCloseTo(30 / 720)
  })

  it.each(['2026-03-29', '2026-10-25'])('is not changed by the clock change of %s', (date) => {
    const normal = byId([task('a', '03:00', 60, '2026-06-10'), task('b', '13:00', 60, '2026-06-10')], FULL)
    const shifted = byId([task('a', '03:00', 60, date), task('b', '13:00', 60, date)], FULL)
    expect([shifted.a.top, shifted.b.top]).toEqual([normal.a.top, normal.b.top])
  })
})

describe('layoutTimeline through an elastic scale', () => {
  it('places top and height through the scale, columns unchanged', () => {
    const tasks = [task('a', '10:00', 15), task('b', '10:00', 60)]
    const scale = buildElasticScale(tasks, DAY, 200)
    const l = Object.fromEntries(layoutTimeline(tasks, DAY, scale).map((b) => [b.id, b]))
    expect(l.a.top).toBeCloseTo(scaleAt(scale, 600))
    expect(l.a.height).toBeCloseTo(scaleAt(scale, 615) - scaleAt(scale, 600))
    expect(l.a.height * 200).toBeGreaterThanOrEqual(16 - 1e-9)
    expect(l.b.height).toBeCloseTo(scaleAt(scale, 660) - scaleAt(scale, 600))
    expect([l.a.columns, l.b.columns]).toEqual([2, 2])
  })
})

describe('hourLabels', () => {
  const linear = (range = DAY) => buildElasticScale([], range, 0)

  it('draws every hour when each has room, never the range end', () => {
    // 18 hours on 540 px: 30 px each.
    expect(hourLabels(linear(), 540)).toEqual(Array.from({ length: 18 }, (_, h) => DAY.startMin + h * 60))
  })

  it('skips a label closer than TICK_MIN_PX to the previous drawn one', () => {
    // 18 hours on 180 px: 10 px each, so every second hour (20 px apart) is drawn.
    const labels = hourLabels(linear(), 180)
    expect(labels[0]).toBe(DAY.startMin)
    expect(labels[1]).toBe(DAY.startMin + 120)
    for (let i = 1; i < labels.length; i++) {
      expect((labels[i] - labels[i - 1]) / 60 * 10).toBeGreaterThanOrEqual(TICK_MIN_PX)
    }
  })

  it('keeps the labels of a compressed stretch apart (an elastic row)', () => {
    const scale = buildElasticScale([task('a', '10:00', 15), task('b', '18:00', 15)], DAY, 120)
    const tops = hourLabels(scale, 120).map((m) => scaleAt(scale, m) * 120)
    for (let i = 1; i < tops.length; i++) expect(tops[i] - tops[i - 1]).toBeGreaterThanOrEqual(TICK_MIN_PX - 1e-9)
  })

  it('draws no label that would not fit above the bottom, and none on an unmeasured timeline', () => {
    expect(hourLabels(linear(), 0)).toEqual([])
    const tops = hourLabels(linear(), 100).map((m) => scaleAt(linear(), m) * 100)
    expect(Math.max(...tops)).toBeLessThanOrEqual(100 - TICK_MIN_PX)
  })
})

describe('allDayLinesOf', () => {
  const day = (allDay: number, timed = 0) => [
    ...Array.from({ length: allDay }, (_, i) => task(`u${i}`)),
    ...Array.from({ length: timed }, (_, i) => task(`t${i}`, '10:00')),
  ]

  it('is the largest all-day count of the row, timed tasks aside', () => {
    expect(allDayLinesOf([day(0, 3), day(0), day(0)])).toBe(0)
    expect(allDayLinesOf([day(1, 4), day(2), day(0)])).toBe(2)
  })

  it('is capped at ALLDAY_MAX_LINES', () => {
    expect(ALLDAY_MAX_LINES).toBe(3)
    expect(allDayLinesOf([day(8), day(1)])).toBe(3)
    expect(allDayLinesOf([])).toBe(0)
  })
})
