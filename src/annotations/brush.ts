import type { BrushColor, BrushWidth } from './types'

export interface Tool { kind: 'brush' | 'eraser'; color: BrushColor; width: BrushWidth }

export const DEFAULT_TOOL: Tool = { kind: 'brush', color: 'ink', width: 'medium' }

/** Theme tokens for the palette (ink #2b2114, red #9a3329, moss #4d6e3a, brass #c9a85c). */
export const COLOR_VARS: Readonly<Record<BrushColor, string>> = {
  ink: 'var(--ink)',
  red: 'var(--hi)',
  moss: 'var(--lo)',
  brass: 'var(--brass)',
}

export const COLOR_LABELS: Readonly<Record<BrushColor, string>> = {
  ink: 'Tinta',
  red: 'Rojo',
  moss: 'Verde',
  brass: 'Latón',
}

export const WIDTH_LABELS: Readonly<Record<BrushWidth, string>> = {
  thin: 'Trazo fino',
  medium: 'Trazo medio',
  thick: 'Trazo grueso',
}

/** Stroke widths as a fraction of the grid width, so they scale when the window is resized (~2, 4 and 8 px at 1440 px). */
export const WIDTH_FRACTION: Readonly<Record<BrushWidth, number>> = {
  thin: 0.0014,
  medium: 0.0028,
  thick: 0.0056,
}

// A data URI cannot read CSS variables, so the cursor repeats three theme colours as literals:
// ink (--ink #2b2114), cream (--cream #f6ecd0) and brass2 (--brass2 #ecd391). Keep them in step with theme.css.
const CURSOR_INK = '%232b2114'
const CURSOR_CREAM = '%23f6ecd0'
const CURSOR_BRASS = '%23ecd391'
const CURSOR_SIZE_PX = 22
export const ERASER_CURSOR =
  `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='${CURSOR_SIZE_PX}' height='${CURSOR_SIZE_PX}'>` +
  `<circle cx='11' cy='11' r='9' fill='${CURSOR_CREAM}55' stroke='${CURSOR_INK}' stroke-width='2'/>` +
  `<circle cx='11' cy='11' r='7' fill='none' stroke='${CURSOR_BRASS}' stroke-width='1'/></svg>") ${CURSOR_SIZE_PX / 2} ${CURSOR_SIZE_PX / 2}, cell`

export const strokeWidthPx = (width: BrushWidth, gridWidth: number) => WIDTH_FRACTION[width] * gridWidth

/** Unique id for a stroke; `crypto.randomUUID` needs a secure context, so keep a fallback. */
export function newStrokeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
