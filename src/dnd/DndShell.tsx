import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { CollisionDetection, DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { Item } from '../domain/types'
import type { Action } from '../state/itemsReducer'
import { announcements, DRAG_START_KEY, SCREEN_READER_INSTRUCTIONS } from './announcements'
import type { DragData } from './dragData'
import { DragPreview } from './DragPreview'
import { scopeToOpenPanel } from './dropScope'
import { focusMovedItem } from './focusMoved'
import { jumpToNeighbourTarget } from './keyboardCoordinates'
import { resolveDrop } from './resolveDrop'

/** Pixels the pointer must travel before a press becomes a drag, so a plain click still opens things. */
export const DRAG_ACTIVATION_DISTANCE_PX = 6

const KEYBOARD_CODES = { start: [DRAG_START_KEY], cancel: ['Escape'], end: ['Space', 'Enter'] }

const collisionDetection: CollisionDetection = (args) => {
  const scoped = { ...args, droppableContainers: scopeToOpenPanel(args.droppableContainers) }
  const hits = pointerWithin(scoped)
  return hits.length > 0 ? hits : rectIntersection(scoped)
}

const itemIdOf = (event: Pick<DragEndEvent, 'active'>): string | undefined =>
  (event.active.data.current as DragData | undefined)?.itemId

/** Dispatches the action a finished drag stands for and returns it. No target or no change gives null. */
export function handleDragEnd(
  event: Pick<DragEndEvent, 'active' | 'over'>,
  items: readonly Item[],
  dispatch: (action: Action) => void,
): Action | null {
  const id = itemIdOf(event)
  const item = items.find((i) => i.id === id)
  if (!item || !event.over) return null
  const action = resolveDrop(String(event.over.id), item)
  if (action) dispatch(action)
  return action
}

interface Props {
  items: Item[]
  dispatch: (action: Action) => void
  /** Called when a drag begins (the app closes any open popover). */
  onDragStart?: () => void
  children: ReactNode
}

export function DndShell({ items, dispatch, onDragStart, children }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE_PX } }),
    useSensor(KeyboardSensor, { keyboardCodes: KEYBOARD_CODES, coordinateGetter: jumpToNeighbourTarget }),
  )
  const activeItem = items.find((i) => i.id === activeId)

  const start = (event: DragStartEvent) => {
    setActiveId(itemIdOf(event) ?? null)
    onDragStart?.()
  }
  const end = (event: DragEndEvent) => {
    setActiveId(null)
    const action = handleDragEnd(event, items, dispatch)
    const id = itemIdOf(event)
    if (action && id) requestAnimationFrame(() => focusMovedItem(id))
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={start}
      onDragEnd={end}
      onDragCancel={() => setActiveId(null)}
      accessibility={{ announcements, screenReaderInstructions: SCREEN_READER_INSTRUCTIONS }}
    >
      {children}
      <DragOverlay dropAnimation={null}>{activeItem ? <DragPreview item={activeItem} /> : null}</DragOverlay>
    </DndContext>
  )
}
