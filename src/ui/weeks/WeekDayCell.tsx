import { useContext, useMemo } from 'react'
import { dayDropId } from '../../dnd/resolveDrop'
import { useDropTarget } from '../../dnd/useDropTarget'
import { WeekDragContext } from '../../dnd/WeekDragContext'
import { clampDuration, toMinutes } from '../../domain/duration'
import { blendTone } from '../../domain/colorMix'
import { dueLabel, proximity } from '../../domain/proximity'
import type { DateKey, Item } from '../../domain/types'
import { baseColors, cellLabel } from '../DayCell'
import { useFolders } from '../FoldersContext'
import { folderColorOf } from '../folderColors'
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
  // The range rides on the drop target: it tells the drag shell this cell has hours to aim at.
  const drop = useDropTarget(dayDropId(dateKey), false, useMemo(() => ({ week: range }), [range]))
  const { target, isKeyboard, durationMin } = useContext(WeekDragContext)
  const aimed = target?.date === dateKey ? target : null
  const ghost = aimed?.start ? { start: aimed.start, durationMin: clampDuration(toMinutes(aimed.start), durationMin) } : null
  const { allDay, timed } = useMemo(
    () => ({ allDay: items.filter((i) => !i.start), timed: items.filter((i) => i.start) }),
    [items],
  )
  const folders = useFolders()
  const pendingItems = items.filter((i) => !i.done)
  const pending = pendingItems.length
  const due = proximity(dateKey, today, pending > 0) > 0 ? dueLabel(dateKey, today) : ''
  const classes = ['cell', 'week-cell', items.length > 0 ? 'busy' : 'empty', isToday ? 'today' : '', drop.isOver ? 'drop-over' : '']
    .filter(Boolean)
    .join(' ')
  // The month's day colour (tone by folders, body by load, sharpness by date): the same helpers as DayCell.
  const style: Record<string, string> = {}
  if (items.length > 0) {
    const { background, foreground } = baseColors(items.length, pending, blendTone(pendingItems.map((i) => folderColorOf(i, folders))), proximity(dateKey, today, pending > 0))
    style['--bgc'] = background
    style.color = foreground
  }
  return (
    <div
      ref={drop.ref}
      {...drop.attrs}
      role="gridcell"
      data-date={dateKey}
      className={classes}
      style={style}
      tabIndex={tabIndex}
      aria-label={cellLabel(dateKey, items.length, pending, due)}
      aria-current={isToday ? 'date' : undefined}
      onClick={(e) => onOpenDay(dateKey, e.currentTarget)}
    >
      <span className="day-num">
        {dayText(dateKey)}
        {isToday && <span className="today-label"> hoy</span>}
      </span>
      {aimed && aimed.start === null && <div className="drop-ghost allday" aria-hidden="true" />}
      {allDay.length > 0 && (
        <div className="allday-strip" data-testid="allday-strip" tabIndex={-1}>
          {allDay.map((item) => (
            <TaskBlock key={item.id} item={item} onOpen={onOpenTask} isTabStop={tabIndex === 0} />
          ))}
        </div>
      )}
      {/* tabIndex -1: a scrolling region would otherwise be a Tab stop of its own in some browsers */}
      <div className="week-scroll" tabIndex={-1}>
        <DayTimeline items={timed} range={range} onOpenTask={onOpenTask} isTabStop={tabIndex === 0} ghost={ghost} revealGhost={isKeyboard} />
      </div>
    </div>
  )
}
