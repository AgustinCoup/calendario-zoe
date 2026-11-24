import { useDraggable } from '@dnd-kit/core'
import type { Item } from '../domain/types'
import { dragDataOf, dragId } from './dragData'
import type { DragSource } from './dragData'

/** Draggable wiring for one rendered copy of an item; spread `bind` on the button and set `ref`. */
export function useItemDraggable(item: Item, source: DragSource) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: dragId(source, item.id),
    data: dragDataOf(item),
    attributes: { roleDescription: 'arrastrable' },
  })
  return { ref: setNodeRef, isDragging, bind: { ...attributes, ...listeners } }
}
