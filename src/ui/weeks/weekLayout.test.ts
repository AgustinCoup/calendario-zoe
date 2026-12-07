import { describe, expect, it } from 'vitest'
import { weeksFrom } from '../../domain/dates'
import type { DateKey, Item } from '../../domain/types'
import { readStyle } from '../../test-utils/cssSource'
import { MIN_BLOCK_PX, elasticDemandPx } from './elasticScale'
import { ALLDAY_MAX_LINES, TIMELINE_RANGES } from './timelineLayout'
import {
  ALLDAY_LINE_PX, CELL_CHROME_PX, COL_WEIGHT_EMPTY, COL_WEIGHT_MAX, EMPTY_ROW_WEIGHT, MIN_TIMELINE_PX, ROW_WEIGHT_MAX, computeWeekLayout,
  itemsByDay, weekRowTracks, weekTracks,
} from './weekLayout'

const DAY = TIMELINE_RANGES.day
const WED = '2026-11-25'
const pad = (n: number) => String(n).padStart(2, '0')

const task = (id: string, over: Partial<Item> = {}): Item => ({
  id, title: 't', date: WED, folderId: 'general', done: false, createdAt: 1, ...over,
})
const timed = (id: string, start: string, durationMin = 60, over: Partial<Item> = {}) => task(id, { start, durationMin, ...over })
/** `count` tasks back to back from `fromHour`:00 (08:00 by default), `minutes` long each: none overlaps. */
const sequence = (prefix: string, count: number, minutes: number, date: DateKey = WED, fromHour = 8) =>
  Array.from({ length: count }, (_, i) => timed(`${prefix}${i}`, `${pad(fromHour + Math.floor((i * minutes) / 60))}:${pad((i * minutes) % 60)}`, minutes, { date }))

const layoutOf = (items: Item[], count: 1 | 2 | 3 = 3, range = DAY) => computeWeekLayout(weeksFrom(WED, count), itemsByDay(items), range)

describe('computeWeekLayout rows (spec §6.2)', () => {
  it('gives every empty row EMPTY_ROW_WEIGHT and every empty weekday COL_WEIGHT_EMPTY', () => {
    const { rowWeights, colWeights } = layoutOf([])
    expect(rowWeights).toEqual([EMPTY_ROW_WEIGHT, EMPTY_ROW_WEIGHT, EMPTY_ROW_WEIGHT])
    expect(colWeights).toEqual(Array(7).fill(COL_WEIGHT_EMPTY))
  })

  it('gives a week with a 6-task day a larger row weight than an empty week', () => {
    const { rowWeights } = layoutOf(sequence('t', 6, 60))
    expect(rowWeights[0]).toBeGreaterThan(rowWeights[1])
    expect(rowWeights[1]).toBe(EMPTY_ROW_WEIGHT)
    // Six untimed tasks ask for the strip's lines: heavier than an empty row too.
    expect(layoutOf(Array.from({ length: 6 }, (_, i) => task(`u${i}`))).rowWeights[0]).toBeGreaterThan(EMPTY_ROW_WEIGHT)
  })

  describe('measures the row on its shared scale (§6.2 with §6.4): the union of its seven days', () => {
    const THU = '2026-11-26'
    it('counts tasks at the same time on different days once (segment-wise largest ask)', () => {
      const oneDay = layoutOf(sequence('a', 4, 30)).rowWeights[0]
      const sameHours = layoutOf([...sequence('a', 4, 30), ...sequence('b', 2, 30, THU)]).rowWeights[0]
      expect(sameHours).toBe(oneDay)
    })

    it('adds up short tasks at different times on different days, as if they were on one day', () => {
      const oneDay = layoutOf(sequence('a', 4, 30)).rowWeights[0]
      const otherHours = layoutOf([...sequence('a', 4, 30), ...sequence('b', 2, 30, THU, 14)]).rowWeights[0]
      expect(otherHours).toBeGreaterThan(oneDay)
      expect(otherHours).toBe(layoutOf([...sequence('a', 4, 30), ...sequence('b', 2, 30, WED, 14)]).rowWeights[0])
    })

    it('adds the strip of one day to the timed need of another (the row draws both)', () => {
      const strip = Array.from({ length: ALLDAY_MAX_LINES }, (_, i) => task(`u${i}`))
      const timedOnly = layoutOf(sequence('c', 12, 5, THU)).rowWeights[0]
      const split = layoutOf([...strip, ...sequence('c', 12, 5, THU)]).rowWeights[0]
      expect(split).toBeGreaterThan(timedOnly)
      expect(split).toBe(layoutOf([...strip, ...sequence('c', 12, 5, WED)]).rowWeights[0])
    })
  })

  it('measures the timed need like the elastic scale (§6.4): shorter tasks ask more, overlaps share one height', () => {
    const long = layoutOf([timed('a', '10:00', 120)]).rowWeights[0]
    const short = layoutOf(sequence('s', 6, 5)).rowWeights[0]
    expect(short).toBeGreaterThan(long)
    const one = layoutOf([timed('a', '10:00', 60)]).rowWeights[0]
    const stacked = layoutOf(Array.from({ length: 5 }, (_, i) => timed(`o${i}`, '10:00', 60))).rowWeights[0]
    expect(stacked).toBe(one)
  })

  it('adds the all-day lines (at most ALLDAY_MAX_LINES) to the timed need of the same day', () => {
    const alone = layoutOf([timed('a', '10:00')]).rowWeights[0]
    const withStrip = layoutOf([timed('a', '10:00'), task('u1'), task('u2')]).rowWeights[0]
    expect(withStrip).toBeGreaterThan(alone)
    const capped = (n: number) => layoutOf(Array.from({ length: n }, (_, i) => task(`u${i}`))).rowWeights[0]
    expect(capped(ALLDAY_MAX_LINES + 5)).toBe(capped(ALLDAY_MAX_LINES))
  })

  it('grows a crowded row clearly over a light one, never past ROW_WEIGHT_MAX', () => {
    const light = layoutOf([timed('a', '10:00')]).rowWeights[0]
    const crowded = layoutOf([...sequence('c', 12, 5), ...Array.from({ length: 8 }, (_, i) => task(`u${i}`))]).rowWeights[0]
    expect(crowded).toBeGreaterThan(light * 1.5)
    expect(layoutOf(sequence('x', 150, 5)).rowWeights[0]).toBe(ROW_WEIGHT_MAX)
  })

  it('weighs equal loads equally, whatever the row or the day (the clock-change Sunday too)', () => {
    const { rowWeights } = layoutOf([...sequence('a', 3, 30, '2026-11-24'), ...sequence('b', 3, 30, '2026-12-06'), task('u', { date: '2026-12-15' }), task('v', { date: '2026-12-15' })])
    expect(rowWeights[0]).toBe(rowWeights[1])
    const dst = computeWeekLayout(weeksFrom('2026-10-25', 1), itemsByDay(sequence('d', 3, 30, '2026-10-25')), TIMELINE_RANGES.full)
    const plain = computeWeekLayout(weeksFrom('2026-10-25', 1), itemsByDay(sequence('d', 3, 30, '2026-10-24')), TIMELINE_RANGES.full)
    expect(dst).toEqual({ rowWeights: plain.rowWeights, colWeights: [...plain.colWeights.slice(0, 5), plain.colWeights[6], plain.colWeights[5]], rowFloorsPx: plain.rowFloorsPx })
  })

  it('counts only the tasks it is given (the folder filter is applied before)', () => {
    const work = sequence('w', 10, 5).map((i) => ({ ...i, folderId: 'work' }))
    const all = layoutOf([...work, timed('g', '10:00')])
    const filtered = layoutOf([...work, timed('g', '10:00')].filter((i) => i.folderId === 'general'))
    expect(filtered.rowWeights[0]).toBeLessThan(all.rowWeights[0])
    expect(filtered).toEqual(layoutOf([timed('g', '10:00')]))
  })

  it('counts a strip line as the px weeks.css draws it (line + gap), and a block as its elastic demand', () => {
    const css = readStyle('weeks.css')
    const px = (name: string) => Number(new RegExp(`${name}:\\s*(\\d+)px`).exec(css)?.[1])
    expect(ALLDAY_LINE_PX).toBe(px('--allday-line') + px('--allday-gap'))
    expect(elasticDemandPx([timed('a', '10:00', 60)], DAY)).toBeCloseTo(MIN_BLOCK_PX)
    expect(layoutOf([task('u')]).rowWeights[0]).toBeGreaterThan(EMPTY_ROW_WEIGHT)
  })
})

describe('computeWeekLayout columns (spec §6.3)', () => {
  it('widens a weekday with 3 overlapping columns over an empty weekday, and over one with a single column', () => {
    const { colWeights } = layoutOf([timed('a', '09:00'), timed('b', '09:15'), timed('c', '09:30'), timed('x', '09:00', 60, { date: '2026-11-26' })])
    expect(colWeights[2]).toBeGreaterThan(colWeights[3])
    expect(colWeights[3]).toBeGreaterThan(colWeights[4])
    expect(colWeights[4]).toBe(COL_WEIGHT_EMPTY)
  })

  it('caps the widest weekday at COL_WEIGHT_MAX (30 overlapping tasks in one hour)', () => {
    const crowd = Array.from({ length: 30 }, (_, i) => timed(`c${i}`, `09:${pad((i * 2) % 56)}`, 5, { title: 'un título muy largo que nunca cabe en un bloque' }))
    const { colWeights } = layoutOf(crowd)
    expect(colWeights[2]).toBe(COL_WEIGHT_MAX)
    expect(Math.max(...colWeights)).toBe(COL_WEIGHT_MAX)
  })

  it('widens a weekday with long titles (timed or all day) over one with short titles', () => {
    const short = layoutOf([task('a', { title: 'Pan' })]).colWeights[2]
    const long = layoutOf([task('a', { title: 'Llamar al banco por la hipoteca' })]).colWeights[2]
    expect(long).toBeGreaterThan(short)
    expect(short).toBeGreaterThan(COL_WEIGHT_EMPTY)
  })

  it('looks at the weekday across every visible row', () => {
    const { colWeights } = layoutOf([timed('a', '09:00', 60, { date: '2026-12-09' }), timed('b', '09:30', 60, { date: '2026-12-09' })])
    expect(colWeights[2]).toBeGreaterThan(COL_WEIGHT_EMPTY)
    expect(layoutOf([timed('a', '09:00', 60, { date: '2026-12-09' }), timed('b', '09:30', 60, { date: '2026-12-09' })], 1).colWeights[2]).toBe(COL_WEIGHT_EMPTY)
  })

  it('weighs equal weekdays equally', () => {
    const { colWeights } = layoutOf([timed('a', '09:00', 60, { date: '2026-11-23' }), timed('b', '09:00', 60, { date: '2026-11-29' })])
    expect(colWeights[0]).toBe(colWeights[6])
  })
})

describe('weekTracks', () => {
  it('writes the weights as shrinkable fr tracks', () => {
    expect(weekTracks([1, 1.234])).toBe('minmax(0, 1.00fr) minmax(0, 1.23fr)')
  })
})

describe('row floors (a light row keeps its day number, its whole strip and some timeline)', () => {
  const untimed = (id: string, date: DateKey = WED) => task(id, { date, order: 0 })

  it('the cell chrome matches weeks.css and base.css: borders, padding, the day number and the gap after it', () => {
    const weeks = readStyle('weeks.css')
    const cellPadding = Number(/\.week-cell \{ padding: (\d+)px/.exec(weeks)?.[1])
    const dayNum = Number(/\.week-cell \.day-num \{[^}]*height: (\d+)px/.exec(weeks)?.[1])
    const gap = Number(/\.week-cell \{[^}]*gap: (\d+)px/.exec(weeks)?.[1])
    const border = Number(/\.cell \{[^}]*border: (\d+)px solid/.exec(readStyle('base.css'))?.[1])
    expect(CELL_CHROME_PX).toBe(2 * border + 2 * cellPadding + dayNum + gap)
    expect(MIN_TIMELINE_PX).toBe(MIN_BLOCK_PX)
  })

  it('is the chrome, the strip with its gap and the least timeline: a strip of three lines asks the most', () => {
    const { rowFloorsPx } = layoutOf([untimed('a'), untimed('b'), untimed('c'), untimed('x', '2026-12-02')])
    expect(rowFloorsPx).toEqual([
      CELL_CHROME_PX + ALLDAY_MAX_LINES * ALLDAY_LINE_PX + MIN_TIMELINE_PX,
      CELL_CHROME_PX + ALLDAY_LINE_PX + MIN_TIMELINE_PX,
      CELL_CHROME_PX + MIN_TIMELINE_PX,
    ])
  })

  it('counts the strip lines a row draws, capped as WeekRow caps them, whatever its timed tasks', () => {
    const many = Array.from({ length: 6 }, (_, i) => untimed(`u${i}`))
    expect(layoutOf([...many, ...sequence('s', 25, 5)]).rowFloorsPx[0]).toBe(CELL_CHROME_PX + ALLDAY_MAX_LINES * ALLDAY_LINE_PX + MIN_TIMELINE_PX)
  })

  it('writes the rows as fr shares with their floor, each floor at most an even split of the room so they always fit', () => {
    const tracks = weekRowTracks({ rowWeights: [3, 1.234], colWeights: [], rowFloorsPx: [41, 98] }, '100% - 6px')
    expect(tracks).toBe('minmax(min(41px, calc((100% - 6px) / 2)), 3.00fr) minmax(min(98px, calc((100% - 6px) / 2)), 1.23fr)')
  })
})

describe('itemsByDay', () => {
  it('groups dated tasks by day and leaves the undated out', () => {
    const map = itemsByDay([task('a'), task('b', { date: '2026-11-26' }), task('c'), task('n', { date: null })])
    expect(map.get(WED)?.map((i) => i.id)).toEqual(['a', 'c'])
    expect(map.get('2026-11-26')?.map((i) => i.id)).toEqual(['b'])
    expect(map.size).toBe(2)
  })
})
