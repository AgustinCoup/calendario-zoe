/*
 * Where a dropped task was when it was let go (spec tanda 3 §9.3: it slides from there to its place). The drag
 * shell notes it as the drop happens; the FLIP of the commit the drop causes (useFlip) starts that task from it, in
 * every list that draws the task. Only that commit: the note is gone by the next frame.
 */

const PREVIEW_SELECTOR = '[data-testid="drag-preview"]'
const origins = new Map<string, DOMRect>()

export function noteDropOrigin(itemId: string, rect: DOMRect): void {
  origins.set(itemId, rect)
  requestAnimationFrame(() => {
    if (origins.get(itemId) === rect) origins.delete(itemId)
  })
}

/** The drag preview (what followed the pointer or the keys) is where the task was dropped; none on screen, no note. */
export function notePreviewDrop(itemId: string): void {
  const preview = document.querySelector(PREVIEW_SELECTOR)
  if (preview) noteDropOrigin(itemId, preview.getBoundingClientRect())
}

/** The drop point of `itemId`, if it was dropped in this frame. */
export const dropOriginOf = (itemId: string): DOMRect | undefined => origins.get(itemId)
