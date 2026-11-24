interface Props {
  onCreate: () => void
}

/** Minimal tray strip; Task 9 fills it with the undated items. */
export function Tray({ onCreate }: Props) {
  return (
    <footer className="tray">
      <span>Pendientes</span>
      <button type="button" className="tray-create" aria-label="Nueva tarea en la bandeja" onClick={onCreate}>
        +
      </button>
    </footer>
  )
}
