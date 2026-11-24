import type { MouseEvent } from 'react'
import type { Item, Priority } from '../domain/types'

const PRIORITY_VAR: Record<Priority, string> = {
  high: 'var(--hi)',
  medium: 'var(--md)',
  low: 'var(--lo)',
}

interface Props {
  item: Item
  onOpen: (id: string, anchor: HTMLElement) => void
}

export function TaskBlock({ item, onOpen }: Props) {
  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    onOpen(item.id, e.currentTarget)
  }
  return (
    <button
      type="button"
      data-testid="task-block"
      className={`task ${item.priority}${item.done ? ' done' : ''}`}
      style={{ background: PRIORITY_VAR[item.priority] }}
      onClick={handleClick}
    >
      <span className="task-title">
        {item.time && <em>{item.time}</em>}
        {item.title}
      </span>
      {item.note && <span className="task-note">{item.note}</span>}
    </button>
  )
}
