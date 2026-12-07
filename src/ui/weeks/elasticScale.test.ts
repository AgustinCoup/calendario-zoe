import { describe, expect, it } from 'vitest'
import type { Item } from '../../domain/types'
import { FREE_FLOOR_SHARE, MIN_BLOCK_PX, SEGMENT_MIN, buildElasticScale, elasticDemandPx, linearScale, scaleAt, unscaleAt } from './elasticScale'
import { TIMELINE_RANGES } from './timelineLayout'

const DAY = TIMELINE_RANGES.day
const FULL = TIMELINE_RANGES.full
const SPAN = DAY.endMin - DAY.startMin

const task = (id: string, start?: string, durationMin?: number, date = '2026-11-25'): Item => ({
  id, title: id, date, folderId: 'general', done: false, createdAt: 1, start, durationMin,
})
const minutesOf = (hh: number, mm = 0) => hh * 60 + mm
const pad = (n: number) => String(n).padStart(2, '0')
const clock = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
/** Drawn height (px) of `start`-`end` on a timeline `heightPx` tall. */
const px = (scale: ReturnType<typeof linearScale>, start: number, end: number, heightPx: number) =>
  (scaleAt(scale, end) - scaleAt(scale, start)) * heightPx

describe('linearScale', () => {
  it('has one stop per segment boundary, from 0 to 1, proportional to time', () => {
    const scale = linearScale(DAY)
    expect(scale.segmentMin).toBe(SEGMENT_MIN)
    expect(scale.stops).toHaveLength(SPAN / SEGMENT_MIN + 1)
    expect(scale.stops[0]).toBe(0)
    expect(scale.stops.at(-1)).toBe(1)
    expect(scaleAt(scale, minutesOf(15))).toBeCloseTo((minutesOf(15) - DAY.startMin) / SPAN)
  })

  it('clamps minutes outside the range to its ends', () => {
    const scale = linearScale(DAY)
    expect(scaleAt(scale, 0)).toBe(0)
    expect(scaleAt(scale, 2000)).toBe(1)
    expect(unscaleAt(scale, -0.5)).toBe(DAY.startMin)
    expect(unscaleAt(scale, 1.5)).toBe(DAY.endMin)
  })
})

describe('buildElasticScale', () => {
  it('is linear with no tasks, no height, or an unmeasured (0 px) timeline', () => {
    expect(buildElasticScale([], DAY, 400).stops).toEqual(linearScale(DAY).stops)
    expect(buildElasticScale([task('a', '10:00', 15)], DAY, 0).stops).toEqual(linearScale(DAY).stops)
    expect(buildElasticScale([task('a', '10:00', 15)], DAY, -5).stops).toEqual(linearScale(DAY).stops)
  })

  it('ignores untimed tasks', () => {
    expect(buildElasticScale([task('a')], DAY, 400).stops).toEqual(linearScale(DAY).stops)
  })

  it('gives a 15-minute task on a 200 px row at least one title line (16 px)', () => {
    const scale = buildElasticScale([task('a', '10:00', 15)], DAY, 200)
    // Linear, it would get 200 * 15 / 1080 = 2.8 px.
    expect(px(scale, minutesOf(10), minutesOf(10, 15), 200)).toBeGreaterThanOrEqual(MIN_BLOCK_PX - 1e-9)
  })

  it('gives an off-grid 10:07 / 37 min task its 16 px too (segments it only partly covers)', () => {
    const scale = buildElasticScale([task('a', '10:07', 37)], DAY, 200)
    expect(px(scale, minutesOf(10, 7), minutesOf(10, 44), 200)).toBeGreaterThanOrEqual(MIN_BLOCK_PX - 1e-9)
  })

  it('shrinks the empty stretches but keeps them, in order and proportional to their time', () => {
    const scale = buildElasticScale([task('a', '10:00', 15)], DAY, 200)
    const emptyMorning = px(scale, minutesOf(6), minutesOf(9), 200)
    const linearMorning = (180 / SPAN) * 200
    expect(emptyMorning).toBeGreaterThan(0)
    expect(emptyMorning).toBeLessThan(linearMorning)
    // Two free stretches of the same length get the same height.
    expect(px(scale, minutesOf(12), minutesOf(15), 200)).toBeCloseTo(emptyMorning)
    expect(scaleAt(scale, minutesOf(9))).toBeLessThan(scaleAt(scale, minutesOf(10)))
  })

  it('gives each segment the largest ask covering it (overlapping tasks share one height)', () => {
    const scale = buildElasticScale([task('long', '10:00', 60), task('short', '10:00', 15)], DAY, 300)
    expect(px(scale, minutesOf(10), minutesOf(10, 15), 300)).toBeGreaterThanOrEqual(MIN_BLOCK_PX - 1e-9)
    expect(px(scale, minutesOf(10), minutesOf(11), 300)).toBeGreaterThanOrEqual(MIN_BLOCK_PX)
  })

  it('fits an over-demand exactly (30 overlapping 5-minute tasks in one hour on a 180 px row): stops end at 1, no NaN', () => {
    const crowd = Array.from({ length: 30 }, (_, i) => task(`t${i}`, clock(minutesOf(9) + (i * 2) % 56), 5))
    const scale = buildElasticScale(crowd, DAY, 180)
    expect(scale.stops.every((s) => Number.isFinite(s))).toBe(true)
    expect(scale.stops[0]).toBe(0)
    expect(scale.stops.at(-1)).toBeCloseTo(1, 12)
    // The blocks shrank by one factor into what the free-time floor leaves: the hour holds that and its own floor share.
    const floorPerMin = (FREE_FLOOR_SHARE * 180) / SPAN
    expect(px(scale, minutesOf(9), minutesOf(10), 180)).toBeCloseTo((1 - FREE_FLOOR_SHARE) * 180 + 60 * floorPerMin)
    expect(Number.isFinite(unscaleAt(scale, 0.5))).toBe(true)
  })

  it('never squeezes free time to nothing (spec §6.4: "todo se reduce de forma pareja"): strictly increasing and continuous', () => {
    const crowd = Array.from({ length: 30 }, (_, i) => task(`t${i}`, clock(minutesOf(9) + (i * 2) % 56), 5))
    const scale = buildElasticScale(crowd, DAY, 180)
    for (let i = 1; i < scale.stops.length; i++) expect(scale.stops[i]).toBeGreaterThan(scale.stops[i - 1])
    // Free time keeps its floor share of the height, spread evenly: 18:00-21:00 is 3/18 of that share.
    expect(px(scale, minutesOf(18), minutesOf(21), 180)).toBeCloseTo((FREE_FLOOR_SHARE * 180 * 180) / SPAN)
    for (let m = DAY.startMin; m <= DAY.endMin; m += 1) expect(unscaleAt(scale, scaleAt(scale, m))).toBeCloseTo(m, 6)
    // The bottom of the timeline is 24:00, not the start of the last free stretch.
    expect(unscaleAt(scale, 0.999)).toBeGreaterThan(minutesOf(23))
  })

  describe('the floor engages only when the needs do not fit (demand ≥ height)', () => {
    // Four distinct 15-minute slots ask 4 × 16 = 64 px.
    const slots = ['08:00', '11:00', '14:00', '17:00'].map((start, i) => task(`s${i}`, start, 15))
    const increasing = (scale: ReturnType<typeof linearScale>) =>
      scale.stops.every((stop, i) => i === 0 || stop > scale.stops[i - 1])
    const blocksOf = (scale: ReturnType<typeof linearScale>, height: number) =>
      ['08:00', '11:00', '14:00', '17:00'].map((start) => {
        const from = minutesOf(Number(start.slice(0, 2)))
        return px(scale, from, from + 15, height)
      })

    it('a row whose needs fit keeps every block at 16 px, even at 90 % of its height, with free time > 0', () => {
      const height = 64 / 0.9
      const scale = buildElasticScale(slots, DAY, height)
      for (const block of blocksOf(scale, height)) expect(block).toBeGreaterThanOrEqual(MIN_BLOCK_PX - 1e-9)
      expect(px(scale, minutesOf(18), minutesOf(21), height)).toBeGreaterThan(0)
      expect(increasing(scale)).toBe(true)
    })

    it('an exact fit (needs = height) still keeps free time: strictly increasing', () => {
      const scale = buildElasticScale(slots, DAY, 64)
      expect(increasing(scale)).toBe(true)
      expect(px(scale, minutesOf(18), minutesOf(21), 64)).toBeGreaterThan(0)
    })

    it('an over-demanded row shrinks its blocks and still fills exactly its height', () => {
      const scale = buildElasticScale(slots, DAY, 60)
      for (const block of blocksOf(scale, 60)) expect(block).toBeLessThan(MIN_BLOCK_PX)
      expect(px(scale, minutesOf(6), minutesOf(24), 60)).toBeCloseTo(60)
      expect(increasing(scale)).toBe(true)
    })

    it('elasticDemandPx is the demand the scale compares with its height (the crossover sits exactly there)', () => {
      const demand = elasticDemandPx(slots, DAY)
      expect(demand).toBeCloseTo(64)
      for (const block of blocksOf(buildElasticScale(slots, DAY, demand + 1e-6), demand + 1e-6)) expect(block).toBeCloseTo(MIN_BLOCK_PX)
      for (const block of blocksOf(buildElasticScale(slots, DAY, demand), demand)) expect(block).toBeLessThan(MIN_BLOCK_PX)
    })
  })

  describe('elasticDemandPx', () => {
    it('is 0 with no timed task, and ignores untimed ones', () => {
      expect(elasticDemandPx([], DAY)).toBe(0)
      expect(elasticDemandPx([task('u')], DAY)).toBe(0)
    })

    it('asks more for shorter tasks, one height for overlapping ones, and cuts at the range', () => {
      expect(elasticDemandPx([task('a', '10:00', 120)], DAY)).toBeCloseTo(MIN_BLOCK_PX)
      expect(elasticDemandPx([task('a', '10:00', 15), task('b', '11:00', 15)], DAY)).toBeCloseTo(2 * MIN_BLOCK_PX)
      expect(elasticDemandPx([task('a', '10:00', 60), task('b', '10:00', 60), task('c', '10:00', 60)], DAY)).toBeCloseTo(MIN_BLOCK_PX)
      // 05:00-07:00 drawn as 06:00-07:00 on 06-24: the drawn hour asks for the line.
      expect(elasticDemandPx([task('a', '05:00', 120)], DAY)).toBeCloseTo(MIN_BLOCK_PX)
    })
  })

  it('is monotone and invertible', () => {
    const scale = buildElasticScale([task('a', '08:30', 15), task('b', '13:07', 37), task('c', '20:00', 120)], DAY, 260)
    let previous = -1
    for (let m = DAY.startMin; m <= DAY.endMin; m += 1) {
      const f = scaleAt(scale, m)
      expect(f).toBeGreaterThan(previous)
      previous = f
      expect(unscaleAt(scale, f)).toBeCloseTo(m, 6)
    }
    for (let f = 0; f <= 1; f += 0.01) expect(scaleAt(scale, unscaleAt(scale, f))).toBeCloseTo(f, 9)
  })

  it('works on the full day and on 08-20, cutting the asks at the range', () => {
    const full = buildElasticScale([task('a', '00:00', 15)], FULL, 200)
    expect(px(full, 0, 15, 200)).toBeGreaterThanOrEqual(MIN_BLOCK_PX - 1e-9)
    const work = TIMELINE_RANGES.work
    // 19:50-20:20 is drawn 19:50-20:00: its 10 visible minutes ask the 16 px.
    const cut = buildElasticScale([task('a', '19:50', 30)], work, 200)
    expect(px(cut, minutesOf(19, 50), minutesOf(20), 200)).toBeGreaterThanOrEqual(MIN_BLOCK_PX - 1e-9)
  })

  it('makes a task pinned before a Fixed range ask over its pinned span', () => {
    const scale = buildElasticScale([task('early', '03:00', 60)], DAY, 200)
    expect(px(scale, DAY.startMin, DAY.startMin + 15, 200)).toBeGreaterThanOrEqual(MIN_BLOCK_PX - 1e-9)
  })

  it.each(['2026-03-29', '2026-10-25'])('treats the clock-change Sunday %s like any day (pure minutes)', (date) => {
    const tasks = (d: string) => [task('a', '02:00', 60, d), task('b', '03:00', 15, d)]
    expect(buildElasticScale(tasks(date), FULL, 300).stops).toEqual(buildElasticScale(tasks('2026-06-14'), FULL, 300).stops)
  })
})
