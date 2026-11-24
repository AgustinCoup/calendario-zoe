export const GRID_COLS = 7
export const GRID_CELLS = 42

/** Where a navigation key leads; `{ shift }` asks the caller to change month instead of moving. */
export type NavMove = { index: number } | { shift: -1 | 1 } | null

const lastVisibleAtOrBefore = (index: number, hidden: boolean[]): number => {
  let i = index
  while (i > 0 && hidden[i]) i--
  return i
}

/**
 * Next focus for an arrow/Home/End/Page key from `index` in the 6x7 grid. Cells covered by a spanning
 * cell (`hidden`) are skipped: the spanning cell is the one on their left. Edges stay put.
 */
export function navigate(key: string, index: number, hidden: boolean[]): NavMove {
  const row = Math.floor(index / GRID_COLS)
  switch (key) {
    case 'ArrowLeft': {
      const next = lastVisibleAtOrBefore(index - 1, hidden)
      return index === 0 || next < 0 ? { index } : { index: next }
    }
    case 'ArrowRight': {
      let next = index + 1
      while (next < GRID_CELLS && hidden[next]) next++
      return { index: next < GRID_CELLS ? next : index }
    }
    case 'ArrowUp':
      return { index: index - GRID_COLS >= 0 ? lastVisibleAtOrBefore(index - GRID_COLS, hidden) : index }
    case 'ArrowDown':
      return { index: index + GRID_COLS < GRID_CELLS ? lastVisibleAtOrBefore(index + GRID_COLS, hidden) : index }
    case 'Home':
      return { index: row * GRID_COLS }
    case 'End':
      return { index: lastVisibleAtOrBefore(row * GRID_COLS + GRID_COLS - 1, hidden) }
    case 'PageUp':
      return { shift: -1 }
    case 'PageDown':
      return { shift: 1 }
    default:
      return null
  }
}
