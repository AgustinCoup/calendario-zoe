import { useMemo } from 'react'
import { isInMonth, monthGrid, todayKey } from '../domain/dates'
import { heatOf } from '../domain/heat'
import { computeLayout } from '../domain/layout'
import { sortItems } from '../domain/order'
import type { DateKey, Item } from '../domain/types'
import { DayCell } from './DayCell'

const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

interface Props {
  month: { year: number; monthIndex: number }
  items: Item[]
  today?: DateKey
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
}

const fr = (weights: number[]) => weights.map((w) => `${w.toFixed(2)}fr`).join(' ')

export function MonthGrid({ month, items, today = todayKey(), onOpenDay, onOpenTask }: Props) {
  const { year, monthIndex } = month
  const days = useMemo(() => monthGrid(year, monthIndex), [year, monthIndex])
  const cells = useMemo(
    () => days.map((key) => sortItems(items.filter((it) => it.date === key))),
    [days, items],
  )
  const layout = useMemo(() => computeLayout(cells), [cells])
  const columns = fr(layout.colWeights)

  return (
    <div className="month">
      <div className="dow" style={{ gridTemplateColumns: columns }} aria-hidden="true">
        {DAY_NAMES.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div
        className="grid"
        role="grid"
        tabIndex={-1}
        aria-label="Calendario mensual"
        style={{ gridTemplateColumns: columns, gridTemplateRows: fr(layout.rowWeights) }}
      >
        {days.map((key, i) => (
          <DayCell
            key={key}
            dateKey={key}
            inMonth={isInMonth(key, year, monthIndex)}
            isToday={key === today}
            items={cells[i]}
            spanCols={layout.spans[i]}
            hidden={layout.hidden[i]}
            heat={heatOf(cells[i])}
            onOpenDay={onOpenDay}
            onOpenTask={onOpenTask}
          />
        ))}
      </div>
    </div>
  )
}
