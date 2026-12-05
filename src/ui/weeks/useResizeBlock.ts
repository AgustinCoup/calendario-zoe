import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { snapEnd, stepFrom } from '../../dnd/dragStep'
import { DURATION_MAX_MIN, endTimeOf, formatDuration, latestStartMin, toMinutes } from '../../domain/duration'
import type { Item } from '../../domain/types'
import { scaleAt, unscaleAt } from './elasticScale'
import type { ElasticScale } from './elasticScale'
import { clipToRange, DEFAULT_DURATION_MIN } from './timelineLayout'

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
 * The pointer is read through the row's CURRENT `scale` (spec §6.4): the end goes to the minute drawn under it (less
 * the few px between the press and the block's drawn end), so the scale changing mid-gesture (the hours opening at
 * the threshold) never makes the end jump away from the pointer. A block a Fixed range draws cut or pinned (its
 * drawn end is not its end) moves relatively instead: its real end plus the minutes the pointer travelled on the
 * scale, so stretching never shortens it nor snaps it to the range edge. Only Fixed ranges cut, and they do not
 * change during a gesture, so that scale holds still.
 */
export function useResizeBlock(item: Item, scale: ElasticScale | undefined, { onResize, stepMin, onActiveChange }: ResizeOptions) {
  const [durationMin, setDurationMin] = useState<number | null>(null)
  const live = useRef<number | null>(null)
  const isPointer = useRef(false)
  // The press: where it was (a move within the threshold is a click and changes nothing), how far below the block's
  // drawn end it landed (`grab`, kept through the gesture), how long the block lasted, and for a block drawn cut or
  // pinned the minute under the press (`fromMinute`, the origin of the relative gesture; null otherwise).
  const press = useRef<{ y: number; grab: number; durationMin: number; isMoved: boolean; fromMinute: number | null }>({
    y: 0, grab: 0, durationMin: 0, isMoved: false, fromMinute: null,
  })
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
  const canResize = start !== null && start <= latestStartMin && scale !== undefined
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

  const timelineRect = (el: HTMLElement) => el.closest(TIMELINE_SELECTOR)?.getBoundingClientRect() ?? null
  /** The minute `clientY` points at on the timeline as `current` draws it. */
  const minuteAt = (rect: DOMRect, clientY: number, current: ElasticScale) => unscaleAt(current, (clientY - rect.top) / rect.height)

  /** The press, measured on the timeline as drawn now; a timeline that cannot be measured gives no offset. */
  function pressAt(el: HTMLElement, clientY: number) {
    const rect = timelineRect(el)
    const pressed = { y: clientY, grab: 0, durationMin: shown, isMoved: false, fromMinute: null }
    if (!rect || rect.height <= 0 || !scale) return pressed
    const drawn = clipToRange(startMin, startMin + shown, scale.range)
    const isCut = drawn.start !== startMin || drawn.end !== startMin + shown
    const grab = clientY - (rect.top + scaleAt(scale, drawn.end) * rect.height)
    return { ...pressed, grab, fromMinute: isCut ? minuteAt(rect, clientY, scale) : null }
  }

  const follow = (e: PointerEvent<HTMLElement>) => {
    const rect = timelineRect(e.currentTarget)
    if (!rect || !scale || !canResize) return
    const { y, grab, durationMin: from, fromMinute } = press.current
    if (!press.current.isMoved && Math.abs(e.clientY - y) <= MOVE_THRESHOLD_PX) return
    press.current.isMoved = true
    announce(true)
    if (rect.height <= 0) return set(toEnd(startMin + from))
    const rawEnd = fromMinute === null ? minuteAt(rect, e.clientY - grab, scale) : startMin + from + minuteAt(rect, e.clientY, scale) - fromMinute
    set(toEnd(rawEnd))
  }

  const handle = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      // The press belongs to the handle: it must not start a drag of the block nor open its popover.
      e.stopPropagation()
      if (!canResize) return
      e.preventDefault()
      isPointer.current = true
      base.current = shown
      press.current = pressAt(e.currentTarget, e.clientY)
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
