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

/**
 * The CSS pixel floor of a note (min-width / min-height in postits.css), in rem. A note smaller than this is
 * RENDERED at the floor, so its position must leave room for it or it would stick out of the layer.
 */
export const POSTIT_FLOOR_REM = { w: 8.5, h: 4.5 }
const DEFAULT_REM_PX = 16
const NO_FLOOR: Size = { w: 0, h: 0 }

/** The floor in pixels, for the root font size in force (the user may have changed it). */
export function postItFloorPx(): Size {
  const rem = typeof document === 'undefined' ? NaN : parseFloat(getComputedStyle(document.documentElement).fontSize)
  const px = Number.isFinite(rem) && rem > 0 ? rem : DEFAULT_REM_PX
  return { w: POSTIT_FLOOR_REM.w * px, h: POSTIT_FLOOR_REM.h * px }
}

/** The floor as a fraction of the layer; none while the layer has no measured size. */
export function floorFraction(size: Size, floorPx: Size = postItFloorPx()): Size {
  if (!(size.w > 0) || !(size.h > 0)) return NO_FLOOR
  return { w: floorPx.w / size.w, h: floorPx.h / size.h }
}

/**
 * Keeps the post-it entirely inside 0-1 with a size between the UI minimum and maximum. `floor` (fractions)
 * is the room a note really takes when it is rendered at its pixel floor: the position leaves that much space.
 */
export function clampPostIt(p: PostIt, floor: Size = NO_FLOOR): PostIt {
  const w = clamp(finiteOr(p.w, POSTIT_MIN_SIZE), POSTIT_MIN_SIZE, POSTIT_MAX_SIZE)
  const h = clamp(finiteOr(p.h, POSTIT_MIN_SIZE), POSTIT_MIN_SIZE, POSTIT_MAX_SIZE)
  return {
    ...p,
    w,
    h,
    x: clamp(finiteOr(p.x, 0), 0, Math.max(0, 1 - Math.max(w, floor.w))),
    y: clamp(finiteOr(p.y, 0), 0, Math.max(0, 1 - Math.max(h, floor.h))),
  }
}

/** Pointer movement in layer pixels as a fraction of the layer: width for x, height for y. */
export function pointerDeltaToNormalized(dxPx: number, dyPx: number, size: Size): { dx: number; dy: number } {
  if (!(size.w > 0) || !(size.h > 0)) return { dx: 0, dy: 0 }
  return { dx: dxPx / size.w, dy: dyPx / size.h }
}

export function dragPostIt(origin: PostIt, dxPx: number, dyPx: number, size: Size): PostIt {
  const { dx, dy } = pointerDeltaToNormalized(dxPx, dyPx, size)
  const floor = floorFraction(size)
  const start = clampPostIt(origin, floor)
  return clampPostIt({ ...start, x: start.x + dx, y: start.y + dy }, floor)
}

/** Moves by a fraction of the layer (keyboard), staying inside it. */
export function nudgePostIt(p: PostIt, dx: number, dy: number, size: Size): PostIt {
  const floor = floorFraction(size)
  const start = clampPostIt(p, floor)
  return clampPostIt({ ...start, x: start.x + dx, y: start.y + dy }, floor)
}

/** Resizes by a fraction of the layer (keyboard), keeping the top-left corner and the size limits. */
export function growPostIt(p: PostIt, dw: number, dh: number, size: Size): PostIt {
  const start = clampPostIt(p, floorFraction(size))
  return {
    ...start,
    w: clamp(start.w + dw, POSTIT_MIN_SIZE, Math.min(POSTIT_MAX_SIZE, 1 - start.x)),
    h: clamp(start.h + dh, POSTIT_MIN_SIZE, Math.min(POSTIT_MAX_SIZE, 1 - start.y)),
  }
}

/** Bottom-right corner: the top-left stays put, so the size is limited by the room left to the edge. */
export function resizePostIt(origin: PostIt, dxPx: number, dyPx: number, size: Size): PostIt {
  const { dx, dy } = pointerDeltaToNormalized(dxPx, dyPx, size)
  return growPostIt(origin, dx, dy, size)
}

export const geometryOf = ({ x, y, w, h }: PostIt): Geometry => ({ x, y, w, h })
export const sameGeometry = (a: Geometry, b: Geometry) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h

const GEOMETRY_SCALE = 10 ** 4
/** Four decimals: keeps stored geometry tidy and stops float drift from repeated keyboard steps. */
export const roundGeometry = ({ x, y, w, h }: Geometry): Geometry => {
  const r = (v: number) => Math.round(v * GEOMETRY_SCALE) / GEOMETRY_SCALE
  return { x: r(x), y: r(y), w: r(w), h: r(h) }
}
