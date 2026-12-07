import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent } from 'react'
import { isInMonth, monthGrid, parseDateKey, sameDayInShiftedMonth, todayKey } from '../domain/dates'
import { computeLayout } from '../domain/layout'
import { sortItems } from '../domain/order'
import type { DateKey, Item } from '../domain/types'
import { DayCell } from './DayCell'
import { GRID_COLS, navigate } from './gridNav'
import { useFlip } from './useFlip'

export const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const OPEN_KEYS = new Set(['Enter', ' '])

interface Props {
  month: { year: number; monthIndex: number }
  items: Item[]
  today?: DateKey
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
  /** PageUp / PageDown: the owner changes the month; focus follows to the same day of the new one. */
  onShiftMonth?: (delta: -1 | 1) => void
  /** Annotate mode: the grid is inert (no focus, no clicks) so nothing under the drawing layer reacts. */
  isInert?: boolean
}

const fr = (weights: number[]) => weights.map((w) => `${w.toFixed(2)}fr`).join(' ')
const asCell = (target: EventTarget): HTMLElement | null =>
  target instanceof HTMLElement && target.getAttribute('role') === 'gridcell' ? target : null

export function MonthGrid({ month, items, today = todayKey(), onOpenDay, onOpenTask, onShiftMonth, isInert = false }: Props) {
  const { year, monthIndex } = month
  const gridRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<DateKey | null>(null)
  const [focusKey, setFocusKey] = useState<DateKey | null>(null)
  // Read during render, while the old cells are still in the DOM: by the time the layout effect runs the
  // focused one is gone. Lets a step that did not come from this grid (wheel, top-bar arrows) keep focus in place.
  const focusedBefore = useRef<DateKey | null>(null)
  const active = document.activeElement
  focusedBefore.current = active instanceof HTMLElement && gridRef.current?.contains(active) ? (active.dataset.date ?? null) : null
  const days = useMemo(() => monthGrid(year, monthIndex), [year, monthIndex])
  const cells = useMemo(
    () => days.map((key) => sortItems(items.filter((it) => it.date === key))),
    [days, items],
  )
  const layout = useMemo(() => computeLayout(cells), [cells])
  // A change of tasks (not of month) slides the tasks that moved, and a dropped one from where it was let go.
  useFlip(gridRef, [items])
  const columns = fr(layout.colWeights)

  // The one tab stop: the last focused day if shown, else today, else the 1st; never a hidden cell.
  const firstOfMonth = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`
  const wanted = [focusKey, today, firstOfMonth].find((k) => k && days.includes(k)) ?? days[0]
  let stop = days.indexOf(wanted)
  while (stop > 0 && layout.hidden[stop]) stop--
  const tabKey = days[stop]

  const focusCell = (key: DateKey) => {
    setFocusKey(key)
    gridRef.current?.querySelector<HTMLElement>(`[data-date="${key}"]`)?.focus({ preventScroll: true })
  }

  // After a month change the destination cell only exists once the new month has rendered.
  // Without a pending target the same day number (clamped) of the new month keeps the focus if the grid had it;
  // otherwise the tab stop is reset: it may be another month's day.
  useLayoutEffect(() => {
    const kept = focusedBefore.current
    const key = pendingFocus.current ?? (kept ? sameDayInShiftedMonth(month, 0, parseDateKey(kept).getDate()) : null)
    pendingFocus.current = null
    if (key) focusCell(key)
    else setFocusKey(null)
  }, [days])

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cell = asCell(e.target)
    const key = cell?.dataset.date
    if (!cell || !key || e.ctrlKey || e.metaKey || e.altKey) return
    if (OPEN_KEYS.has(e.key)) {
      e.preventDefault()
      return onOpenDay(key, cell)
    }
    const move = navigate(e.key, days.indexOf(key), layout.hidden)
    if (!move) return
    e.preventDefault()
    if ('index' in move) return focusCell(days[move.index])
    if (!onShiftMonth) return
    // Same day number in the DISPLAYED month +-1: it always exists in the new grid and in its own month.
    pendingFocus.current = sameDayInShiftedMonth(month, move.shift, parseDateKey(key).getDate())
    onShiftMonth(move.shift)
  }

  const handleFocus = (e: FocusEvent<HTMLDivElement>) => {
    const key = asCell(e.target)?.dataset.date
    if (key) setFocusKey(key)
  }

  const weeks = Array.from({ length: days.length / GRID_COLS }, (_, w) => w * GRID_COLS)
  const monthLabel = format(new Date(year, monthIndex, 1), "MMMM 'de' yyyy", { locale: es })

  return (
    <div className="month">
      <div
        ref={gridRef}
        className="grid"
        role="grid"
        tabIndex={-1}
        inert={isInert}
        aria-label={monthLabel}
        aria-colcount={GRID_COLS}
        style={{ gridTemplateColumns: columns, gridTemplateRows: `var(--dow-h) ${fr(layout.rowWeights)}` }}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
      >
        <div role="row" style={{ display: 'contents' }}>
          {DAY_NAMES.map((name) => (
            <span key={name} role="columnheader" className="dow-cell">
              {name}
            </span>
          ))}
        </div>
        {weeks.map((start, week) => (
          <div key={week} role="row" style={{ display: 'contents' }}>
            {days.slice(start, start + GRID_COLS).map((key, offset) => {
              const i = start + offset
              return (
                <DayCell
                  key={key}
                  dateKey={key}
                  inMonth={isInMonth(key, year, monthIndex)}
                  isToday={key === today}
                  items={cells[i]}
                  spanCols={layout.spans[i]}
                  hidden={layout.hidden[i]}
                  today={today}
                  tabIndex={key === tabKey ? 0 : -1}
                  onOpenDay={onOpenDay}
                  onOpenTask={onOpenTask}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
