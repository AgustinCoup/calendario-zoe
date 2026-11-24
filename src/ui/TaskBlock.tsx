import type { CSSProperties, MouseEvent } from 'react'
import { useItemDraggable } from '../dnd/useItemDraggable'
import type { Item, Priority } from '../domain/types'
import { DONE_STRIPE_EDGE, DONE_STRIPE_WIDTH, DONE_SURFACE } from './priorityPalette'

/** Fill (theme variable) and text color per priority; each pair reaches AA contrast. */
export const PRIORITY_STYLE: Record<Priority, { background: string; color: string }> = {
  high: { background: 'var(--hi)', color: '#fff1dc' },
  medium: { background: 'var(--md)', color: '#2b2114' },
  low: { background: 'var(--lo)', color: '#f6f0d8' },
}

interface Props {
  item: Item
  onOpen: (id: string, anchor: HTMLElement) => void
}

export function TaskBlock({ item, onOpen }: Props) {
  const drag = useItemDraggable(item, 'grid')
  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    onOpen(item.id, e.currentTarget)
  }
  const style: CSSProperties = item.done
    ? ({
        ...DONE_SURFACE,
        '--done-edge': DONE_STRIPE_EDGE,
        borderLeft: `${DONE_STRIPE_WIDTH} solid ${PRIORITY_STYLE[item.priority].background}`,
      } as CSSProperties)
    : PRIORITY_STYLE[item.priority]
  return (
    <button
      ref={drag.ref}
      {...drag.bind}
      type="button"
      data-testid="task-block"
      data-item-id={item.id}
      className={`task ${item.priority}${item.done ? ' done' : ''}${drag.isDragging ? ' dragging' : ''}`}
      style={style}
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
