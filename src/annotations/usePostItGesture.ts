import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { clampPostIt, dragPostIt, floorFraction, geometryOf, resizePostIt, roundGeometry, sameGeometry, type Geometry } from './postItGeometry'
import type { Size } from './strokePath'
import type { PostIt } from './types'

const PRIMARY_BUTTON = 0

type Kind = 'move' | 'resize'
interface Gesture { kind: Kind; pointerId: number; startX: number; startY: number; origin: PostIt; size: Size; last: PostIt }
type PointerEv = ReactPointerEvent<HTMLElement>

interface Options {
  postit: PostIt
  /** Pixel size of the layer the post-it is normalised against. */
  size: Size
  /** Called ONCE per gesture, on release, with the final geometry. */
  onCommit: (geometry: Geometry) => void
  /** Where a gesture starts from when that is not the stored note (a keyboard move not committed yet). */
  getOrigin?: () => PostIt | null
}

/** Mouse moves with no button down belong to no gesture (the release happened out of our sight). */
const isStale = (e: PointerEv) => e.pointerType === 'mouse' && e.buttons === 0

/**
 * Drag (header) and resize (corner) of one post-it. The live position stays in local state while the
 * pointer moves and is committed once: on release or when capture is lost; a cancel drops it. Unmounting
 * (e.g. a month change) drops it too, since nothing is committed outside `finish`.
 */
export function usePostItGesture({ postit, size, onCommit, getOrigin }: Options) {
  const gesture = useRef<Gesture | null>(null)
  const [live, setLive] = useState<PostIt | null>(null)

  const compute = (g: Gesture, e: PointerEv) => {
    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY
    return g.kind === 'move' ? dragPostIt(g.origin, dx, dy, g.size) : resizePostIt(g.origin, dx, dy, g.size)
  }

  const start = (kind: Kind) => (e: PointerEv) => {
    if (gesture.current || !e.isPrimary || e.button !== PRIMARY_BUTTON) return
    e.preventDefault()
    const target = e.currentTarget
    if (typeof target.setPointerCapture === 'function') target.setPointerCapture(e.pointerId)
    const origin = getOrigin?.() ?? postit
    const g: Gesture = { kind, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origin, size, last: origin }
    gesture.current = g
    setLive(origin)
  }

  const move = (e: PointerEv) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId || isStale(e)) return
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
    const final = e.type === 'pointerup' ? compute(g, e) : g.last
    setLive(null)
    const next = roundGeometry(geometryOf(final))
    // Against the CLAMPED origin: a click on an oversized stored note must not rewrite it.
    if (!sameGeometry(next, roundGeometry(geometryOf(clampPostIt(g.origin, floorFraction(g.size)))))) onCommit(next)
  }

  const cancel = (e: PointerEv) => {
    if (gesture.current?.pointerId !== e.pointerId) return
    gesture.current = null
    setLive(null)
  }

  const handlersFor = (kind: Kind) => ({
    onPointerDown: start(kind),
    onPointerMove: move,
    onPointerUp: finish,
    onPointerCancel: cancel,
    onLostPointerCapture: finish,
  })

  return { shown: live ?? postit, isGesturing: live !== null, move: handlersFor('move'), resize: handlersFor('resize') }
}
