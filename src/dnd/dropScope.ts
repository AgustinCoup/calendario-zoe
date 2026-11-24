import { isPriorityDropId } from './resolveDrop'

/**
 * While the day panel is open its priority groups are the only valid targets: the grid cells and
 * the tray sit behind the backdrop. Outside the panel the list is returned untouched.
 */
export function scopeToOpenPanel<T extends { id: string | number }>(containers: readonly T[]): T[] {
  const inPanel = containers.filter((c) => isPriorityDropId(String(c.id)))
  return inPanel.length > 0 ? inPanel : [...containers]
}
