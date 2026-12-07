/**
 * Trackpad or mouse wheel? Browsers do not say, so this guesses from the events themselves. A trackpad sends pixel
 * deltas that are small (often fractional) and dense; a mouse sends notches of ~100 px (pixel mode) or a few lines
 * (Firefox, line mode). Anything unsure is a mouse wheel: it then makes one animated step, as before.
 */

/** A pixel delta at least this big is a mouse notch (100-120 px; 40+ even at 250 % zoom), never a trackpad. */
export const TRACKPAD_MAX_DELTA_PX = 40
/** Two small deltas at most this far apart are one trackpad stream (trackpads send one every 8-17 ms). */
export const DENSE_GAP_MS = 100
const PIXEL_MODE = 0

type WheelLike = Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'timeStamp'>

const isSmallPixelDelta = (e: WheelLike) => e.deltaMode === PIXEL_MODE && e.deltaY !== 0 && Math.abs(e.deltaY) < TRACKPAD_MAX_DELTA_PX

/** True when `e` (with the wheel event just before it, if any) looks like a trackpad: small and fractional, or small and dense. */
export function isTrackpadWheel(e: WheelLike, previous?: WheelLike): boolean {
  if (!isSmallPixelDelta(e)) return false
  if (!Number.isInteger(e.deltaY)) return true
  return previous !== undefined && isSmallPixelDelta(previous) && e.timeStamp - previous.timeStamp <= DENSE_GAP_MS
}
