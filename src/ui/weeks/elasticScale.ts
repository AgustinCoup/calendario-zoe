import type { Item } from '../../domain/types'
import { timedSpans } from './timelineLayout'
import type { Span, TimelineRange } from './timelineLayout'

/** The scale is piecewise linear over segments this long (minutes from the range start). */
export const SEGMENT_MIN = 5
/** One line of a block's title: what every timed block asks for, whatever its duration. */
export const MIN_BLOCK_PX = 16
/**
 * The share of a row's height kept for time itself, evenly per minute, when the blocks' needs do not fit (demand ≥
 * height): however crowded, free time shrinks but never vanishes (spec §6.4), so the scale stays strictly
 * increasing and every hour can be aimed at.
 */
export const FREE_FLOOR_SHARE = 0.2

/**
 * Spec tanda 3 §6.4: the vertical position of a minute on a week row's timelines. Not linear: stretches with
 * tasks get height, empty ones shrink, order and continuity are kept.
 */
export interface ElasticScale {
  range: TimelineRange
  /** Cumulative fraction (0-1) at each segment boundary: the first is 0, the last 1. */
  stops: readonly number[]
  segmentMin: number
}

/** The minutes of each segment: SEGMENT_MIN each, the last one shorter when the range does not divide evenly. */
function segmentMinutes(range: TimelineRange): number[] {
  const count = Math.max(1, Math.ceil((range.endMin - range.startMin) / SEGMENT_MIN))
  return Array.from({ length: count }, (_, i) => Math.max(0, Math.min(SEGMENT_MIN, range.endMin - range.startMin - i * SEGMENT_MIN)))
}

const totalOf = (sizes: readonly number[]) => sizes.reduce((sum, size) => sum + size, 0)

/** Running fractions of `sizes` (all ≥ 0, sum > 0), from 0 to exactly 1. */
function stopsOf(sizes: readonly number[]): number[] {
  const total = totalOf(sizes)
  let running = 0
  const inner = sizes.slice(0, -1).map((size) => (running += size) / total)
  return [0, ...inner, 1]
}

export const linearScale = (range: TimelineRange): ElasticScale => ({
  range,
  stops: stopsOf(segmentMinutes(range)),
  segmentMin: SEGMENT_MIN,
})

/**
 * What each segment needs (px) for the drawn spans to be readable: each span (cut at the range, or pinned to its
 * edge) asks MIN_BLOCK_PX over its minutes, i.e. MIN_BLOCK_PX / minutes px per minute; a segment takes the largest
 * ask covering it times its own minutes. Overlapping spans thus share one height; shorter ones ask more.
 */
function segmentNeeds(spans: readonly Span[], range: TimelineRange, minutes: readonly number[]): number[] {
  const rates = minutes.map(() => 0)
  for (const span of spans) {
    const ask = MIN_BLOCK_PX / (span.end - span.start)
    const first = Math.floor((span.start - range.startMin) / SEGMENT_MIN)
    const last = Math.ceil((span.end - range.startMin) / SEGMENT_MIN)
    for (let i = first; i < last; i++) rates[i] = Math.max(rates[i], ask)
  }
  return minutes.map((m, i) => rates[i] * m)
}

/**
 * The height (px) the timed tasks of `timed` need on a timeline of `range` for every block to get its title line:
 * the demand `buildElasticScale` weighs against the height it has. 0 without timed tasks. Spec §6.2 sizes the
 * week rows with it.
 */
export const elasticDemandPx = (timed: readonly Item[], range: TimelineRange): number =>
  totalOf(segmentNeeds(timedSpans(timed, range), range, segmentMinutes(range)))

/**
 * The scale of one week row, from the timed tasks of its seven days and the height (px) its timelines have.
 * Each drawn block (`timedSpans`: cut at the range, or pinned to its edge) asks MIN_BLOCK_PX over its span
 * (`segmentNeeds`; their sum is `elasticDemandPx`). If the needs fit (demand < height): every block gets its full ask and the leftover (> 0) is spread evenly per minute over the
 * whole range, so free time reads proportional. They do not (demand ≥ height, `≥` so an exact fit never leaves free
 * time at 0 px): they get the height less FREE_FLOOR_SHARE of it, all shrunk by one factor (never a scroll), and
 * the floor is spread per minute. Either way every segment keeps some height: strictly increasing, invertible.
 * Across that crossover the blocks jump down to about 80 % of their ask: accepted, since continuity is owed along the
 * minutes of one scale, not between rows of different load. No height (unmeasured, jsdom) or no task: linear.
 */
export function buildElasticScale(timed: readonly Item[], range: TimelineRange, heightPx: number): ElasticScale {
  const spans = timedSpans(timed, range)
  if (heightPx <= 0 || spans.length === 0) return linearScale(range)
  const minutes = segmentMinutes(range)
  const needs = segmentNeeds(spans, range, minutes)
  const demand = totalOf(needs)
  const room = heightPx * (1 - FREE_FLOOR_SHARE)
  const isOverDemand = demand >= heightPx
  const fitted = isOverDemand ? needs.map((need) => need * (room / demand)) : needs
  const spare = (heightPx - (isOverDemand ? room : demand)) / (range.endMin - range.startMin)
  return { range, stops: stopsOf(fitted.map((need, i) => need + spare * minutes[i])), segmentMin: SEGMENT_MIN }
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

/** The fraction (0-1) of the timeline's height where `minute` sits; minutes outside the range clamp to its ends. */
export function scaleAt(scale: ElasticScale, minute: number): number {
  const { range, stops, segmentMin } = scale
  const offset = clamp(minute - range.startMin, 0, range.endMin - range.startMin)
  const i = Math.min(Math.floor(offset / segmentMin), stops.length - 2)
  const length = Math.min(segmentMin, range.endMin - range.startMin - i * segmentMin)
  const within = length > 0 ? (offset - i * segmentMin) / length : 0
  return stops[i] + (stops[i + 1] - stops[i]) * within
}

/** The minute (unrounded) drawn at `fraction` of the timeline's height (a zero-width segment answers its start). */
export function unscaleAt(scale: ElasticScale, fraction: number): number {
  const { range, stops, segmentMin } = scale
  const f = clamp(fraction, 0, 1)
  const i = Math.max(0, stops.findIndex((stop, k) => k > 0 && stop >= f) - 1)
  const length = Math.min(segmentMin, range.endMin - range.startMin - i * segmentMin)
  const width = stops[i + 1] - stops[i]
  const within = width > 0 ? (f - stops[i]) / width : 0
  return range.startMin + i * segmentMin + within * length
}
