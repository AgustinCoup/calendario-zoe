import { useRef } from 'react'
import type { DateKey, Item } from '../domain/types'
import { TaskBlock } from './TaskBlock'
import { useFitCount } from './useFitCount'

const HEAVY_THRESHOLD = 0.55

interface Props {
  dateKey: DateKey
  inMonth: boolean
  isToday: boolean
  items: Item[]
  spanCols: number
  hidden: boolean
  heat: number
  /** Injected in tests; measured with ResizeObserver when omitted. */
  fitCount?: number
  onOpenDay: (key: DateKey) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
}

export function DayCell(props: Props) {
  const { dateKey, inMonth, isToday, items, spanCols, hidden, heat, onOpenDay, onOpenTask } = props
  const listRef = useRef<HTMLDivElement>(null)
  const measured = useFitCount(listRef, items.length)
  const fit = Math.min(props.fitCount ?? measured, items.length)
  const hiddenCount = items.length - fit

  const classes = [
    'cell',
    inMonth ? '' : 'off',
    items.length > 0 ? 'busy' : 'empty',
    isToday ? 'today' : '',
    heat > HEAVY_THRESHOLD ? 'heavy' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const style: Record<string, string | number> = {}
  if (items.length > 0) style['--heat'] = heat.toFixed(2)
  if (spanCols > 1) style.gridColumn = `span ${spanCols}`
  if (hidden) style.display = 'none'

  return (
    <div
      role="gridcell"
      data-date={dateKey}
      className={classes}
      style={style}
      onClick={() => onOpenDay(dateKey)}
    >
      <span className="day-num">
        {Number(dateKey.slice(8))}
        {isToday && <span className="today-label"> hoy</span>}
      </span>
      <div className="cell-items" ref={listRef}>
        {items.slice(0, fit).map((item) => (
          <TaskBlock key={item.id} item={item} onOpen={onOpenTask} />
        ))}
        {hiddenCount > 0 && (
          <button
            type="button"
            className="more"
            onClick={(e) => {
              e.stopPropagation()
              onOpenDay(dateKey)
            }}
          >
            {`+${hiddenCount} más`}
          </button>
        )}
      </div>
    </div>
  )
}
