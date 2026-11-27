import { DURATION_MAX_MIN, DURATION_STEP_MIN, toMinutes } from '../../domain/duration'
import type { Item } from '../../domain/types'
import type { TimelineRangeName } from '../../prefs/viewPref'

/** Spec §5: a task with a start and no duration lasts an hour. */
export const DEFAULT_DURATION_MIN = 60

export interface TimelineRange {
  startMin: number
  endMin: number
}


/** `day` is the default 06:00-24:00; `full` is the whole 00:00-24:00 (spec §6). */
export const TIMELINE_RANGES: Record<TimelineRangeName, TimelineRange> = {
  day: { startMin: 6 * 60, endMin: DURATION_MAX_MIN },
  full: { startMin: 0, endMin: DURATION_MAX_MIN },
}

export interface TimelineBlock {
  id: string
  /** Fractions (0-1) of the range's height. */
  top: number
  height: number
  column: number
  columns: number
}

interface Span {
  id: string
  start: number
  end: number
}

/** The part of a task that falls inside the range; one that ends before it is pinned at the top, one step tall. */
function visibleSpan(item: Item, range: TimelineRange): Span | null {
  if (!item.start) return null
  const start = toMinutes(item.start)
  const end = Math.min(start + (item.durationMin ?? DEFAULT_DURATION_MIN), range.endMin)
  if (end <= range.startMin) return { id: item.id, start: range.startMin, end: range.startMin + DURATION_STEP_MIN }
  return { id: item.id, start: Math.max(start, range.startMin), end }
}

/**
 * Positions the timed tasks of one day. Tasks that overlap (directly or through a chain) form a cluster:
 * each takes the first free column and the whole cluster shares its widest column count. Pure minutes, so a
 * clock change (a 23- or 25-hour day) never moves anything.
 */
export function layoutTimeline(tasks: readonly Item[], range: TimelineRange): TimelineBlock[] {
  const spans = tasks
    .map((t) => visibleSpan(t, range))
    .filter((s): s is Span => s !== null)
    .sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id))
  const total = range.endMin - range.startMin
  const blocks: TimelineBlock[] = []
  let cluster: TimelineBlock[] = []
  let columnEnds: number[] = []
  let clusterEnd = -Infinity
  const close = () => {
    for (const b of cluster) b.columns = columnEnds.length
    cluster = []
    columnEnds = []
  }
  for (const s of spans) {
    if (s.start >= clusterEnd) close()
    clusterEnd = cluster.length === 0 ? s.end : Math.max(clusterEnd, s.end)
    let column = columnEnds.findIndex((end) => end <= s.start)
    if (column < 0) column = columnEnds.length
    columnEnds[column] = s.end
    const block = { id: s.id, top: (s.start - range.startMin) / total, height: (s.end - s.start) / total, column, columns: 1 }
    cluster.push(block)
    blocks.push(block)
  }
  close()
  return blocks
}
