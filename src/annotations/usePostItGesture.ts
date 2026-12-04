import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { clampPostIt, dragPostIt, floorFraction, geometryOf, resizePostIt, roundGeometry, sameGeometry, type Geometry } from './postItGeometry'
import type { Size } from './strokePath'
import type { PostIt } from './types'

const PRIMARY_BUTTON = 0
/** A press becomes a move only after the pointer travelled this far; below it the release is a click. */
export const POSTIT_DRAG_THRESHOLD_PX = 4
const RESIZE_SELECTOR = '.postit-resize'
const BUTTON_SELECTOR = 'button'
const TEXT_SELECTOR = 'textarea'

type Kind = 'move' | 'resize'
interface Gesture {
  kind: Kind
  pointerId: number
  startX: number
  startY: number
  origin: PostIt
  size: Size
  last: PostIt
  /** False until the pointer passed the threshold (a resize starts moved). */
  moved: boolean
  /** What was pressed, to hand to `onPress` when the gesture ends as a click. */
  target: Element | null
}
type PointerEv = ReactPointerEvent<HTMLElement>

interface Options {
  postit: PostIt
  /** Pixel size of the layer the post-it is normalised against. */
  size: Size
  /** Called ONCE per gesture, on release, with the final geometry. */
  onCommit: (geometry: Geometry) => void
  /** Where a gesture starts from when that is not the stored note (a keyboard move not committed yet). */
  getOrigin?: () => PostIt | null
  /** A press released without reaching the threshold: `target` is what was pressed (the text, the padding...). */
  onPress?: (target: Element) => void
  /** Read-only note outside annotate mode: every press is a move candidate (no resize, buttons or text focus) and `onPress` never runs. */
  moveOnly?: boolean
}

/** Mouse moves with no button down belong to no gesture (the release happened out of our sight). */
const passedThreshold = (g: Gesture, e: PointerEv) =>
  Math.hypot(e.clientX - g.startX, e.clientY - g.startY) >= POSTIT_DRAG_THRESHOLD_PX

const isStale = (e: PointerEv) => e.pointerType === 'mouse' && e.buttons === 0

/**
 * Drag (anywhere on the frame) and resize (corner) of one post-it. Buttons and a text area that already has the
 * focus start nothing (they keep their native behaviour); a press on an unfocused text area is held back with
 * `preventDefault` (no focus, no selection) and, if it never turns into a move, `onPress` focuses it. The live position stays in local state while the
 * pointer moves and is committed once: on release or when capture is lost; a cancel drops it. Unmounting
 * (e.g. a month change) drops it too, since nothing is committed outside `finish`.
 */
export function usePostItGesture({ postit, size, onCommit, getOrigin, onPress, moveOnly = false }: Options) {
  const gesture = useRef<Gesture | null>(null)
  const [live, setLive] = useState<PostIt | null>(null)

  const compute = (g: Gesture, e: PointerEv) => {
    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY
    return g.kind === 'move' ? dragPostIt(g.origin, dx, dy, g.size) : resizePostIt(g.origin, dx, dy, g.size)
  }

  const start = (e: PointerEv) => {
    if (gesture.current || !e.isPrimary || e.button !== PRIMARY_BUTTON) return
    const target = e.target instanceof Element ? e.target : null
    if (!moveOnly) {
      if (target?.closest(BUTTON_SELECTOR)) return
      const text = target?.closest(TEXT_SELECTOR)
      if (text && text === document.activeElement) return // editing: dragging selects text
    }
    e.preventDefault()
    const frame = e.currentTarget
    if (typeof frame.setPointerCapture === 'function') frame.setPointerCapture(e.pointerId)
    const kind: Kind = !moveOnly && target?.closest(RESIZE_SELECTOR) ? 'resize' : 'move'
    const origin = getOrigin?.() ?? postit
    const g: Gesture = {
      kind, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origin, size, last: origin,
      moved: kind === 'resize', target,
    }
    gesture.current = g
    if (g.moved) setLive(origin)
  }

  const move = (e: PointerEv) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId || isStale(e)) return
    if (!g.moved && !passedThreshold(g, e)) return
    g.moved = true
    g.last = compute(g, e)
    setLive(g.last)
  }

  const finish = (e: PointerEv) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    const target = e.currentTarget
    if (typeof target.releasePointerCapture === 'function' && target.hasPointerCapture?.(e.pointerId)) {
      target.releasePointerCapture(e.pointerId)
    }
    const isRelease = e.type === 'pointerup'
    if (!g.moved && isRelease && passedThreshold(g, e)) g.moved = true // a move event may have been coalesced away
    setLive(null)
    if (!g.moved) {
      if (isRelease && g.target && !moveOnly) onPress?.(g.target)
      return
    }
    const final = isRelease ? compute(g, e) : g.last
    const next = roundGeometry(geometryOf(final))
    // Against the CLAMPED origin: a click on an oversized stored note must not rewrite it.
    if (!sameGeometry(next, roundGeometry(geometryOf(clampPostIt(g.origin, floorFraction(g.size)))))) onCommit(next)
  }

  const cancel = (e: PointerEv) => {
    if (gesture.current?.pointerId !== e.pointerId) return
    gesture.current = null
    setLive(null)
  }

  const handlers = {
    onPointerDown: start,
    onPointerMove: move,
    onPointerUp: finish,
    onPointerCancel: cancel,
    onLostPointerCapture: finish,
  }

  return { shown: live ?? postit, isGesturing: live !== null, handlers }
}
