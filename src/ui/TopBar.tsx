import type { ReactNode } from 'react'
import { MotionToggle } from './MotionToggle'

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

const ANNOTATE_ONLY_IN_MONTH = 'Anotar solo está disponible en la vista Mes'

interface Props {
  month: { year: number; monthIndex: number }
  onShift: (delta: -1 | 1) => void
  onCreate: () => void
  isAnnotating: boolean
  onToggleAnnotate: () => void
  /** Shown in the free area of the bar while annotating (the "+" gives way to it). */
  toolbar?: ReactNode
  /** The view switcher, between the month name and the buttons; it gives way to the brush strip while annotating. */
  views?: ReactNode
  /** A week view shows: the arrows step weeks (the caller's onShift) and annotating is unavailable. */
  isWeekView?: boolean
  /** The appearance button (and, while open, its panel); it gives way to the brush strip while annotating. */
  appearance?: { isOpen: boolean; onToggle: () => void; panel: ReactNode }
}

export function TopBar({ month, onShift, onCreate, isAnnotating, onToggleAnnotate, toolbar, views, isWeekView = false, appearance }: Props) {
  return (
    <header className="topbar" data-annotating={isAnnotating}>
      <div className="nav">
        <button type="button" aria-label={isWeekView ? 'Semana anterior' : 'Mes anterior'} onClick={() => onShift(-1)}>↑</button>
        <button type="button" aria-label={isWeekView ? 'Semana siguiente' : 'Mes siguiente'} onClick={() => onShift(1)}>↓</button>
      </div>
      <h1>
        {MONTH_NAMES[month.monthIndex]}
        <i>{month.year}</i>
      </h1>
      {!isAnnotating && views}
      {!isAnnotating && <button type="button" className="create" aria-label="Nueva tarea" onClick={onCreate}>+</button>}
      <button
        type="button"
        className="annotate-toggle"
        data-annotate-toggle
        aria-label="Modo anotar"
        aria-pressed={isAnnotating}
        title={isWeekView ? ANNOTATE_ONLY_IN_MONTH : 'Anotar (A)'}
        disabled={isWeekView}
        onClick={onToggleAnnotate}
      >
        ✎
      </button>
      {isAnnotating && toolbar}
      <MotionToggle />
      {!isAnnotating && appearance && (
        <div className="appearance">
          <button
            type="button"
            className="appearance-toggle"
            aria-label="Apariencia"
            aria-haspopup="dialog"
            aria-expanded={appearance.isOpen}
            title="Apariencia: tema y fuente"
            onClick={appearance.onToggle}
          >
            <span aria-hidden="true">Aa</span>
          </button>
          {appearance.isOpen && appearance.panel}
        </div>
      )}
    </header>
  )
}
