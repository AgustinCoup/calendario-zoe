import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { CollisionDetection, DragEndEvent, DragMoveEvent, DragOverEvent, DragStartEvent } from '@dnd-kit/core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Item } from '../domain/types'
import type { Action } from '../state/itemsReducer'
import { notePreviewDrop } from '../ui/dropOrigin'
import { useFolders } from '../ui/FoldersContext'
import { DEFAULT_DURATION_MIN } from '../ui/weeks/timelineLayout'
import { createAnnouncements, SCREEN_READER_INSTRUCTIONS } from './announcements'
import { DEFAULT_DRAG_STEP_MIN } from './dragStep'
import type { DragData } from './dragData'
import { DragPreview } from './DragPreview'
import { scopeToOpenPanel } from './dropScope'
import { focusMovedItem } from './focusMoved'
import { LiftKeyboardSensor } from './LiftKeyboardSensor'
import { dayDropId, resolveDrop, STRIP_PANEL_DROP_ID } from './resolveDrop'
import type { TimeCursor, WeekTarget } from './timeDrop'
import { isSameTarget, measureBlockTop, resolveWeekTarget, targetOfCursor, weekActionFor } from './weekDrag'
import type { WeekDragEvent } from './weekDrag'
import { WeekDragContext } from './WeekDragContext'
import { createWeekKeyboardGetter } from './weekKeyboard'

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
const ignoreResizeActive = () => undefined

const itemIdOf = (event: Pick<DragEndEvent, 'active'>): string | undefined =>
  (event.active.data.current as DragData | undefined)?.itemId

/**
 * Dispatches the action a finished drag stands for and returns it. No target or no change gives null.
 * Over a week cell the drop is a day AND an hour (`cursor` is the keyboard drag's position, if any).
 */
export function handleDragEnd(
  event: Pick<DragEndEvent, 'active' | 'over'> & Partial<Pick<DragEndEvent, 'activatorEvent' | 'delta'>>,
  items: readonly Item[],
  dispatch: (action: Action) => void,
  cursor: TimeCursor | null = null,
): Action | null {
  const id = itemIdOf(event)
  const item = items.find((i) => i.id === id)
  if (!item || !event.over) return null
  const week = resolveWeekTarget(event as WeekDragEvent, cursor)
  const action = week ? weekActionFor(item, week) : resolveDrop(String(event.over.id), item, items)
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
  // The weeks: where the drag would land (state, for the preview and the ghost), and the keyboard drag's position.
  const [target, setTarget] = useState<WeekTarget | null>(null)
  const targetRef = useRef<WeekTarget | null>(null)
  const cursor = useRef<TimeCursor | null>(null)
  // The pointer's own position during a pointer drag (see WeekDragEvent.pointerY), and the dragged block's top
  // edge when the drag began (WeekDragEvent.originTop).
  const pointerY = useRef<number | undefined>(undefined)
  const originTop = useRef<number | null>(null)
  useEffect(() => {
    if (activeId === null) return
    const onMove = (e: PointerEvent) => (pointerY.current = e.clientY)
    window.addEventListener('pointermove', onMove, true)
    return () => {
      window.removeEventListener('pointermove', onMove, true)
      pointerY.current = undefined
    }
  }, [activeId])
  const weekGetter = useMemo(() => createWeekKeyboardGetter(cursor), [])
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE_PX } }),
    useSensor(LiftKeyboardSensor, { keyboardCodes: KEYBOARD_CODES, coordinateGetter: weekGetter }),
  )
  const activeItem = items.find((i) => i.id === activeId)
  const folders = useFolders()
  const announcements = useMemo(
    () => createAnnouncements({ folders, items }, () => (cursor.current ? targetOfCursor(cursor.current) : targetRef.current)),
    [folders, items],
  )
  // A keyboard drag in the weeks lands on its cursor's day whatever the preview's geometry says.
  const collide: CollisionDetection = useCallback((args) => {
    const container = cursor.current && !args.pointerCoordinates
      ? scopeToOpenPanel(args.droppableContainers).find((c) => c.id === dayDropId((cursor.current as TimeCursor).date))
      : undefined
    return container ? [{ id: container.id, data: { droppableContainer: container, value: 1 } }] : collisionDetection(args)
  }, [])
  const resize = useCallback(
    (id: string, durationMin: number) => {
      const task = items.find((i) => i.id === id)
      if (task?.date && task.start) dispatch({ type: 'scheduleItem', id, date: task.date, start: task.start, durationMin })
    },
    [items, dispatch],
  )
  const weekDrag = useMemo(
    // The week views override stepMin and onResizeActive with their own (CalendarViews).
    () => ({
      target, durationMin: activeItem?.durationMin ?? DEFAULT_DURATION_MIN, onResize: resize,
      stepMin: DEFAULT_DRAG_STEP_MIN, onResizeActive: ignoreResizeActive,
    }),
    [target, activeItem?.durationMin, resize],
  )

  const track = (event: DragMoveEvent | DragOverEvent) => {
    const next = resolveWeekTarget({ ...(event as WeekDragEvent), pointerY: pointerY.current, originTop: originTop.current }, cursor.current)
    targetRef.current = next
    setTarget((previous) => (isSameTarget(previous, next) ? previous : next))
  }
  const reset = () => {
    cursor.current = null
    originTop.current = null
    targetRef.current = null
    setTarget(null)
    setActiveId(null)
    onDragActiveChange?.(false)
  }
  const start = (event: DragStartEvent) => {
    // Measured now, before the re-render: in Fit the range widens as the drag begins and the block moves with it.
    originTop.current = measureBlockTop(event)
    cursor.current = null
    targetRef.current = null
    setTarget(null)
    setActiveId(itemIdOf(event) ?? null)
    onDragActiveChange?.(true)
  }
  const end = (event: DragEndEvent) => {
    const [keyboardCursor, origin] = [cursor.current, originTop.current]
    // Where the preview was let go, read before the overlay goes: the task slides from there (useFlip).
    const id = itemIdOf(event)
    if (id) notePreviewDrop(id)
    reset()
    const action = handleDragEnd({ ...event, pointerY: pointerY.current, originTop: origin } as DragEndEvent, items, dispatch, keyboardCursor)
    if (action && id) requestAnimationFrame(() => focusMovedItem(id))
  }

  return (
    <DndContext
      sensors={isDisabled ? NO_SENSORS : sensors}
      collisionDetection={collide}
      onDragStart={start}
      onDragMove={track}
      onDragOver={track}
      onDragEnd={end}
      onDragCancel={reset}
      accessibility={{ announcements, screenReaderInstructions: SCREEN_READER_INSTRUCTIONS }}
    >
      <WeekDragContext.Provider value={weekDrag}>{children}</WeekDragContext.Provider>
      <DragOverlay dropAnimation={null}>{activeItem ? <DragPreview item={activeItem} target={target} /> : null}</DragOverlay>
    </DndContext>
  )
}
