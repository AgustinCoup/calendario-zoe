import { useCallback, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { clampDuration, DURATION_MAX_MIN, DURATION_STEP_MIN, endTimeOf, formatDuration, toMinutes } from '../../domain/duration'
import type { Item } from '../../domain/types'
import { DEFAULT_DURATION_MIN } from './timelineLayout'
import type { TimelineRange } from './timelineLayout'

const TIMELINE_SELECTOR = '.day-timeline'
/** A press that moves less than this is a click, not a resize. */
const MOVE_THRESHOLD_PX = 3

/** Week gestures still move in whole steps (Task 37 makes the step per view): round, keep whole steps of room, then clamp. */
const snapToStep = (startMin: number, minutes: number): number => {
  const room = Math.floor((DURATION_MAX_MIN - startMin) / DURATION_STEP_MIN) * DURATION_STEP_MIN
  const stepped = Math.min(Math.round(minutes / DURATION_STEP_MIN) * DURATION_STEP_MIN, room)
  return clampDuration(startMin, Math.max(DURATION_STEP_MIN, stepped))
}

/**
 * Changing the duration of a timed block, by pointer (the bottom-edge handle) or by keyboard (`R`, then up and
 * down 15 minutes, Enter accepts, Escape cancels). While it lasts, `durationMin` is the live value the block draws
 * itself with; nothing is saved until the gesture is accepted. A duration is at least 5 minutes and ends by 24:00.
 */
export function useResizeBlock(item: Item, range: TimelineRange | undefined, onResize: (id: string, durationMin: number) => void) {
  const [durationMin, setDurationMin] = useState<number | null>(null)
  const live = useRef<number | null>(null)
  const isPointer = useRef(false)
  // The press: where it was and how long the block lasted, so the gesture is relative and a click changes nothing.
  const press = useRef({ y: 0, durationMin: 0, isMoved: false })
  const start = item.start ? toMinutes(item.start) : null
  const current = item.durationMin ?? DEFAULT_DURATION_MIN

  const set = useCallback((value: number | null) => {
    live.current = value
    setDurationMin(value)
  }, [])
  const cancel = useCallback(() => {
    isPointer.current = false
    set(null)
  }, [set])
  const commit = useCallback(() => {
    const value = live.current
    cancel()
    if (value !== null && value !== current) onResize(item.id, value)
  }, [cancel, current, item.id, onResize])

  /** `isDragging`: a keyboard drag of this block is active; R then belongs to nobody (the drag keeps its arrows). */
  const handleKey = (e: KeyboardEvent<HTMLElement>, isDragging = false): boolean => {
    if (live.current === null) {
      const isR = e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey
      if (!isR || isDragging || start === null || !range) return false
      e.preventDefault()
      set(snapToStep(start, current))
      return true
    }
    // Every key but Tab is claimed and stopped here, so 1-4, N, A... fire nothing mid-gesture (the form, a view switch).
    if (e.key === 'Tab') return false
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      set(snapToStep(start ?? 0, live.current + (e.key === 'ArrowDown' ? 1 : -1) * DURATION_STEP_MIN))
    } else if (e.key === 'Enter') {
      commit()
    } else if (e.key === 'Escape') {
      cancel()
    }
    return true
  }

  const follow = (e: PointerEvent<HTMLElement>) => {
    const timeline = e.currentTarget.closest(TIMELINE_SELECTOR)
    if (!timeline || !range || start === null) return
    const dy = e.clientY - press.current.y
    if (!press.current.isMoved && Math.abs(dy) <= MOVE_THRESHOLD_PX) return
    press.current.isMoved = true
    const { height } = timeline.getBoundingClientRect()
    const minutes = height > 0 ? (dy / height) * (range.endMin - range.startMin) : 0
    set(snapToStep(start, press.current.durationMin + minutes))
  }

  const handle = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      // The press belongs to the handle: it must not start a drag of the block nor open its popover.
      e.stopPropagation()
      if (start === null || !range) return
      e.preventDefault()
      isPointer.current = true
      press.current = { y: e.clientY, durationMin: current, isMoved: false }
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
        'Flechas arriba y abajo cambian 15 minutos, Intro acepta, Escape cancela.'
  return { durationMin, status, handle, handleKey, cancel }
}
