import type { CSSProperties, MouseEvent } from 'react'
import { useItemDraggable } from '../dnd/useItemDraggable'
import type { Item, Priority } from '../domain/types'
import { DONE_STRIPE_EDGE, DONE_STRIPE_WIDTH, DONE_SURFACE, PRIORITY_TAG } from './priorityPalette'

/** Fill and text color per priority: the same pairs as the tags (priorityPalette), without the label. */
export const PRIORITY_STYLE: Record<Priority, { background: string; color: string }> = {
  high: PRIORITY_TAG.high,
  medium: PRIORITY_TAG.medium,
  low: PRIORITY_TAG.low,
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
      // Reachable by click and by script, not by Tab: the grid is one tab stop and Enter on a cell opens its day.
      tabIndex={-1}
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
