import { useEffect, useReducer, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { newStrokeId, type Tool } from './brush'
import { findStrokeIdsAt } from './eraser'
import { toNormalized, type Size } from './strokePath'
import type { AnnotationAction, Point, Stroke } from './types'
import { MAX_POINTS_PER_STROKE } from './validation'

/** Pointer moves shorter than this (in pixels) add no point: keeps strokes small and smooth. */
export const MIN_POINT_DISTANCE_PX = 1.5
const PRIMARY_BUTTON = 0

type Gesture =
  | { kind: 'brush'; pointerId: number; rect: DOMRect; tool: Tool; points: Point[] }
  | { kind: 'eraser'; pointerId: number; rect: DOMRect; erased: Set<string> }

interface Options {
  mode: boolean
  tool: Tool
  strokes: readonly Stroke[]
  size: Size
  dispatch: (action: AnnotationAction) => void
}

type PointerEv = ReactPointerEvent<SVGSVGElement>

/**
 * Pointer-driven drawing and erasing. The stroke being drawn lives in a ref (it is local, never in app
 * state) and is dispatched once on pointer-up, so a stroke is one history entry.
 */
export function useDrawing({ mode, tool, strokes, size, dispatch }: Options) {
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

  useEffect(() => {
    if (mode) return
    gesture.current = null
    redraw()
  }, [mode])

  const eraseAt = (g: Extract<Gesture, { kind: 'eraser' }>, e: PointerEv) => {
    const p = toNormalized(e.clientX, e.clientY, g.rect)
    for (const id of findStrokeIdsAt(strokesRef.current, p, size)) {
      if (g.erased.has(id)) continue
      g.erased.add(id)
      dispatch({ type: 'removeStroke', id })
    }
  }

  const addPoint = (g: Extract<Gesture, { kind: 'brush' }>, clientX: number, clientY: number) => {
    if (g.points.length >= MAX_POINTS_PER_STROKE) return
    const p = toNormalized(clientX, clientY, g.rect)
    const last = g.points.at(-1)
    if (last && Math.hypot((p.x - last.x) * g.rect.width, (p.y - last.y) * g.rect.height) < MIN_POINT_DISTANCE_PX) return
    g.points.push(p)
  }

  const onPointerDown = (e: PointerEv) => {
    if (!mode || gesture.current || e.button !== PRIMARY_BUTTON) return
    e.preventDefault()
    const svg = e.currentTarget
    if (typeof svg.setPointerCapture === 'function') svg.setPointerCapture(e.pointerId)
    const rect = svg.getBoundingClientRect()
    if (tool.kind === 'eraser') {
      const g: Gesture = { kind: 'eraser', pointerId: e.pointerId, rect, erased: new Set() }
      gesture.current = g
      eraseAt(g, e)
      return
    }
    const g: Gesture = { kind: 'brush', pointerId: e.pointerId, rect, tool, points: [] }
    gesture.current = g
    addPoint(g, e.clientX, e.clientY)
    redraw()
  }

  const onPointerMove = (e: PointerEv) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    if (g.kind === 'eraser') return eraseAt(g, e)
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const c of coalesced.length > 0 ? coalesced : [e]) addPoint(g, c.clientX, c.clientY)
    scheduleRedraw()
  }

  const finish = (e: PointerEv) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    if (typeof e.currentTarget.releasePointerCapture === 'function' && e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (g.kind === 'eraser') return
    addPoint(g, e.clientX, e.clientY)
    const points = [...g.points]
    if (points.length > 0) dispatch({ type: 'addStroke', stroke: { id: newStrokeId(), color: g.tool.color, width: g.tool.width, points } })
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
    handlers: { onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel },
  }
}
