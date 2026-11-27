import { useMemo } from 'react'
import { dayDropId } from '../../dnd/resolveDrop'
import { useDropTarget } from '../../dnd/useDropTarget'
import { dueLabel, proximity } from '../../domain/proximity'
import type { DateKey, Item } from '../../domain/types'
import { cellLabel } from '../DayCell'
import { TaskBlock } from '../TaskBlock'
import { DayTimeline } from './DayTimeline'
import type { TimelineRange } from './timelineLayout'

interface Props {
  dateKey: DateKey
  isToday: boolean
  /** The day's visible tasks, already in display order. */
  items: Item[]
  today: DateKey
  range: TimelineRange
  /** Roving tabindex: 0 for the grid's single tab stop, -1 for the rest. */
  tabIndex: 0 | -1
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
}

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** The day number, with the month when it is the 1st (rows cross month boundaries). */
const dayText = (key: DateKey) => {
  const day = Number(key.slice(8))
  return day === 1 ? `1 ${SHORT_MONTHS[Number(key.slice(5, 7)) - 1]}` : String(day)
}

/**
 * One day of a week row: number, an all-day strip on top and the timeline below. The cell is the day's drop
 * target; the strip and the timeline are separate elements so each can take its own drop target later.
 */
export function WeekDayCell({ dateKey, isToday, items, today, range, tabIndex, onOpenDay, onOpenTask }: Props) {
  const drop = useDropTarget(dayDropId(dateKey))
  const { allDay, timed } = useMemo(
    () => ({ allDay: items.filter((i) => !i.start), timed: items.filter((i) => i.start) }),
    [items],
  )
  const pending = items.filter((i) => !i.done).length
  const due = proximity(dateKey, today, pending > 0) > 0 ? dueLabel(dateKey, today) : ''
  const classes = ['cell', 'week-cell', items.length > 0 ? 'busy' : 'empty', isToday ? 'today' : '', drop.isOver ? 'drop-over' : '']
    .filter(Boolean)
    .join(' ')
  return (
    <div
      ref={drop.ref}
      {...drop.attrs}
      role="gridcell"
      data-date={dateKey}
      className={classes}
      tabIndex={tabIndex}
      aria-label={cellLabel(dateKey, items.length, pending, due)}
      aria-current={isToday ? 'date' : undefined}
      onClick={(e) => onOpenDay(dateKey, e.currentTarget)}
    >
      <span className="day-num">
        {dayText(dateKey)}
        {isToday && <span className="today-label"> hoy</span>}
      </span>
      {allDay.length > 0 && (
        <div className="allday-strip" data-testid="allday-strip">
          {allDay.map((item) => (
            <TaskBlock key={item.id} item={item} onOpen={onOpenTask} isTabStop={tabIndex === 0} />
          ))}
        </div>
      )}
      <div className="week-scroll">
        <DayTimeline items={timed} range={range} onOpenTask={onOpenTask} isTabStop={tabIndex === 0} />
      </div>
    </div>
  )
}
