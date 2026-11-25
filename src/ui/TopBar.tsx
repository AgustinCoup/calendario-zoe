import type { ReactNode } from 'react'
import { MotionToggle } from './MotionToggle'

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

interface Props {
  month: { year: number; monthIndex: number }
  onShift: (delta: number) => void
  onCreate: () => void
  isAnnotating: boolean
  onToggleAnnotate: () => void
  /** Shown in the free area of the bar while annotating (the "+" gives way to it). */
  toolbar?: ReactNode
}

export function TopBar({ month, onShift, onCreate, isAnnotating, onToggleAnnotate, toolbar }: Props) {
  return (
    <header className="topbar" data-annotating={isAnnotating}>
      <div className="nav">
        <button type="button" aria-label="Mes anterior" onClick={() => onShift(-1)}>‹</button>
        <button type="button" aria-label="Mes siguiente" onClick={() => onShift(1)}>›</button>
      </div>
      <h1>
        {MONTH_NAMES[month.monthIndex]}
        <i>{month.year}</i>
      </h1>
      {!isAnnotating && <button type="button" className="create" aria-label="Nueva tarea" onClick={onCreate}>+</button>}
      <button
        type="button"
        className="annotate-toggle"
        data-annotate-toggle
        aria-label="Modo anotar"
        aria-pressed={isAnnotating}
        title="Anotar (A)"
        onClick={onToggleAnnotate}
      >
        ✎
      </button>
      {isAnnotating && toolbar}
      <MotionToggle />
    </header>
  )
}
