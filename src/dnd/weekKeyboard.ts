import type { KeyboardCoordinateGetter } from '@dnd-kit/core'
import type { MutableRefObject } from 'react'
import { scaleAt } from '../ui/weeks/elasticScale'
import { GRID_DRAG_PREFIX } from './dragData'
import type { DragData } from './dragData'
import { jumpToNeighbourTarget } from './keyboardCoordinates'
import { dayDropId, isPanelDropId } from './resolveDrop'
import { stepCursor } from './timeDrop'
import type { TimeCursor } from './timeDrop'
import { cursorOf, weekScaleOf, weekStepOf } from './weekDrag'

const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
const VERTICAL = { ArrowDown: 1, ArrowUp: -1 } as Record<string, 1 | -1 | undefined>
/** The all-day row sits near the top of a cell; hours spread over the rest, so each step moves the preview a little. */
const ALL_DAY_FRACTION = 0.08
const TIMELINE_TOP_FRACTION = 0.15
const TIMELINE_SPAN_FRACTION = 0.7
/** The least an up/down step moves the preview, where the row's scale squeezed the hours to nothing (over-demand). */
const MIN_PREVIEW_STEP_PX = 1

/**
 * Arrow keys for a drag that started on a week cell: up and down walk the day's hours, left and right the days
 * (spec 11.8). The time lives in `cursor`; the returned coordinates only park the preview on the target day, as
 * low as the row's scale draws the hour, and always a little away from where it was (every step moves it, so
 * dnd-kit reports and announces it, even over hours squeezed to nothing). A drag that did not start on a visible
 * week cell (tray chip, day panel) keeps the neighbour jumps.
 */
export function createWeekKeyboardGetter(cursor: MutableRefObject<TimeCursor | null>): KeyboardCoordinateGetter {
  return (event, args) => {
    if (!ARROWS.includes(event.code)) return undefined
    const { context, currentCoordinates } = args
    const containers = context.droppableContainers
    // Panel rows and tray chips keep their own keys, and so does everything while the day panel is open.
    const isGridDrag = String(context.active?.id ?? '').startsWith(GRID_DRAG_PREFIX)
    if (!isGridDrag || containers.getEnabled().some((c) => isPanelDropId(String(c.id)))) return jumpToNeighbourTarget(event, args)
    const origin = cursor.current ?? cursorOf(context.active?.data.current as DragData | undefined)
    const originContainer = origin && containers.get(dayDropId(origin.date))
    // Read live: in Fit the cells carry the widened range as soon as the drag starts, and the view's step.
    const over = originContainer ? { id: originContainer.id, data: originContainer.data } : null
    const scale = weekScaleOf(over)
    if (!origin || !scale || !context.collisionRect) return jumpToNeighbourTarget(event, args)
    event.preventDefault()
    const next = stepCursor(origin, event.code, event.shiftKey, scale.range, weekStepOf(over))
    const rect = context.droppableRects.get(dayDropId(next.date))
    // Past the last visible day (or before the first) there is no cell: stay where we are.
    if (!rect) return undefined
    cursor.current = next
    const fraction = next.minutes === null ? ALL_DAY_FRACTION : TIMELINE_TOP_FRACTION + TIMELINE_SPAN_FRACTION * scaleAt(scale, next.minutes)
    const from = { x: context.collisionRect.left + context.collisionRect.width / 2, y: context.collisionRect.top + context.collisionRect.height / 2 }
    const parked = rect.top + rect.height * fraction
    const direction = VERTICAL[event.code]
    const isStill = direction !== undefined && next.date === origin.date && Math.abs(parked - from.y) < MIN_PREVIEW_STEP_PX
    const centre = { x: rect.left + rect.width / 2, y: isStill ? from.y + direction * MIN_PREVIEW_STEP_PX : parked }
    return { x: currentCoordinates.x + centre.x - from.x, y: currentCoordinates.y + centre.y - from.y }
  }
}
