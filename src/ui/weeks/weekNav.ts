const DAYS_PER_WEEK = 7

/**
 * Next focus for an arrow/Home/End key from `index` among `total` consecutive days laid out in rows of 7.
 * The edges of the visible weeks clamp, as the month grid's edges do: the arrows move between days and never step.
 * Stepping weeks is PageUp/PageDown (handled by the grid) and the wheel; any other key returns null.
 */
export function navigateWeeks(key: string, index: number, total: number): number | null {
  const row = Math.floor(index / DAYS_PER_WEEK)
  const clamp = (i: number) => Math.min(total - 1, Math.max(0, i))
  switch (key) {
    case 'ArrowLeft':
      return clamp(index - 1)
    case 'ArrowRight':
      return clamp(index + 1)
    case 'ArrowUp':
      return index - DAYS_PER_WEEK >= 0 ? index - DAYS_PER_WEEK : index
    case 'ArrowDown':
      return index + DAYS_PER_WEEK < total ? index + DAYS_PER_WEEK : index
    case 'Home':
      return row * DAYS_PER_WEEK
    case 'End':
      return clamp(row * DAYS_PER_WEEK + DAYS_PER_WEEK - 1)
    default:
      return null
  }
}
