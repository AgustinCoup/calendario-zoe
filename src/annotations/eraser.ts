import { strokeWidthPx } from './brush'
import type { Size } from './strokePath'
import type { Point, Stroke } from './types'

/** Extra reach of the eraser around the visible stroke, in pixels. */
export const ERASER_TOLERANCE_PX = 6

interface Box { minX: number; maxX: number; minY: number; maxY: number }
/** A run of consecutive points (normalised box); `first`..`last` are inclusive point indexes. */
interface Chunk extends Box { first: number; last: number }
interface Bounds extends Box { chunks: Chunk[] }

/** Points per chunk: a swipe only walks the segments of the chunks its path actually reaches. */
const CHUNK_POINTS = 64

// Strokes are immutable, so the boxes are computed once per stroke object.
const boundsCache = new WeakMap<Stroke, Bounds>()

function boxOf(points: readonly Point[], first: number, last: number): Box {
  const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  for (let i = first; i <= last; i++) {
    const { x, y } = points[i]
    if (x < box.minX) box.minX = x
    if (x > box.maxX) box.maxX = x
    if (y < box.minY) box.minY = y
    if (y > box.maxY) box.maxY = y
  }
  return box
}

function boundsOf(stroke: Stroke): Bounds {
  const cached = boundsCache.get(stroke)
  if (cached) return cached
  const pts = stroke.points
  const chunks: Chunk[] = []
  for (let first = 0; first < pts.length; first += CHUNK_POINTS) {
    const last = Math.min(first + CHUNK_POINTS, pts.length - 1) // shares its end point with the next chunk
    chunks.push({ ...boxOf(pts, first, last), first, last })
  }
  const bounds = { ...boxOf(pts, 0, pts.length - 1), chunks }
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

const orient = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)

function segmentsCross(a: Seg, b: Seg): boolean {
  const d1 = orient(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1)
  const d2 = orient(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2)
  const d3 = orient(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1)
  const d4 = orient(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2)
  return d1 * d2 < 0 && d3 * d4 < 0
}

interface Seg { x1: number; y1: number; x2: number; y2: number }

function segmentDistance(a: Seg, b: Seg): number {
  if (segmentsCross(a, b)) return 0
  return Math.min(
    distanceToSegment(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2),
    distanceToSegment(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2),
    distanceToSegment(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2),
    distanceToSegment(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2),
  )
}

const overlaps = (box: Box, path: Seg, size: Size, reach: number) =>
  Math.max(path.x1, path.x2) >= box.minX * size.w - reach && Math.min(path.x1, path.x2) <= box.maxX * size.w + reach &&
  Math.max(path.y1, path.y2) >= box.minY * size.h - reach && Math.min(path.y1, path.y2) <= box.maxY * size.h + reach

/** True when the pointer path `path` (pixels) comes within the stroke's reach of its polyline. */
function touches(stroke: Stroke, path: Seg, size: Size): boolean {
  const reach = strokeWidthPx(stroke.width, size.w) / 2 + ERASER_TOLERANCE_PX
  const bounds = boundsOf(stroke)
  if (!overlaps(bounds, path, size, reach)) return false
  const pts = stroke.points
  for (const chunk of bounds.chunks) {
    if (!overlaps(chunk, path, size, reach)) continue
    for (let i = chunk.first; i <= chunk.last; i++) {
      const a = pts[i]
      const next = pts[i + 1] ?? a
      const seg = { x1: a.x * size.w, y1: a.y * size.h, x2: next.x * size.w, y2: next.y * size.h }
      if (segmentDistance(path, seg) <= reach) return true
    }
  }
  return false
}

/**
 * Ids of the strokes crossed by the pointer moving in a straight line from `from` to `to` (normalised),
 * so a fast swipe cannot skip a stroke between two samples. The eraser removes them whole.
 */
export function findStrokeIdsAlong(strokes: readonly Stroke[], from: Point, to: Point, size: Size): string[] {
  const path = { x1: from.x * size.w, y1: from.y * size.h, x2: to.x * size.w, y2: to.y * size.h }
  return strokes.filter((s) => touches(s, path, size)).map((s) => s.id)
}

/** Ids of the strokes whose polyline lies under the (normalised) point. */
export function findStrokeIdsAt(strokes: readonly Stroke[], p: Point, size: Size): string[] {
  return findStrokeIdsAlong(strokes, p, p, size)
}
