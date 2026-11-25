import { isPanelDropId } from './resolveDrop'

/**
 * While the day panel is open its list is the only valid target: the grid cells and
 * the tray sit behind the backdrop. Outside the panel the list is returned untouched.
 */
export function scopeToOpenPanel<T extends { id: string | number }>(containers: readonly T[]): T[] {
  const inPanel = containers.filter((c) => isPanelDropId(String(c.id)))
  return inPanel.length > 0 ? inPanel : [...containers]
}
