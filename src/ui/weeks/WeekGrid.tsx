import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent } from 'react'
import { parseDateKey } from '../../domain/dates'
import type { DateKey, Item } from '../../domain/types'
import { DAY_NAMES } from '../MonthGrid'
import type { TimelineRange } from './timelineLayout'
import { GRID_GAP_PX, itemsByDay, weekRowTracks, weekTracks } from './weekLayout'
import type { WeekLayout } from './weekLayout'
import { useFlip } from '../useFlip'
import { navigateWeeks } from './weekNav'
import { WeekRow } from './WeekRow'

const OPEN_KEYS = new Set(['Enter', ' '])
const COLS = 7
const PAGE_KEYS = { up: 'PageUp', down: 'PageDown' }

interface Props {
  /** Monday-to-Sunday rows, as `weeksFrom` returns them. */
  weeks: DateKey[][]
  /** The tasks to draw: the caller has already applied the folder filter. */
  items: Item[]
  today: DateKey
  range: TimelineRange
  /** The rows' and columns' weights (`computeWeekLayout`), computed once by the owner and shared with the notes over them. */
  layout: WeekLayout
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
  /** PageUp / PageDown: the owner moves the rows one week; focus follows to the same position. */
  onShiftWeeks?: (delta: -1 | 1) => void
  /** False while any layer, dialog, annotate mode or drag is up: the page keys then do nothing. */
  canStep?: boolean
  isInert?: boolean
}

const asCell = (target: EventTarget): HTMLElement | null =>
  target instanceof HTMLElement && target.getAttribute('role') === 'gridcell' ? target : null

const rangeLabel = (days: DateKey[]) => {
  const [first, last] = [parseDateKey(days[0]), parseDateKey(days[days.length - 1])]
  return `Semanas del ${format(first, "d 'de' MMMM", { locale: es })} al ${format(last, "d 'de' MMMM 'de' yyyy", { locale: es })}`
}

/**
 * Rows and weekday columns sized by their load (spec §6.2-6.3, `computeWeekLayout`); no cell ever scrolls (WeekRow).
 */
export function WeekGrid({ weeks, items, today, range, layout, onOpenDay, onOpenTask, onShiftWeeks, canStep = false, isInert = false }: Props) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [focusKey, setFocusKey] = useState<DateKey | null>(null)
  const days = useMemo(() => weeks.flat(), [weeks])
  const byDay = useMemo(() => itemsByDay(items), [items])
  // Tasks that change day (or strip line) slide there, a dropped one from where it was let go; a block that only
  // changes hour glides by its CSS `top` transition (weeks.css), which this slide composes with.
  useFlip(gridRef, [items])
  // Read during render, while the old cells are still there: a step (wheel, arrows, keys) that moves the rows keeps
  // focus at the same position, i.e. the same weekday. Left alone, it would stay on a date that now sits elsewhere.
  const focusedIndex = useRef<number | null>(null)
  const shownDays = useRef<DateKey[]>([])
  const active = document.activeElement
  focusedIndex.current = active instanceof HTMLElement && gridRef.current?.contains(active) ? shownDays.current.indexOf(active.dataset.date ?? '') : null
  const tabKey = [focusKey, today, days[0]].find((k) => k && days.includes(k)) as DateKey

  useLayoutEffect(() => {
    shownDays.current = days
    const kept = focusedIndex.current
    if (kept === null || kept < 0) return
    const target = days[Math.min(kept, days.length - 1)]
    setFocusKey(target)
    gridRef.current?.querySelector<HTMLElement>(`[data-date="${target}"]`)?.focus({ preventScroll: true })
  }, [days])

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cell = asCell(e.target)
    const key = cell?.dataset.date
    if (!cell || !key || e.ctrlKey || e.metaKey || e.altKey) return
    if (OPEN_KEYS.has(e.key)) {
      e.preventDefault()
      return onOpenDay(key, cell)
    }
    if (e.key === PAGE_KEYS.up || e.key === PAGE_KEYS.down) {
      if (!canStep || !onShiftWeeks) return
      e.preventDefault()
      return onShiftWeeks(e.key === PAGE_KEYS.down ? 1 : -1)
    }
    const next = navigateWeeks(e.key, days.indexOf(key), days.length)
    if (next === null) return
    e.preventDefault()
    const target = days[next]
    setFocusKey(target)
    gridRef.current?.querySelector<HTMLElement>(`[data-date="${target}"]`)?.focus({ preventScroll: true })
  }
  const handleFocus = (e: FocusEvent<HTMLDivElement>) => {
    const key = asCell(e.target)?.dataset.date
    if (key) setFocusKey(key)
  }

  // The rows share the grid's height less the day-name row and the gap under each row above them.
  const room = `100% - var(--dow-h) - ${weeks.length * GRID_GAP_PX}px`
  const style = { gridTemplateRows: `var(--dow-h) ${weekRowTracks(layout, room)}`, gridTemplateColumns: weekTracks(layout.colWeights) }
  return (
    <div className="weeks" data-testid="weeks" data-weeks={weeks.length}>
      <div
        ref={gridRef}
        className="grid weeks-grid"
        role="grid"
        tabIndex={-1}
        inert={isInert}
        aria-label={rangeLabel(days)}
        aria-colcount={COLS}
        style={style}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
      >
        <div role="row" style={{ display: 'contents' }}>
          {DAY_NAMES.map((name) => (
            <span key={name} role="columnheader" className="dow-cell">{name}</span>
          ))}
        </div>
        {weeks.map((week) => (
          <WeekRow key={week[0]} week={week} byDay={byDay} today={today} range={range} tabKey={tabKey} onOpenDay={onOpenDay} onOpenTask={onOpenTask} />
        ))}
      </div>
    </div>
  )
}
