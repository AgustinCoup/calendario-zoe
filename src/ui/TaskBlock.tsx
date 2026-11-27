import type { CSSProperties, MouseEvent } from 'react'
import { useItemDraggable } from '../dnd/useItemDraggable'
import type { Item } from '../domain/types'
import { DONE_STRIPE_EDGE, taskStyle } from './folderColors'
import { useFolders } from './FoldersContext'

interface Props {
  item: Item
  onOpen: (id: string, anchor: HTMLElement) => void
  /** True in the grid's roving tab-stop cell: only its tasks are reachable with Tab. */
  isTabStop?: boolean
  /** A block laid on a day timeline: extra class and position (top/height/left/width) from the timeline. */
  timeline?: CSSProperties
}

export function TaskBlock({ item, onOpen, isTabStop = false, timeline }: Props) {
  const drag = useItemDraggable(item, 'grid')
  const folders = useFolders()
  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    onOpen(item.id, e.currentTarget)
  }
  const surface = item.done ? { ...taskStyle(item, folders), '--done-edge': DONE_STRIPE_EDGE } : taskStyle(item, folders)
  const style = { ...surface, ...timeline } as CSSProperties
  return (
    <button
      ref={drag.ref}
      {...drag.bind}
      // Tab reaches only the tasks of the focused (tab-stop) cell, so the grid adds no stops for other days.
      tabIndex={isTabStop ? 0 : -1}
      type="button"
      data-testid="task-block"
      data-item-id={item.id}
      className={`task${timeline ? ' timed' : ''}${item.done ? ' done' : ''}${drag.isDragging ? ' dragging' : ''}`}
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
