import type { CSSProperties, MouseEvent } from 'react'
import { useItemDraggable } from '../dnd/useItemDraggable'
import type { Item, Priority } from '../domain/types'
import { DONE_STRIPE_EDGE, DONE_STRIPE_WIDTH, DONE_SURFACE, PRIORITY_TAG } from './priorityPalette'

/** Fill and text color per priority: the same pairs as the tags (priorityPalette), without the label. */
const fill = ({ background, color }: { background: string; color: string }) => ({ background, color })
export const PRIORITY_STYLE: Record<Priority, { background: string; color: string }> = {
  high: fill(PRIORITY_TAG.high),
  medium: fill(PRIORITY_TAG.medium),
  low: fill(PRIORITY_TAG.low),
}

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
        borderLeft: `${DONE_STRIPE_WIDTH} solid ${PRIORITY_STYLE[item.priority].background}`,
      } as CSSProperties)
    : PRIORITY_STYLE[item.priority]
  return (
    <button
      ref={drag.ref}
      {...drag.bind}
      // Tab reaches only the tasks of the focused (tab-stop) cell, so the grid adds no stops for other days.
      tabIndex={isTabStop ? 0 : -1}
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
