import { useMemo, useRef } from 'react'
import { dayDropId } from '../dnd/resolveDrop'
import { useDropTarget } from '../dnd/useDropTarget'
import type { DateKey, Item } from '../domain/types'
import { heatColors } from './heatColors'
import { TaskBlock } from './TaskBlock'
import { useFitCount } from './useFitCount'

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
  /** `opener` is the element that was clicked; the day's focus returns to it. */
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
}

export function DayCell(props: Props) {
  const { dateKey, inMonth, isToday, items, spanCols, hidden, heat, onOpenDay, onOpenTask } = props
  const bodyRef = useRef<HTMLDivElement>(null)
  // A cell hidden by a spanning one is not a target: a drop there lands on the spanning cell's own day.
  const drop = useDropTarget(dayDropId(dateKey), hidden)
  const signature = useMemo(
    () => items.map((it) => `${it.id}:${it.title.length}:${it.note?.length ?? 0}:${it.time ?? ''}`).join('|'),
    [items],
  )
  const { fit: measuredFit, fullNotes, measuring } = useFitCount(bodyRef, items.length, signature)
  const shown = Math.min(props.fitCount ?? (measuring ? items.length : measuredFit), items.length)
  const hiddenCount = items.length - shown

  const classes = [
    'cell',
    inMonth ? '' : 'off',
    items.length > 0 ? 'busy' : 'empty',
    isToday ? 'today' : '',
    drop.isOver ? 'drop-over' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const style: Record<string, string | number> = {}
  if (items.length > 0) {
    const { background, foreground } = heatColors(heat)
    style['--heat'] = heat.toFixed(2)
    style['--bgc'] = background
    style.color = foreground
  }
  if (spanCols > 1) style.gridColumn = `span ${spanCols}`
  if (hidden) style.display = 'none'

  return (
    <div
      ref={drop.ref}
      {...drop.attrs}
      role="gridcell"
      data-date={dateKey}
      className={classes}
      style={style}
      tabIndex={-1}
      onClick={(e) => onOpenDay(dateKey, e.currentTarget)}
    >
      <span className="day-num">
        {Number(dateKey.slice(8))}
        {isToday && <span className="today-label"> hoy</span>}
      </span>
      <div className="cell-body" ref={bodyRef}>
        <div className={`cell-items${fullNotes ? ' full-notes' : ''}`} data-fit-list>
          {items.slice(0, shown).map((item) => (
            <TaskBlock key={item.id} item={item} onOpen={onOpenTask} />
          ))}
        </div>
        {(hiddenCount > 0 || measuring) && (
          <button
            type="button"
            className="more"
            data-fit-more
            style={hiddenCount > 0 ? undefined : { visibility: 'hidden' }}
            tabIndex={hiddenCount > 0 ? undefined : -1}
            aria-hidden={hiddenCount > 0 ? undefined : true}
            onClick={(e) => {
              e.stopPropagation()
              onOpenDay(dateKey, e.currentTarget)
            }}
          >
            {`+${hiddenCount} más`}
          </button>
        )}
      </div>
    </div>
  )
}
