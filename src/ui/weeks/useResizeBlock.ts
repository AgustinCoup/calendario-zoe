import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { snapEnd, stepFrom } from '../../dnd/dragStep'
import { DURATION_MAX_MIN, endTimeOf, formatDuration, latestStartMin, toMinutes } from '../../domain/duration'
import type { Item } from '../../domain/types'
import { DEFAULT_DURATION_MIN } from './timelineLayout'
import type { TimelineRange } from './timelineLayout'

const TIMELINE_SELECTOR = '.day-timeline'

/** A press that moves less than this is a click, not a resize. */
const MOVE_THRESHOLD_PX = 3

export interface ResizeOptions {
  /** Saves the accepted duration. */
  onResize: (id: string, durationMin: number) => void
  /** The view's drag step (spec §6.6). */
  stepMin: number
  onActiveChange?: (isActive: boolean) => void
}

/**
 * Changing the duration of a timed block, by pointer (the bottom-edge handle) or by keyboard (`R`, then up and
 * down one view step, Enter accepts, Escape cancels). The END moves on the absolute clock grid of the view's step
 * (spec §6.6: 10:37 stretched in three weeks ends at 11:00, 12:00...), never before the first grid point that
 * leaves 5 minutes, never after 24:00. A gesture starts from the duration the block shows (a start without an end
 * after 23:00 shows what is left before 24:00) and saves only when it ends somewhere else: an accept with no move
 * changes nothing, so an off-grid 37 stays 37. A start after 23:55 has no room for 5 minutes and is not resized.
 * While it lasts, `durationMin` is the live value the block draws itself with; nothing is saved until accepted.
 * `onActiveChange` hears when a gesture starts (R, or a press that moved) and ends (accept, cancel, blur, unmount):
 * in Fit the hours open to the Fixed preset meanwhile, as for a drag (spec §6.5-6.6), so the block is never cut.
 */
export function useResizeBlock(item: Item, range: TimelineRange | undefined, { onResize, stepMin, onActiveChange }: ResizeOptions) {
  const [durationMin, setDurationMin] = useState<number | null>(null)
  const live = useRef<number | null>(null)
  const isPointer = useRef(false)
  // The press: where it was and how long the block lasted, so the gesture is relative and a click changes nothing.
  const press = useRef({ y: 0, durationMin: 0, isMoved: false })
  // The duration the gesture started from: accepting it unchanged saves nothing.
  const base = useRef(0)
  // Whether the owner was told a gesture is on (so it hears exactly one end for each start).
  const isActive = useRef(false)
  const activeChange = useRef(onActiveChange)
  useEffect(() => {
    activeChange.current = onActiveChange
  }, [onActiveChange])
  const announce = useCallback((next: boolean) => {
    if (isActive.current === next) return
    isActive.current = next
    activeChange.current?.(next)
  }, [])
  useEffect(() => () => announce(false), [announce])
  const start = item.start ? toMinutes(item.start) : null
  const canResize = start !== null && start <= latestStartMin && range !== undefined
  // Only read once `canResize` holds, i.e. with a start.
  const startMin = start ?? 0
  const shown = Math.min(item.durationMin ?? DEFAULT_DURATION_MIN, DURATION_MAX_MIN - startMin)
  /** The duration of a gesture that would end at `rawEnd` (minutes since midnight). */
  const toEnd = (rawEnd: number) => snapEnd(startMin, rawEnd, stepMin) - startMin

  const set = useCallback((value: number | null) => {
    live.current = value
    setDurationMin(value)
  }, [])
  const cancel = useCallback(() => {
    isPointer.current = false
    set(null)
    announce(false)
  }, [set, announce])
  const commit = useCallback(() => {
    const value = live.current
    cancel()
    if (value !== null && value !== base.current) onResize(item.id, value)
  }, [cancel, item.id, onResize])
  const begin = () => {
    base.current = shown
    set(shown)
    announce(true)
  }

  /** `isDragging`: a keyboard drag of this block is active; R then belongs to nobody (the drag keeps its arrows). */
  const handleKey = (e: KeyboardEvent<HTMLElement>, isDragging = false): boolean => {
    if (live.current === null) {
      const isR = e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey
      if (!isR || isDragging || !canResize) return false
      e.preventDefault()
      begin()
      return true
    }
    // Every key but Tab is claimed and stopped here, so 1-4, N, A... fire nothing mid-gesture (the form, a view switch).
    if (e.key === 'Tab') return false
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      set(toEnd(stepFrom(startMin + live.current, stepMin, e.key === 'ArrowDown' ? 1 : -1)))
    } else if (e.key === 'Enter') {
      commit()
    } else if (e.key === 'Escape') {
      cancel()
    }
    return true
  }

  const follow = (e: PointerEvent<HTMLElement>) => {
    const timeline = e.currentTarget.closest(TIMELINE_SELECTOR)
    if (!timeline || !range || !canResize) return
    const dy = e.clientY - press.current.y
    if (!press.current.isMoved && Math.abs(dy) <= MOVE_THRESHOLD_PX) return
    press.current.isMoved = true
    announce(true)
    const { height } = timeline.getBoundingClientRect()
    const minutes = height > 0 ? (dy / height) * (range.endMin - range.startMin) : 0
    set(toEnd(startMin + press.current.durationMin + minutes))
  }

  const handle = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      // The press belongs to the handle: it must not start a drag of the block nor open its popover.
      e.stopPropagation()
      if (!canResize) return
      e.preventDefault()
      isPointer.current = true
      base.current = shown
      press.current = { y: e.clientY, durationMin: shown, isMoved: false }
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (isPointer.current) follow(e)
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      if (!isPointer.current) return
      follow(e)
      if (press.current.isMoved) commit()
      else cancel()
    },
    onPointerCancel: cancel,
    onClick: (e: { stopPropagation: () => void }) => e.stopPropagation(),
  }

  const status =
    durationMin === null || start === null
      ? ''
      : `Duración ${formatDuration(durationMin)}, termina a las ${endTimeOf(item.start as string, durationMin)}. ` +
        `Flechas arriba y abajo cambian ${formatDuration(stepMin)}, Intro acepta, Escape cancela.`
  return { durationMin, status, handle, handleKey, cancel }
}
