import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FocusEvent, KeyboardEvent } from 'react'
import { parseDateKey } from '../../domain/dates'
import { sortItems } from '../../domain/order'
import type { DateKey, Item } from '../../domain/types'
import { DAY_NAMES } from '../MonthGrid'
import { WeekDayCell } from './WeekDayCell'
import type { TimelineRange } from './timelineLayout'
import { navigateWeeks } from './weekNav'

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

/** Rows of equal height and seven equal columns (not the month's weight engine); no "+N más": a cell scrolls inside. */
export function WeekGrid({ weeks, items, today, range, onOpenDay, onOpenTask, onShiftWeeks, canStep = false, isInert = false }: Props) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [focusKey, setFocusKey] = useState<DateKey | null>(null)
  const days = useMemo(() => weeks.flat(), [weeks])
  const byDay = useMemo(() => {
    const map = new Map<DateKey, Item[]>()
    for (const item of items) if (item.date) map.set(item.date, [...(map.get(item.date) ?? []), item])
    return map
  }, [items])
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

  const style = { '--week-rows': weeks.length } as CSSProperties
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
          <div key={week[0]} role="row" style={{ display: 'contents' }}>
            {week.map((key) => (
              <WeekDayCell
                key={key}
                dateKey={key}
                isToday={key === today}
                items={sortItems(byDay.get(key) ?? [])}
                today={today}
                range={range}
                tabIndex={key === tabKey ? 0 : -1}
                onOpenDay={onOpenDay}
                onOpenTask={onOpenTask}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
