import type { PostIt } from './types'
import type { Size } from './strokePath'

/** UI limits (as a fraction of the layer); tighter than the reducer's 0.05-1 backstop. */
export const POSTIT_MIN_SIZE = 0.08
export const POSTIT_MAX_SIZE = 0.6
/** Size of a new post-it. */
export const POSTIT_DEFAULT_W = 0.16
export const POSTIT_DEFAULT_H = 0.2

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const finiteOr = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback)

/** The geometry of a post-it, which is all a drag or a resize changes. */
export type Geometry = Pick<PostIt, 'x' | 'y' | 'w' | 'h'>

/** Keeps the post-it entirely inside 0-1 with a size between the UI minimum and maximum. */
export function clampPostIt(p: PostIt): PostIt {
  const w = clamp(finiteOr(p.w, POSTIT_MIN_SIZE), POSTIT_MIN_SIZE, POSTIT_MAX_SIZE)
  const h = clamp(finiteOr(p.h, POSTIT_MIN_SIZE), POSTIT_MIN_SIZE, POSTIT_MAX_SIZE)
  return {
    ...p,
    w,
    h,
    x: clamp(finiteOr(p.x, 0), 0, 1 - w),
    y: clamp(finiteOr(p.y, 0), 0, 1 - h),
  }
}

/** Pointer movement in layer pixels as a fraction of the layer: width for x, height for y. */
export function pointerDeltaToNormalized(dxPx: number, dyPx: number, size: Size): { dx: number; dy: number } {
  if (!(size.w > 0) || !(size.h > 0)) return { dx: 0, dy: 0 }
  return { dx: dxPx / size.w, dy: dyPx / size.h }
}

export function dragPostIt(origin: PostIt, dxPx: number, dyPx: number, size: Size): PostIt {
  const { dx, dy } = pointerDeltaToNormalized(dxPx, dyPx, size)
  const start = clampPostIt(origin)
  return clampPostIt({ ...start, x: start.x + dx, y: start.y + dy })
}

/** Bottom-right corner: the top-left stays put, so the size is limited by the room left to the edge. */
export function resizePostIt(origin: PostIt, dxPx: number, dyPx: number, size: Size): PostIt {
  const { dx, dy } = pointerDeltaToNormalized(dxPx, dyPx, size)
  const start = clampPostIt(origin)
  return {
    ...start,
    w: clamp(start.w + dx, POSTIT_MIN_SIZE, Math.min(POSTIT_MAX_SIZE, 1 - start.x)),
    h: clamp(start.h + dy, POSTIT_MIN_SIZE, Math.min(POSTIT_MAX_SIZE, 1 - start.y)),
  }
}

export const geometryOf = ({ x, y, w, h }: PostIt): Geometry => ({ x, y, w, h })
export const sameGeometry = (a: Geometry, b: Geometry) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
