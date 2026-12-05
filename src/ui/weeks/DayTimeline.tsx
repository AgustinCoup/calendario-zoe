import { useMemo } from 'react'
import type { CSSProperties, Ref } from 'react'
import { toMinutes } from '../../domain/duration'
import type { Item } from '../../domain/types'
import { TaskBlock } from '../TaskBlock'
import { scaleAt } from './elasticScale'
import type { ElasticScale } from './elasticScale'
import { hourLabels, layoutTimeline, placeSpan } from './timelineLayout'

/** Where a drag would land on this day (a start and how long the dragged task lasts). */
export interface GhostSpec {
  start: string
  durationMin: number
}

interface Props {
  /** The day's timed tasks (untimed ones belong to the all-day strip). */
  items: readonly Item[]
  /** The row's scale: its range and how high each minute is drawn (shared by the seven days of the row). */
  scale: ElasticScale
  /** The row's timeline height (px), for the hour labels; 0 until measured. */
  heightPx: number
  onOpenTask: (id: string, anchor: HTMLElement) => void
  isTabStop: boolean
  ghost?: GhostSpec | null
  /** The row measures its timelines' height on one of them. */
  measureRef?: Ref<HTMLDivElement>
}

const MINUTES_PER_HOUR = 60
const toPercent = (fraction: number) => `${fraction * 100}%`

/** Every whole hour of the range, both ends included: one faint line each. */
function hourLines({ startMin, endMin }: ElasticScale['range']): number[] {
  const first = Math.ceil(startMin / MINUTES_PER_HOUR) * MINUTES_PER_HOUR
  return Array.from({ length: Math.floor((endMin - first) / MINUTES_PER_HOUR) + 1 }, (_, i) => first + i * MINUTES_PER_HOUR)
}

/**
 * The vertical line of one day, never scrolled: the whole range is always visible (spec §6.1). Hour lines and the
 * labels that have room behind; tasks as absolutely positioned blocks placed through the row's elastic scale.
 */
export function DayTimeline({ items, scale, heightPx, onOpenTask, isTabStop, ghost = null, measureRef }: Props) {
  const { range } = scale
  const blocks = useMemo(() => layoutTimeline(items, range, scale), [items, range, scale])
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const lines = useMemo(() => hourLines(range), [range])
  const labels = useMemo(() => hourLabels(scale, heightPx), [scale, heightPx])
  const ghostStyle = (spec: GhostSpec): CSSProperties => {
    // Cut at the range ends; wholly outside, pinned to the nearest edge (as the blocks are).
    const { top, height } = placeSpan(toMinutes(spec.start), toMinutes(spec.start) + spec.durationMin, scale)
    return { top: toPercent(top), height: toPercent(height) }
  }
  return (
    <div ref={measureRef} className="day-timeline" data-testid="day-timeline" data-hours={(range.endMin - range.startMin) / MINUTES_PER_HOUR}>
      {lines.map((minute) => (
        <span key={minute} className="hour-line" aria-hidden="true" data-minute={minute} style={{ top: toPercent(scaleAt(scale, minute)) }} />
      ))}
      {labels.map((minute) => (
        <span key={minute} className="hour-tick" aria-hidden="true" style={{ top: toPercent(scaleAt(scale, minute)) }}>
          {String(minute / MINUTES_PER_HOUR).padStart(2, '0')}
        </span>
      ))}
      {blocks.map((b) => {
        const item = byId.get(b.id) as Item
        const placement: CSSProperties = {
          top: toPercent(b.top),
          height: toPercent(b.height),
          left: toPercent(b.column / b.columns),
          width: toPercent(1 / b.columns),
        }
        return <TaskBlock key={b.id} item={item} onOpen={onOpenTask} isTabStop={isTabStop} timeline={placement} timelineScale={scale} />
      })}
      {ghost && <div className="drop-ghost" aria-hidden="true" style={ghostStyle(ghost)} />}
    </div>
  )
}
