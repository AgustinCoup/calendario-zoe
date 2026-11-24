import type { MouseEvent } from 'react'
import { sortItems } from '../domain/order'
import type { Item } from '../domain/types'
import { PRIORITY_TAG } from './priorityPalette'

interface Props {
  items: Item[]
  onOpenTask: (id: string, anchor: HTMLElement) => void
  onCreate: () => void
}

/** Wood strip with the undated items as chips, scrolling sideways; the "+" stays put. */
export function Tray({ items, onOpenTask, onCreate }: Props) {
  const pending = sortItems(items.filter((i) => i.date === null))
  const open = (e: MouseEvent<HTMLButtonElement>, id: string) => onOpenTask(id, e.currentTarget)
  return (
    <footer className="tray">
      <span className="tray-label">Pendientes</span>
      <div className="tray-scroll" tabIndex={0} role="region" aria-label="Lista de pendientes">
        {pending.length === 0 ? (
          <span className="tray-empty">Sin pendientes</span>
        ) : (
          <ul className="tray-list">
            {pending.map((item) => {
              const { background, color } = PRIORITY_TAG[item.priority]
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    data-testid="tray-chip"
                    className={`tray-chip${item.done ? ' done' : ''}`}
                    style={{ background, color }}
                    title={item.title}
                    onClick={(e) => open(e, item.id)}
                  >
                    {item.title}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <button type="button" className="tray-create" aria-label="Nueva tarea en la bandeja" onClick={onCreate}>
        +
      </button>
    </footer>
  )
}
