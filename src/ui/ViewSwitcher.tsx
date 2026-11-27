import type { TimelineRangeName, ViewMode } from '../prefs/viewPref'

interface Props {
  view: ViewMode
  onChange: (view: ViewMode) => void
  range: TimelineRangeName
  onRangeChange: (range: TimelineRangeName) => void
}

const OPTIONS: readonly { view: ViewMode; label: string; title: string }[] = [
  { view: 'month', label: 'Mes', title: 'Vista de mes (1)' },
  { view: 'weeks1', label: '1 sem', title: 'Una semana (2)' },
  { view: 'weeks2', label: '2 sem', title: 'Dos semanas (3)' },
  { view: 'weeks3', label: '3 sem', title: 'Tres semanas (4)' },
]

/** The view buttons of the top bar and, in the week views, the switch between 06:00-24:00 and the full day. */
export function ViewSwitcher({ view, onChange, range, onRangeChange }: Props) {
  const isFull = range === 'full'
  return (
    <div className="view-switcher" role="group" aria-label="Vista">
      {OPTIONS.map((o) => (
        <button key={o.view} type="button" aria-pressed={view === o.view} title={o.title} onClick={() => onChange(o.view)}>
          {o.label}
        </button>
      ))}
      {view !== 'month' && (
        <button
          type="button"
          className="range-toggle"
          aria-pressed={isFull}
          aria-label="Día completo (24 h)"
          title={isFull ? 'Mostrar de 06:00 a 24:00' : 'Mostrar el día completo, de 00:00 a 24:00'}
          onClick={() => onRangeChange(isFull ? 'day' : 'full')}
        >
          24 h
        </button>
      )}
    </div>
  )
}
