import type { CSSProperties, MouseEvent } from 'react'
import { useItemDraggable } from '../dnd/useItemDraggable'
import type { Item } from '../domain/types'
import { DONE_STRIPE_EDGE, DONE_STRIPE_WIDTH, DONE_SURFACE, TASK_COLORS } from './priorityPalette'

interface Props {
  item: Item
  onOpen: (id: string, anchor: HTMLElement) => void
  /** True in the grid's roving tab-stop cell: only its tasks are reachable with Tab. */
  isTabStop?: boolean
}

export function TaskBlock({ item, onOpen, isTabStop = false }: Props) {
  const drag = useItemDraggable(item, 'grid')
  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    onOpen(item.id, e.currentTarget)
  }
  const style: CSSProperties = item.done
    ? ({
        ...DONE_SURFACE,
        '--done-edge': DONE_STRIPE_EDGE,
        borderLeft: `${DONE_STRIPE_WIDTH} solid ${TASK_COLORS.background}`,
      } as CSSProperties)
    : TASK_COLORS
  return (
    <button
      ref={drag.ref}
      {...drag.bind}
      // Tab reaches only the tasks of the focused (tab-stop) cell, so the grid adds no stops for other days.
      tabIndex={isTabStop ? 0 : -1}
      type="button"
      data-testid="task-block"
      data-item-id={item.id}
      className={`task${item.done ? ' done' : ''}${drag.isDragging ? ' dragging' : ''}`}
      style={style}
      onClick={handleClick}
    >
      <span className="task-title">
        {item.start && <em>{item.start}</em>}
        {item.title}
      </span>
      {item.note && <span className="task-note">{item.note}</span>}
    </button>
  )
}
