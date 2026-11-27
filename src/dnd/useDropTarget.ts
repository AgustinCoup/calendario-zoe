import { useDroppable } from '@dnd-kit/core'

/**
 * A drop target. `data-drop-id` is present only while the target is enabled, which makes the
 * rule "hidden cells are not targets" observable. `isOver` drives the highlight. `data` rides along
 * to the drag events (a week cell says there which hours it shows).
 */
export function useDropTarget(id: string, disabled = false, data?: Record<string, unknown>) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled, data })
  return { ref: setNodeRef, isOver: isOver && !disabled, attrs: { 'data-drop-id': disabled ? undefined : id } }
}
