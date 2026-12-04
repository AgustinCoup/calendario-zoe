import type { KeyboardEvent, MouseEvent } from 'react'
import { useDndContext } from '@dnd-kit/core'
import { STRIP_PANEL_DROP_ID } from '../dnd/resolveDrop'
import { useDropTarget } from '../dnd/useDropTarget'
import { useItemDraggable } from '../dnd/useItemDraggable'
import type { Folder, Item } from '../domain/types'
import { taskStyle } from './folderColors'
import { useFolders } from './FoldersContext'
import { useThemeColors } from '../theme/ThemeContext'

/** Keys that move focus between chips; the value is the target index given the current one and the count. */
const CHIP_MOVES: Record<string, (index: number, count: number) => number> = {
  ArrowLeft: (i) => Math.max(0, i - 1),
  ArrowRight: (i, n) => Math.min(n - 1, i + 1),
  Home: () => 0,
  End: (_i, n) => n - 1,
}

interface ChipProps {
  item: Item
  onOpen: (e: MouseEvent<HTMLButtonElement>, id: string) => void
}

/** A draggable task of the expanded panel. Never a Tab stop: the strip is one stop, ↓ enters the panel. */
function StripChip({ item, onOpen }: ChipProps) {
  const drag = useItemDraggable(item, 'tray')
  const style = taskStyle(item, useFolders(), useThemeColors())
  return (
    <button
      ref={drag.ref}
      {...drag.bind}
      tabIndex={-1}
      type="button"
      data-testid="tray-chip"
      className={`tray-chip${item.done ? ' done' : ''}${drag.isDragging ? ' dragging' : ''}`}
      data-tray-id={item.id}
      style={style}
      title={item.title}
      onClick={(e) => onOpen(e, item.id)}
    >
      {item.title}
    </button>
  )
}

interface Props {
  label: string
  heading: string
  items: Item[]
  /** The tab that owns the panel: ↑ from a chip returns there. */
  ownerTabId: string
  /** The folder whose actions the header offers; null for "Sin fecha". */
  folder: Folder | null
  canDelete: boolean
  onOpenTask: (id: string, anchor: HTMLElement) => void
  onEdit: (folderId: string) => void
  onDelete: (folderId: string) => void
}

/** The expanded list above the 26px strip: chips coloured by folder, plus rename/delete for a folder. */
export function StripPanel({ label, heading, items, ownerTabId, folder, canDelete, onOpenTask, onEdit, onDelete }: Props) {
  const isDragging = useDndContext().active !== null
  const drop = useDropTarget(STRIP_PANEL_DROP_ID)
  const handleKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    // While a chip is lifted (M) the arrows choose the drop target: they are not ours.
    if (isDragging || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      return e.currentTarget.closest('footer')?.querySelector<HTMLElement>(`[data-folder-tab="${ownerTabId}"]`)?.focus()
    }
    const move = CHIP_MOVES[e.key]
    if (!move) return
    e.preventDefault()
    const chips = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-tray-id]')]
    const at = chips.indexOf(document.activeElement as HTMLElement)
    if (at >= 0) chips[move(at, chips.length)]?.focus()
  }
  return (
    <div ref={drop.ref} {...drop.attrs} className="strip-panel" role="region" aria-label={label}>
      <div className="strip-panel-head">
        <span className="strip-panel-title">{heading}</span>
        {folder && (
          <>
            <button type="button" tabIndex={-1} aria-label={`Editar carpeta ${folder.name}`} onClick={() => onEdit(folder.id)}>
              Editar
            </button>
            {canDelete && (
              <button type="button" tabIndex={-1} aria-label={`Eliminar carpeta ${folder.name}`} onClick={() => onDelete(folder.id)}>
                Eliminar
              </button>
            )}
          </>
        )}
      </div>
      {items.length === 0 ? (
        <span className="tray-empty">No hay tareas aquí</span>
      ) : (
        <ul className="tray-list" onKeyDown={handleKeyDown}>
          {items.map((item) => (
            <li key={item.id}>
              <StripChip item={item} onOpen={(e, id) => onOpenTask(id, e.currentTarget)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
