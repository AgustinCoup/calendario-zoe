import type { TimelineFit, TimelineRangeName, ViewMode } from '../prefs/viewPref'

interface Props {
  view: ViewMode
  onChange: (view: ViewMode) => void
  range: TimelineRangeName
  onRangeChange: (range: TimelineRangeName) => void
  fit: TimelineFit
  onFitChange: (fit: TimelineFit) => void
}

const OPTIONS: readonly { view: ViewMode; label: string; title: string }[] = [
  { view: 'month', label: 'Mes', title: 'Vista de mes (1)' },
  { view: 'weeks1', label: '1 sem', title: 'Una semana (2)' },
  { view: 'weeks2', label: '2 sem', title: 'Dos semanas (3)' },
  { view: 'weeks3', label: '3 sem', title: 'Tres semanas (4)' },
]

const PRESETS: readonly { range: TimelineRangeName; label: string; title: string }[] = [
  { range: 'day', label: '06–24', title: 'Mostrar de 06:00 a 24:00' },
  { range: 'full', label: '00–24', title: 'Mostrar el día completo, de 00:00 a 24:00' },
  { range: 'work', label: '08–20', title: 'Mostrar de 08:00 a 20:00' },
]

/**
 * The view buttons of the top bar and, in the week views, the hour controls (spec §6.5): the Fixed preset group
 * and the independent "Ajustar a tareas" toggle. With Fit on, the preset stays selectable: it is the fallback
 * without timed tasks and the range a drag opens to.
 */
export function ViewSwitcher({ view, onChange, range, onRangeChange, fit, onFitChange }: Props) {
  const isFit = fit === 'fit'
  return (
    <div className="view-switcher" role="group" aria-label="Vista">
      {OPTIONS.map((o) => (
        <button key={o.view} type="button" aria-pressed={view === o.view} title={o.title} onClick={() => onChange(o.view)}>
          {o.label}
        </button>
      ))}
      {view !== 'month' && (
        <div className="hour-controls" role="group" aria-label="Horas visibles">
          {PRESETS.map((p) => (
            <button key={p.range} type="button" aria-pressed={range === p.range} title={p.title} onClick={() => onRangeChange(p.range)}>
              {p.label}
            </button>
          ))}
          <button
            type="button"
            className="fit-toggle"
            aria-pressed={isFit}
            aria-label="Ajustar a tareas"
            title={isFit ? 'Volver al rango fijo elegido' : 'Mostrar solo las horas que ocupan las tareas visibles'}
            onClick={() => onFitChange(isFit ? 'fixed' : 'fit')}
          >
            Ajustar
          </button>
        </div>
      )}
    </div>
  )
}
