export interface History<T> {
  /** Records `s`, the state as it was BEFORE a change. Discards the redo stack. */
  push(s: T): void
  /** Returns the previous state (remembering `current` for redo), or null if none. */
  undo(current: T): T | null
  redo(current: T): T | null
  canUndo(): boolean
  canRedo(): boolean
}

export const DEFAULT_HISTORY_LIMIT = 100

export function createHistory<T>(limit: number = DEFAULT_HISTORY_LIMIT): History<T> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('history limit must be a positive integer')
  }
  let past: T[] = []
  let future: T[] = []
  const bounded = (list: T[]) => (list.length > limit ? list.slice(list.length - limit) : list)

  return {
    push(s) {
      past = bounded([...past, s])
      future = []
    },
    undo(current) {
      if (past.length === 0) return null
      const previous = past[past.length - 1]
      past = past.slice(0, -1)
      future = [...future, current]
      return previous
    },
    redo(current) {
      if (future.length === 0) return null
      const next = future[future.length - 1]
      future = future.slice(0, -1)
      past = bounded([...past, current])
      return next
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  }
}
