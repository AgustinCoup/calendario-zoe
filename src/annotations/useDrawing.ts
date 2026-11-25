import { useEffect, useReducer, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { newId } from '../domain/id'
import type { Tool } from './brush'
import { findStrokeIdsAlong } from './eraser'
import { toNormalized, type Size } from './strokePath'
import type { AnnotationAction, Point, Stroke } from './types'
import { MAX_POINTS_PER_STROKE } from './validation'

/** Pointer moves shorter than this (in pixels) add no point: keeps strokes small and smooth. */
export const MIN_POINT_DISTANCE_PX = 1.5
const PRIMARY_BUTTON = 0
const NO_IDS: ReadonlySet<string> = new Set()

type BrushGesture = { kind: 'brush'; pointerId: number; rect: DOMRect; tool: Tool; points: Point[] }
/** `erased` is replaced (never mutated) on each addition, so it can drive memoised rendering. */
type EraserGesture = { kind: 'eraser'; pointerId: number; rect: DOMRect; erased: ReadonlySet<string>; last: Point }
type Gesture = BrushGesture | EraserGesture

interface Options {
  mode: boolean
  tool: Tool
  strokes: readonly Stroke[]
  size: Size
  dispatch: (action: AnnotationAction) => void
  /** The gesture is dropped (no dispatch) whenever this changes, e.g. the displayed month. */
  resetKey?: string
}

type PointerEv = ReactPointerEvent<SVGSVGElement>

/** Mouse moves with no button down belong to no gesture (the release happened out of our sight). */
const isStale = (e: PointerEv) => e.pointerType === 'mouse' && e.buttons === 0

/**
 * Pointer-driven drawing and erasing. The gesture lives in a ref (local, never in app state):
 * a brush stroke is dispatched once on pointer-up (one history entry), and so is the whole erase
 * (`removeStrokes`); strokes hit by the eraser are hidden locally meanwhile. Cancelling drops both.
 */
export function useDrawing({ mode, tool, strokes, size, dispatch, resetKey }: Options) {
  const gesture = useRef<Gesture | null>(null)
  const strokesRef = useRef(strokes)
  strokesRef.current = strokes
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  // Moves redraw at most once per frame: a long stroke is not re-rendered for every pointer event.
  const frame = useRef(0)
  const scheduleRedraw = () => {
    if (frame.current !== 0) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      redraw()
    })
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  // Leaving annotate mode or changing month drops the gesture without dispatching anything.
  useEffect(() => {
    if (gesture.current === null) return
    gesture.current = null
    redraw()
  }, [mode, resetKey])

  const eraseAlong = (g: EraserGesture, points: readonly Point[]) => {
    for (const p of points) {
      const candidates = strokesRef.current.filter((s) => !g.erased.has(s.id))
      const ids = findStrokeIdsAlong(candidates, g.last, p, size)
      g.last = p
      if (ids.length > 0) g.erased = new Set([...g.erased, ...ids])
    }
  }

  const addPoints = (g: BrushGesture, points: readonly Point[]) => {
    for (const p of points) {
      if (g.points.length >= MAX_POINTS_PER_STROKE) return
      const last = g.points.at(-1)
      if (last && Math.hypot((p.x - last.x) * g.rect.width, (p.y - last.y) * g.rect.height) < MIN_POINT_DISTANCE_PX) continue
      g.points.push(p)
    }
  }

  const onPointerDown = (e: PointerEv) => {
    if (!mode || gesture.current || !e.isPrimary || e.button !== PRIMARY_BUTTON) return
    e.preventDefault()
    const svg = e.currentTarget
    if (typeof svg.setPointerCapture === 'function') svg.setPointerCapture(e.pointerId)
    const rect = svg.getBoundingClientRect()
    const start = toNormalized(e.clientX, e.clientY, rect)
    if (tool.kind === 'eraser') {
      const g: EraserGesture = { kind: 'eraser', pointerId: e.pointerId, rect, erased: NO_IDS, last: start }
      gesture.current = g
      eraseAlong(g, [start])
    } else {
      const g: BrushGesture = { kind: 'brush', pointerId: e.pointerId, rect, tool, points: [] }
      gesture.current = g
      addPoints(g, [start])
    }
    redraw()
  }

  const onPointerMove = (e: PointerEv) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId || isStale(e)) return
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? []
    const points = (coalesced.length > 0 ? coalesced : [e]).map((c) => toNormalized(c.clientX, c.clientY, g.rect))
    if (g.kind === 'eraser') {
      const before = g.erased
      eraseAlong(g, points)
      if (g.erased !== before) redraw()
      return
    }
    addPoints(g, points)
    scheduleRedraw()
  }

  /** Pointer-up and lost capture: whatever was collected is committed in one dispatch. */
  const finish = (e: PointerEv) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    const svg = e.currentTarget
    if (typeof svg.releasePointerCapture === 'function' && svg.hasPointerCapture?.(e.pointerId)) {
      svg.releasePointerCapture(e.pointerId)
    }
    const end = toNormalized(e.clientX, e.clientY, g.rect)
    const isRelease = e.type === 'pointerup'
    if (g.kind === 'eraser') {
      if (isRelease) eraseAlong(g, [end])
      if (g.erased.size > 0) dispatch({ type: 'removeStrokes', ids: [...g.erased] })
    } else {
      if (isRelease) addPoints(g, [end])
      const points = [...g.points]
      if (points.length > 0) {
        dispatch({ type: 'addStroke', stroke: { id: newId(), color: g.tool.color, width: g.tool.width, points } })
      }
    }
    redraw()
  }

  const onPointerCancel = (e: PointerEv) => {
    if (gesture.current?.pointerId !== e.pointerId) return
    gesture.current = null
    redraw()
  }

  const current = gesture.current
  return {
    draft: current?.kind === 'brush' ? { points: current.points, tool: current.tool } : null,
    hidden: current?.kind === 'eraser' ? current.erased : NO_IDS,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finish,
      onPointerCancel,
      onLostPointerCapture: finish,
    },
  }
}
