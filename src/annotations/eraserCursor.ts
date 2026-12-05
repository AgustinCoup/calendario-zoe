import type { ThemeName } from '../theme/themes'

/**
 * A data URI cannot read CSS variables, so the cursor repeats three theme tokens as literals: --ink, --cream and
 * --brass2 of each theme. A test (eraserCursor.test.ts) keeps them equal to theme.css.
 */
const CURSOR_COLORS: Readonly<Record<ThemeName, { ink: string; cream: string; brass2: string }>> = {
  forest: { ink: '#2b2114', cream: '#f6ecd0', brass2: '#fce3a0' },
  dark: { ink: '#efe4cb', cream: '#f3e9d2', brass2: '#e3c47e' },
  blue: { ink: '#14223a', cream: '#eef3f8', brass2: '#f0dca0' },
}
const CURSOR_SIZE_PX = 22
const HALF = CURSOR_SIZE_PX / 2
/** The cream fill is see-through: `55` is its hex alpha (about a third). */
const FILL_ALPHA = '55'

/** The eraser's circle cursor drawn with the colours of `theme`. */
export function eraserCursor(theme: ThemeName): string {
  const c = CURSOR_COLORS[theme]
  const hex = (color: string) => `%23${color.slice(1)}`
  return (
    `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='${CURSOR_SIZE_PX}' height='${CURSOR_SIZE_PX}'>` +
    `<circle cx='${HALF}' cy='${HALF}' r='9' fill='${hex(c.cream)}${FILL_ALPHA}' stroke='${hex(c.ink)}' stroke-width='2'/>` +
    `<circle cx='${HALF}' cy='${HALF}' r='7' fill='none' stroke='${hex(c.brass2)}' stroke-width='1'/></svg>") ${HALF} ${HALF}, cell`
  )
}
