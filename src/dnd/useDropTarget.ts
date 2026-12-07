import { useDroppable } from '@dnd-kit/core'
import { scopedDndId, useIsPicture } from './pictureScope'

/**
 * A drop target. `data-drop-id` is present only while the target is enabled, which makes the
 * rule "hidden cells are not targets" observable. `isOver` drives the highlight. `data` rides along
 * to the drag events (a week cell says there which hours it shows). In a picture of a page it is never a target.
 */
export function useDropTarget(id: string, disabled = false, data?: Record<string, unknown>) {
  const isPicture = useIsPicture()
  const isOff = disabled || isPicture
  const { setNodeRef, isOver } = useDroppable({ id: scopedDndId(id, isPicture), disabled: isOff, data })
  return { ref: setNodeRef, isOver: isOver && !isOff, attrs: { 'data-drop-id': isOff ? undefined : id } }
}
