import { describe, expect, it } from 'vitest'
import type { Item } from '../../domain/types'
import { PINNED_SPAN_MIN, TIMELINE_RANGES, layoutTimeline } from './timelineLayout'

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
