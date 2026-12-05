import { useContext } from 'react'
import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react'
import { WeekDragContext } from '../dnd/WeekDragContext'
import { useItemDraggable } from '../dnd/useItemDraggable'
import { toMinutes } from '../domain/duration'
import type { Item } from '../domain/types'
import { useThemeColors } from '../theme/ThemeContext'
import { doneStripeEdge, taskStyle } from './folderColors'
import { useFolders } from './FoldersContext'
import type { ElasticScale } from './weeks/elasticScale'
import { placeSpan } from './weeks/timelineLayout'
import { useResizeBlock } from './weeks/useResizeBlock'

interface Props {
  item: Item
  onOpen: (id: string, anchor: HTMLElement) => void
  /** True in the grid's roving tab-stop cell: only its tasks are reachable with Tab. */
  isTabStop?: boolean
  /** A block laid on a day timeline: extra class and position (top/height/left/width) from the timeline. */
  timeline?: CSSProperties
  /** The row's scale (range and elastic hours): with it a timed block can be resized (bottom handle, or the R key). */
  timelineScale?: ElasticScale
}

export function TaskBlock({ item, onOpen, isTabStop = false, timeline, timelineScale }: Props) {
  const drag = useItemDraggable(item, 'grid')
  const folders = useFolders()
  const theme = useThemeColors()
  const { onResize, stepMin, onResizeActive } = useContext(WeekDragContext)
  const resize = useResizeBlock(item, timelineScale, { onResize, stepMin, onActiveChange: onResizeActive })
  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    onOpen(item.id, e.currentTarget)
  }
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    // R (resize) is ours; everything else, M included, goes on to the drag sensor.
    if (!resize.handleKey(e, drag.isDragging)) (drag.bind as { onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void }).onKeyDown?.(e)
  }
  const surface = item.done ? { ...taskStyle(item, folders, theme), '--done-edge': doneStripeEdge(theme) } : taskStyle(item, folders, theme)
  // While resizing, the block is drawn with the live duration through the same scale as everything else.
  const start = item.start ? toMinutes(item.start) : 0
  const live =
    resize.durationMin !== null && timelineScale ? { height: `${placeSpan(start, start + resize.durationMin, timelineScale).height * 100}%` } : {}
  const style = { ...surface, ...timeline, ...live } as CSSProperties
  return (
    <>
      <button
        ref={drag.ref}
        {...drag.bind}
        // Tab reaches only the tasks of the focused (tab-stop) cell, so the grid adds no stops for other days.
        tabIndex={isTabStop ? 0 : -1}
        type="button"
        data-testid="task-block"
        data-item-id={item.id}
        className={`task${timeline ? ' timed' : ''}${item.done ? ' done' : ''}${drag.isDragging ? ' dragging' : ''}${resize.durationMin !== null ? ' resizing' : ''}`}
        style={style}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onBlur={resize.cancel}
      >
        <span className="task-title">
          {item.start && <em>{item.start}</em>}
          {item.title}
        </span>
        {item.note && <span className="task-note">{item.note}</span>}
        {timelineScale && item.start && <span className="resize-handle" aria-hidden="true" {...resize.handle} />}
      </button>
      {/* Always mounted: a live region only announces text that changes inside it. */}
      <span className="sr-only" role="status">{resize.status}</span>
    </>
  )
}
