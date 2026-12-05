import { useContext, useMemo } from 'react'
import type { CSSProperties, Ref } from 'react'
import { dayDropId } from '../../dnd/resolveDrop'
import { useDropTarget } from '../../dnd/useDropTarget'
import type { WeekDropData } from '../../dnd/weekDrag'
import { WeekDragContext } from '../../dnd/WeekDragContext'
import { clampDuration, toMinutes } from '../../domain/duration'
import { blendTone } from '../../domain/colorMix'
import { dueLabel, proximity } from '../../domain/proximity'
import type { DateKey, Item } from '../../domain/types'
import { baseColors, cellLabel } from '../DayCell'
import { useFolders } from '../FoldersContext'
import { folderColorOf } from '../folderColors'
import { useThemeColors } from '../../theme/ThemeContext'
import { MoreButton } from '../MoreButton'
import { TaskBlock } from '../TaskBlock'
import { DayTimeline } from './DayTimeline'
import type { ElasticScale } from './elasticScale'

interface Props {
  dateKey: DateKey
  isToday: boolean
  /** The day's visible tasks, already in display order. */
  items: Item[]
  today: DateKey
  /** The row's elastic scale (and its range), shared by the seven days. */
  scale: ElasticScale
  /** The row's timeline height in px (0 until measured). */
  heightPx: number
  /** Lines of the all-day strip, the same for the whole row (0: no strip). */
  allDayLines: number
  /** Set on one day of the row: the row measures its timelines' height there. */
  measureRef?: Ref<HTMLDivElement>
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
 * One day of a week row: number, an all-day strip on top and the timeline below, nothing scrolls (spec §6.1). The
 * strip is as tall as the row's busiest one; a day with more than fits shows one line less and a "+N más" that
 * opens the day (spec §6.7). The cell is the day's drop target.
 */
export function WeekDayCell(props: Props) {
  const { dateKey, isToday, items, today, scale, heightPx, allDayLines, measureRef, tabIndex, onOpenDay, onOpenTask } = props
  const { target, durationMin, stepMin } = useContext(WeekDragContext)
  // The range, its scale and the view's step ride on the drop target: hours to aim at, where drawn, at what precision.
  const dropData = useMemo(() => ({ week: scale.range, scale, stepMin }) satisfies WeekDropData, [scale, stepMin])
  const drop = useDropTarget(dayDropId(dateKey), false, dropData)
  const aimed = target?.date === dateKey ? target : null
  const ghost = aimed?.start ? { start: aimed.start, durationMin: clampDuration(toMinutes(aimed.start), durationMin) } : null
  const { allDay, timed } = useMemo(
    () => ({ allDay: items.filter((i) => !i.start), timed: items.filter((i) => i.start) }),
    [items],
  )
  const isCrowded = allDay.length > allDayLines
  const shownAllDay = isCrowded ? allDay.slice(0, allDayLines - 1) : allDay
  const folders = useFolders()
  const theme = useThemeColors()
  const pendingItems = items.filter((i) => !i.done)
  const pending = pendingItems.length
  const due = proximity(dateKey, today, pending > 0) > 0 ? dueLabel(dateKey, today) : ''
  const classes = ['cell', 'week-cell', items.length > 0 ? 'busy' : 'empty', isToday ? 'today' : '', drop.isOver ? 'drop-over' : '']
    .filter(Boolean)
    .join(' ')
  // The month's day colour (tone by folders, body by load, sharpness by date): the same helpers as DayCell.
  const style: Record<string, string> = {}
  if (items.length > 0) {
    const { background, foreground } = baseColors(items.length, pending, blendTone(pendingItems.map((i) => folderColorOf(i, folders, theme))), proximity(dateKey, today, pending > 0), theme)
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
      {allDayLines > 0 && (
        <div className="allday-strip" data-testid="allday-strip" style={{ '--allday-lines': allDayLines } as CSSProperties}>
          {shownAllDay.map((item) => (
            <TaskBlock key={item.id} item={item} onOpen={onOpenTask} isTabStop={tabIndex === 0} />
          ))}
          {isCrowded && <MoreButton dateKey={dateKey} count={allDay.length - shownAllDay.length} isTabStop={tabIndex === 0} onOpenDay={onOpenDay} />}
        </div>
      )}
      <DayTimeline items={timed} scale={scale} heightPx={heightPx} onOpenTask={onOpenTask} isTabStop={tabIndex === 0} ghost={ghost} measureRef={measureRef} />
    </div>
  )
}
