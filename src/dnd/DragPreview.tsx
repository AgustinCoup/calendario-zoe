import type { Item } from '../domain/types'
import { PRIORITY_STYLE } from '../ui/TaskBlock'

/** What follows the pointer: the item's title on its priority colour (always rendered as text). */
export function DragPreview({ item }: { item: Item }) {
  return (
    <div className="drag-preview" data-testid="drag-preview" style={PRIORITY_STYLE[item.priority]}>
      {item.time && <em>{item.time}</em>}
      {item.title}
    </div>
  )
}
