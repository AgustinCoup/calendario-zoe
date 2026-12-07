import { useDraggable } from '@dnd-kit/core'
import type { Item } from '../domain/types'
import { dragDataOf, dragId } from './dragData'
import type { DragSource } from './dragData'
import { scopedDndId, useIsPicture } from './pictureScope'

/** Draggable wiring for one rendered copy of an item; spread `bind` on the button and set `ref`. A picture's copy never drags. */
export function useItemDraggable(item: Item, source: DragSource) {
  const isPicture = useIsPicture()
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: scopedDndId(dragId(source, item.id), isPicture),
    data: dragDataOf(item),
    disabled: isPicture,
    attributes: { roleDescription: 'arrastrable' },
  })
  return { ref: setNodeRef, isDragging, bind: { ...attributes, ...listeners } }
}
