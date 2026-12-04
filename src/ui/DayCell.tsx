import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useMemo, useRef } from 'react'
import { dayDropId } from '../dnd/resolveDrop'
import { useDropTarget } from '../dnd/useDropTarget'
import { parseDateKey } from '../domain/dates'
import { blendTone } from '../domain/colorMix'
import { loadBody } from '../domain/heat'
import { dueLabel, proximity } from '../domain/proximity'
import type { DateKey, Item } from '../domain/types'
import { useFolders } from './FoldersContext'
import { folderColorOf } from './folderColors'
import { THEMES, type ThemeColors } from '../theme/themes'
import { useThemeColors } from '../theme/ThemeContext'
import { textColorOn } from './contrast'
import { cellColors, dimColors } from './heatColors'
import { TaskBlock } from './TaskBlock'
import { useFitCount } from './useFitCount'

interface Props {
  dateKey: DateKey
  inMonth: boolean
  isToday: boolean
  items: Item[]
  spanCols: number
  hidden: boolean
  /** The current day; without it the colour does not sharpen as the date gets closer. */
  today?: DateKey
  /** Roving tabindex: 0 for the grid's single tab stop, -1 for the rest. */
  tabIndex?: 0 | -1
  /** Injected in tests; measured with ResizeObserver when omitted. */
  fitCount?: number
  /** `opener` is the element that was clicked; the day's focus returns to it. */
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
}

const taskCount = (n: number) => (n === 0 ? 'sin tareas' : n === 1 ? '1 tarea' : `${n} tareas`)
const pendingCount = (n: number) => (n === 1 ? '1 tarea pendiente' : `${n} tareas pendientes`)
/** The load in words (colour is not the only signal): the pending tasks, after the total when some are finished. */
const loadLabel = (count: number, pending: number) =>
  pending === 0 ? taskCount(count) : pending === count ? pendingCount(pending) : `${taskCount(count)}, ${pendingCount(pending)}`
export const cellLabel = (key: DateKey, count: number, pending: number, due: string) =>
  `${format(parseDateKey(key), "EEEE d 'de' MMMM 'de' yyyy", { locale: es })}, ${loadLabel(count, pending)}${due && `, ${due}`}`

/** Empty day: its own parchment; only finished tasks: plain parchment (text by contrast: cream on the dark theme); else the folder blend by load and date. */
export function baseColors(count: number, pendingTasks: number, tone: string, near: number, theme: ThemeColors = THEMES.forest) {
  if (count === 0) return { background: theme.empty, foreground: textColorOn(theme.empty, theme) }
  if (pendingTasks === 0) return { background: theme.parch, foreground: textColorOn(theme.parch, theme) }
  return cellColors(tone, loadBody(pendingTasks), near, theme)
}

export function DayCell(props: Props) {
  const { dateKey, inMonth, isToday, items, spanCols, hidden, today, tabIndex = -1, onOpenDay, onOpenTask } = props
  const bodyRef = useRef<HTMLDivElement>(null)
  // A cell hidden by a spanning one is not a target: a drop there lands on the spanning cell's own day.
  const drop = useDropTarget(dayDropId(dateKey), hidden)
  const signature = useMemo(
    () => items.map((it) => `${it.id}:${it.title.length}:${it.note?.length ?? 0}:${it.start ?? ''}`).join('|'),
    [items],
  )
  const { fit: measuredFit, fullNotes, measuring } = useFitCount(bodyRef, items.length, signature)
  const shown = Math.min(props.fitCount ?? (measuring ? items.length : measuredFit), items.length)
  const hiddenCount = items.length - shown

  // Colour is not the only signal: a close date with open work is also named in the accessible name.
  const pending = items.filter((it) => !it.done)
  const folders = useFolders()
  const theme = useThemeColors()
  const tone = blendTone(pending.map((it) => folderColorOf(it, folders, theme)))
  const near = today ? proximity(dateKey, today, pending.length > 0) : 0
  const due = today && near > 0 ? dueLabel(dateKey, today) : ''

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
  if (items.length > 0 || !inMonth) {
    const base = baseColors(items.length, pending.length, tone, near, theme)
    const { background, foreground } = inMonth ? base : dimColors(base.background, theme)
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
      tabIndex={tabIndex}
      aria-label={cellLabel(dateKey, items.length, pending.length, due)}
      aria-current={isToday ? 'date' : undefined}
      aria-colspan={spanCols > 1 ? spanCols : undefined}
      onClick={(e) => onOpenDay(dateKey, e.currentTarget)}
    >
      <span className="day-num">
        {Number(dateKey.slice(8))}
        {isToday && <span className="today-label"> hoy</span>}
      </span>
      <div className="cell-body" ref={bodyRef}>
        <div className={`cell-items${fullNotes ? ' full-notes' : ''}`} data-fit-list>
          {items.slice(0, shown).map((item) => (
            <TaskBlock key={item.id} item={item} onOpen={onOpenTask} isTabStop={tabIndex === 0} />
          ))}
        </div>
        {(hiddenCount > 0 || measuring) && (
          <button
            type="button"
            className="more"
            data-fit-more
            style={hiddenCount > 0 ? undefined : { visibility: 'hidden' }}
            tabIndex={tabIndex === 0 ? 0 : -1}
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
