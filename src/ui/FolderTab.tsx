import type { MouseEvent } from 'react'
import { useDropTarget } from '../dnd/useDropTarget'
import { textColorOn } from './folderColors'
import { useThemeColors } from '../theme/ThemeContext'

export const tasksLabel = (n: number): string => (n === 1 ? '1 tarea' : `${n} tareas`)

interface Props {
  /** `data-folder-tab` value: the folder id, or `undated` for the "Sin fecha" tab. */
  tabId: string
  name: string
  color: string
  count: number
  /** The drop target this tab stands for (`folder:<id>`, or `tray` for "Sin fecha"). */
  dropId: string
  isPressed: boolean
  tabIndex: 0 | -1
  onToggle: (tabId: string) => void
  onContextMenu?: (e: MouseEvent<HTMLButtonElement>, tabId: string) => void
}

/** One tab of the folder strip: the folder colour with an AA label, its task count, and a drop target. */
export function FolderTab({ tabId, name, color, count, dropId, isPressed, tabIndex, onToggle, onContextMenu }: Props) {
  const drop = useDropTarget(dropId)
  const theme = useThemeColors()
  return (
    <button
      ref={drop.ref}
      {...drop.attrs}
      type="button"
      className={`strip-tab${isPressed ? ' active' : ''}${drop.isOver ? ' drop-over' : ''}`}
      data-folder-tab={tabId}
      aria-pressed={isPressed}
      aria-label={`${name}, ${tasksLabel(count)}`}
      tabIndex={tabIndex}
      style={{ background: color, color: textColorOn(color, theme) }}
      onClick={() => onToggle(tabId)}
      onContextMenu={(e) => onContextMenu?.(e, tabId)}
    >
      <span className="strip-tab-name">{name}</span>
      <span className="strip-tab-count" aria-hidden="true">{count}</span>
    </button>
  )
}
