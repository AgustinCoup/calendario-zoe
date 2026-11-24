import type { Point } from './types'

export interface Size { w: number; h: number }

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : v > 0 ? 1 : 0)
const PATH_DECIMALS = 2
const fmt = (v: number) => String(Number.isFinite(v) ? Number(v.toFixed(PATH_DECIMALS)) : 0)

/** Pointer position relative to `rect`, clamped to 0-1 (a stroke with a point outside is rejected as a whole). */
export function toNormalized(clientX: number, clientY: number, rect: DOMRect): Point {
  if (!(rect.width > 0) || !(rect.height > 0)) return { x: 0, y: 0 }
  return { x: clamp01((clientX - rect.left) / rect.width), y: clamp01((clientY - rect.top) / rect.height) }
}

/**
 * SVG path in pixels for normalised points. One point gives a zero-length segment (a dot with round
 * caps); three or more are smoothed with quadratic curves whose end points are the segment midpoints.
 */
export function strokeToPath(points: readonly Point[], size: Size): string {
  if (points.length === 0) return ''
  const px = points.map((p) => ({ x: p.x * size.w, y: p.y * size.h }))
  const at = (p: { x: number; y: number }) => `${fmt(p.x)} ${fmt(p.y)}`
  if (px.length === 1) return `M${at(px[0])}L${at(px[0])}`
  const parts = [`M${at(px[0])}`]
  for (let i = 1; i < px.length - 1; i++) {
    const mid = { x: (px[i].x + px[i + 1].x) / 2, y: (px[i].y + px[i + 1].y) / 2 }
    // The last segment ends on the final point itself, so the stroke reaches where the pointer was released.
    const end = i === px.length - 2 ? px[i + 1] : mid
    parts.push(`Q${at(px[i])} ${at(end)}`)
  }
  if (px.length === 2) parts.push(`L${at(px[1])}`)
  return parts.join('')
}
