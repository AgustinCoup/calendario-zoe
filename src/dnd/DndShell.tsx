import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { CollisionDetection, DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Item } from '../domain/types'
import type { Action } from '../state/itemsReducer'
import { useFolders } from '../ui/FoldersContext'
import { createAnnouncements, SCREEN_READER_INSTRUCTIONS } from './announcements'
import type { DragData } from './dragData'
import { DragPreview } from './DragPreview'
import { scopeToOpenPanel } from './dropScope'
import { focusMovedItem } from './focusMoved'
import { jumpToNeighbourTarget } from './keyboardCoordinates'
import { LiftKeyboardSensor } from './LiftKeyboardSensor'
import { resolveDrop, STRIP_PANEL_DROP_ID } from './resolveDrop'

/** Pixels the pointer must travel before a press becomes a drag, so a plain click still opens things. */
export const DRAG_ACTIVATION_DISTANCE_PX = 6

// `start` is unused: LiftKeyboardSensor lifts on the letter M.
const KEYBOARD_CODES = { start: [], cancel: ['Escape'], end: ['Space', 'Enter'] }

/** Pointer drags land only under the pointer (a release over a gap drops nowhere); keyboard drags use the overlay rect. */
export const collisionDetection: CollisionDetection = (args) => {
  const scoped = { ...args, droppableContainers: scopeToOpenPanel(args.droppableContainers) }
  if (!args.pointerCoordinates) {
    // Keyboard drags never land on the (inert) folder panel.
    return rectIntersection({ ...scoped, droppableContainers: scoped.droppableContainers.filter((c) => c.id !== STRIP_PANEL_DROP_ID) })
  }
  const hits = pointerWithin(scoped)
  // The panel covers grid cells without hiding them from the measurements: while the pointer is over it, it wins.
  const panel = hits.find((hit) => hit.id === STRIP_PANEL_DROP_ID)
  return panel ? [panel] : hits
}

const NO_SENSORS: ReturnType<typeof useSensors> = []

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
  const action = resolveDrop(String(event.over.id), item, items)
  if (action) dispatch(action)
  return action
}

interface Props {
  items: Item[]
  dispatch: (action: Action) => void
  /** Called with true when a drag begins and false when it ends or is cancelled. */
  onDragActiveChange?: (isActive: boolean) => void
  /** Annotate mode: no pointer or keyboard drag may start. */
  isDisabled?: boolean
  children: ReactNode
}

export function DndShell({ items, dispatch, onDragActiveChange, isDisabled = false, children }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE_PX } }),
    useSensor(LiftKeyboardSensor, { keyboardCodes: KEYBOARD_CODES, coordinateGetter: jumpToNeighbourTarget }),
  )
  const activeItem = items.find((i) => i.id === activeId)
  const folders = useFolders()
  const announcements = useMemo(() => createAnnouncements({ folders, items }), [folders, items])

  const start = (event: DragStartEvent) => {
    setActiveId(itemIdOf(event) ?? null)
    onDragActiveChange?.(true)
  }
  const end = (event: DragEndEvent) => {
    setActiveId(null)
    onDragActiveChange?.(false)
    const action = handleDragEnd(event, items, dispatch)
    const id = itemIdOf(event)
    if (action && id) requestAnimationFrame(() => focusMovedItem(id))
  }

  return (
    <DndContext
      sensors={isDisabled ? NO_SENSORS : sensors}
      collisionDetection={collisionDetection}
      onDragStart={start}
      onDragEnd={end}
      onDragCancel={() => {
        setActiveId(null)
        onDragActiveChange?.(false)
      }}
      accessibility={{ announcements, screenReaderInstructions: SCREEN_READER_INSTRUCTIONS }}
    >
      {children}
      <DragOverlay dropAnimation={null}>{activeItem ? <DragPreview item={activeItem} /> : null}</DragOverlay>
    </DndContext>
  )
}
