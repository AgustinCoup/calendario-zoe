const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

interface Props {
  month: { year: number; monthIndex: number }
  onShift: (delta: number) => void
  onCreate: () => void
}

export function TopBar({ month, onShift, onCreate }: Props) {
  return (
    <header className="topbar">
      <div className="nav">
        <button type="button" aria-label="Mes anterior" onClick={() => onShift(-1)}>‹</button>
        <button type="button" aria-label="Mes siguiente" onClick={() => onShift(1)}>›</button>
      </div>
      <h1>
        {MONTH_NAMES[month.monthIndex]}
        <i>{month.year}</i>
      </h1>
      <button type="button" className="create" aria-label="Nueva tarea" onClick={onCreate}>+</button>
      <span className="spacer" />
      <span className="view">
        <b>Mes</b> · Semana · Día
      </span>
    </header>
  )
}
