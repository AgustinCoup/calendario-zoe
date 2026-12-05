import { createContext } from 'react'
import { DEFAULT_DURATION_MIN } from '../ui/weeks/timelineLayout'
import { DEFAULT_DRAG_STEP_MIN } from './dragStep'
import type { WeekTarget } from './timeDrop'

export interface WeekDragValue {
  /** Where the drag in progress would land in the week views (null when idle or over something else). */
  target: WeekTarget | null
  /** True while the target comes from the keyboard: the ghost then scrolls into view (a pointer drag never moves the cell under itself). */
  isKeyboard: boolean
  /** How long the dragged task lasts (drawn by the target's ghost block). */
  durationMin: number
  /** Saves a new duration for a timed task (the resize handle and the R key). */
  onResize: (id: string, durationMin: number) => void
  /** The drag and resize precision of the week view on screen (spec §6.6); CalendarViews sets it from the view. */
  stepMin: number
  /** A block's resize gesture starts (true) or ends (false): in Fit the week views open the hours meanwhile. */
  onResizeActive: (isActive: boolean) => void
}

export const WeekDragContext = createContext<WeekDragValue>({
  target: null,
  isKeyboard: false,
  durationMin: DEFAULT_DURATION_MIN,
  onResize: () => undefined,
  stepMin: DEFAULT_DRAG_STEP_MIN,
  onResizeActive: () => undefined,
})
