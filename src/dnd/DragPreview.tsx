import type { Item } from '../domain/types'
import { TASK_COLORS } from '../ui/priorityPalette'

/** What follows the pointer: the item's title on the task colour (always rendered as text). */
export function DragPreview({ item }: { item: Item }) {
  return (
    <div className="drag-preview" data-testid="drag-preview" style={TASK_COLORS}>
      {item.start && <em>{item.start}</em>}
      {item.title}
    </div>
  )
}
