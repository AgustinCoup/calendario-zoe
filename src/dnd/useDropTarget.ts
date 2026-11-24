import { useDroppable } from '@dnd-kit/core'

/**
 * A drop target. `data-drop-id` is present only while the target is enabled, which makes the
 * rule "hidden cells are not targets" observable. `isOver` drives the highlight.
 */
export function useDropTarget(id: string, disabled = false) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled })
  return { ref: setNodeRef, isOver: isOver && !disabled, attrs: { 'data-drop-id': disabled ? undefined : id } }
}
