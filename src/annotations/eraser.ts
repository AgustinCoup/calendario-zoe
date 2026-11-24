import { strokeWidthPx } from './brush'
import type { Size } from './strokePath'
import type { Point, Stroke } from './types'

/** Extra reach of the eraser around the visible stroke, in pixels. */
export const ERASER_TOLERANCE_PX = 6

interface Bounds { minX: number; maxX: number; minY: number; maxY: number }

// Strokes are immutable, so the bounding box is computed once per stroke object.
const boundsCache = new WeakMap<Stroke, Bounds>()

function boundsOf(stroke: Stroke): Bounds {
  const cached = boundsCache.get(stroke)
  if (cached) return cached
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  for (const { x, y } of stroke.points) {
    if (x < bounds.minX) bounds.minX = x
    if (x > bounds.maxX) bounds.maxX = x
    if (y < bounds.minY) bounds.minY = y
    if (y > bounds.maxY) bounds.maxY = y
  }
  boundsCache.set(stroke, bounds)
  return bounds
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

function touches(stroke: Stroke, p: Point, size: Size): boolean {
  const reach = strokeWidthPx(stroke.width, size.w) / 2 + ERASER_TOLERANCE_PX
  const b = boundsOf(stroke)
  // Cheap rejection first: the pointer must be inside the bounding box grown by the reach.
  if (
    p.x * size.w < b.minX * size.w - reach || p.x * size.w > b.maxX * size.w + reach ||
    p.y * size.h < b.minY * size.h - reach || p.y * size.h > b.maxY * size.h + reach
  ) return false
  const px = p.x * size.w
  const py = p.y * size.h
  const pts = stroke.points
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const next = pts[i + 1] ?? a
    if (distanceToSegment(px, py, a.x * size.w, a.y * size.h, next.x * size.w, next.y * size.h) <= reach) return true
  }
  return false
}

/** Ids of the strokes whose polyline lies under the (normalised) point; the eraser removes them whole. */
export function findStrokeIdsAt(strokes: readonly Stroke[], p: Point, size: Size): string[] {
  return strokes.filter((s) => touches(s, p, size)).map((s) => s.id)
}
