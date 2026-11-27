import { useDndContext } from '@dnd-kit/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent, MouseEvent } from 'react'
import { TRAY_DROP_ID, folderDropId } from '../dnd/resolveDrop'
import { newId } from '../domain/id'
import { GENERAL_FOLDER_ID } from '../domain/folders'
import { sortItems } from '../domain/order'
import type { Folder, Item } from '../domain/types'
import type { FolderPatch } from '../state/folderActions'
import { DONE_SURFACE, folderColorOf } from './folderColors'
import { FolderDeleteDialog } from './FolderDeleteDialog'
import type { DeleteMode } from './FolderDeleteDialog'
import { FolderDialog } from './FolderDialog'
import type { FolderDraft } from './FolderDialog'
import { FolderTab, tasksLabel } from './FolderTab'
import { useFolders } from './FoldersContext'
import { StripPanel } from './StripPanel'
import { useWheelToHorizontal } from './useWheelToHorizontal'

export const DONE_CHIP = DONE_SURFACE

/** The tab id of "Sin fecha"; folder tabs use their folder id. */
const UNDATED_TAB_ID = 'undated'
const UNDATED_NAME = 'Sin fecha'
/** Neutral parchment for the "Sin fecha" tab (ink text passes AA on it). */
const UNDATED_COLOR = '#e2d4ad'

type PanelKind = 'folder' | 'undated' | null
type DialogState = { kind: 'create' } | { kind: 'edit' | 'delete'; folderId: string } | null

export interface FolderStripProps {
  /** Every task: the counts and the panels filter from here, whatever the calendar shows. */
  items: Item[]
  activeFolderId: string | null
  onFilterChange: (folderId: string | null) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
  onCreate: () => void
  onAddFolder: (folder: Folder) => void
  onUpdateFolder: (id: string, patch: FolderPatch) => void
  /** The one place a folder deletion goes through (the owner may play an animation before dispatching). */
  onDeleteFolder: (id: string, mode: DeleteMode) => void
  /** Annotate mode: the strip neither focuses nor reacts. */
  isInert?: boolean
  /** A form, popover or day panel sits above: Esc belongs to that layer. */
  isLayerOpen?: boolean
  /** Reports whether one of the strip's dialogs is open (global hotkeys pause meanwhile). */
  onDialogChange?: (isOpen: boolean) => void
}

/** Keys that move the tab stop; the value is the target index given the current one and the count. */
const TAB_MOVES: Record<string, (index: number, count: number) => number> = {
  ArrowLeft: (i) => Math.max(0, i - 1),
  ArrowRight: (i, n) => Math.min(n - 1, i + 1),
  Home: () => 0,
  End: (_i, n) => n - 1,
}

const tabOf = (target: EventTarget): HTMLElement | null =>
  target instanceof HTMLElement ? target.closest<HTMLElement>('[data-folder-tab]') : null

/** Dated tasks first (by date), then the undated; each group in the usual task order. */
const panelOrder = (items: Item[]): Item[] =>
  sortItems(items).sort((a, b) => (a.date ?? '￿').localeCompare(b.date ?? '￿'))

/** Wood strip of folder tabs (colour + count) plus "Sin fecha"; a tab filters the calendar and expands its tasks above. */
export function FolderStrip({
  items, activeFolderId, onFilterChange, onOpenTask, onCreate, onAddFolder, onUpdateFolder, onDeleteFolder,
  isInert = false, isLayerOpen = false, onDialogChange,
}: FolderStripProps) {
  const folders = useFolders()
  const scrollRef = useRef<HTMLDivElement>(null)
  useWheelToHorizontal(scrollRef)
  const isDragging = useDndContext().active !== null
  const [panel, setPanel] = useState<PanelKind>(null)
  const [stopId, setStopId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState>(null)
  const openerRef = useRef<HTMLElement | null>(null)

  const isFolderPanel = panel === 'folder' && activeFolderId !== null
  useEffect(() => {
    if (panel === 'folder' && activeFolderId === null) setPanel(null)
  }, [panel, activeFolderId])

  const counts = useMemo(() => {
    const byFolder = new Map<string, number>()
    for (const item of items) byFolder.set(item.folderId, (byFolder.get(item.folderId) ?? 0) + 1)
    return byFolder
  }, [items])
  const undated = useMemo(
    () => items.filter((i) => i.date === null && (activeFolderId === null || i.folderId === activeFolderId)),
    [items, activeFolderId],
  )

  const tabIds = [...folders.map((f) => f.id), UNDATED_TAB_ID]
  const stopIndex = Math.max(0, tabIds.indexOf(stopId ?? ''))

  const toggleTab = (tabId: string) => {
    if (tabId === UNDATED_TAB_ID) return setPanel((p) => (p === 'undated' ? null : 'undated'))
    // Touching the pressed tab again always lifts the filter, whichever panel is open.
    if (activeFolderId === tabId) {
      onFilterChange(null)
      return setPanel(null)
    }
    onFilterChange(tabId)
    setPanel('folder')
  }
  const clearAll = () => {
    onFilterChange(null)
    setPanel(null)
  }

  const openDialog = (next: NonNullable<DialogState>) => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDialog(next)
  }
  const closeDialog = () => setDialog(null)
  // Closing a dialog gives the focus back to whoever opened it, or to General when that element is gone.
  const wasOpen = useRef(false)
  useEffect(() => {
    onDialogChange?.(dialog !== null)
    if (dialog !== null) {
      wasOpen.current = true
      return
    }
    if (!wasOpen.current) return
    wasOpen.current = false
    const opener = openerRef.current
    openerRef.current = null
    const target = opener?.isConnected ? opener : scrollRef.current?.querySelector<HTMLElement>(`[data-folder-tab="${GENERAL_FOLDER_ID}"]`)
    target?.focus()
  }, [dialog, onDialogChange])

  const handleFocus = (e: FocusEvent<HTMLElement>) => {
    const id = tabOf(e.target)?.dataset.folderTab
    if (id) setStopId(id)
  }
  const handleToolbarKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const tab = tabOf(e.target)
    const id = tab?.dataset.folderTab
    if (!tab || !id) return
    const isFolder = id !== UNDATED_TAB_ID
    if (e.key === 'Delete' && isFolder && id !== GENERAL_FOLDER_ID) {
      e.preventDefault()
      return openDialog({ kind: 'delete', folderId: id })
    }
    if (isFolder && (e.key === 'F2' || e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {
      e.preventDefault()
      return openDialog({ kind: 'edit', folderId: id })
    }
    // While a chip is lifted (M) the arrows choose the drop target: they are not ours.
    if (isDragging || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      return e.currentTarget.closest('footer')?.querySelector<HTMLElement>('[data-tray-id]')?.focus()
    }
    const move = TAB_MOVES[e.key]
    if (!move) return
    e.preventDefault()
    const tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-folder-tab]')]
    tabs[move(tabs.indexOf(tab), tabs.length)]?.focus()
  }
  const handleStripKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape' || isLayerOpen || isDragging || (activeFolderId === null && panel === null)) return
    e.preventDefault()
    clearAll()
  }
  const handleContextMenu = (e: MouseEvent<HTMLButtonElement>, tabId: string) => {
    if (tabId === UNDATED_TAB_ID) return
    e.preventDefault()
    openDialog({ kind: 'edit', folderId: tabId })
  }

  const folderOf = (id: string) => folders.find((f) => f.id === id) ?? null
  const panelFolder = isFolderPanel ? folderOf(activeFolderId) : null
  const panelItems = panelFolder ? panelOrder(items.filter((i) => i.folderId === panelFolder.id)) : panelOrder(undated)
  const editing = dialog?.kind === 'edit' ? folderOf(dialog.folderId) : null
  const deleting = dialog?.kind === 'delete' ? folderOf(dialog.folderId) : null
  // Another tab may delete the folder a dialog is about: the dialog stops rendering, so its state must go too
  // (a stale one would keep N, 1-4 and the wheel disabled).
  const isDialogOrphan = (dialog?.kind === 'edit' || dialog?.kind === 'delete') && !editing && !deleting
  useEffect(() => {
    if (isDialogOrphan) setDialog(null)
  }, [isDialogOrphan])

  const submitDialog = (draft: FolderDraft) => {
    if (dialog?.kind === 'create') onAddFolder({ id: newId(), name: draft.name, color: draft.color, createdAt: Date.now() })
    else if (editing) onUpdateFolder(editing.id, draft)
    closeDialog()
  }
  const confirmDelete = (mode: DeleteMode) => {
    if (deleting) onDeleteFolder(deleting.id, mode)
    closeDialog()
  }

  return (
    <>
      <footer
        inert={isInert}
        className="tray strip"
        onKeyDown={handleStripKeyDown}
      >
        {(panelFolder || (panel === 'undated')) && (
          <StripPanel
            key={panelFolder?.id ?? UNDATED_TAB_ID}
            label={panelFolder ? `Tareas de ${panelFolder.name}` : `Tareas sin fecha${activeFolderId ? ` de ${folderOf(activeFolderId)?.name ?? ''}` : ''}`}
            heading={panelFolder ? `${panelFolder.name} · ${tasksLabel(panelItems.length)}` : `${UNDATED_NAME} · ${tasksLabel(panelItems.length)}`}
            items={panelItems}
            ownerTabId={panelFolder?.id ?? UNDATED_TAB_ID}
            folder={panelFolder}
            canDelete={panelFolder !== null && panelFolder.id !== GENERAL_FOLDER_ID}
            onOpenTask={onOpenTask}
            onEdit={(folderId) => openDialog({ kind: 'edit', folderId })}
            onDelete={(folderId) => openDialog({ kind: 'delete', folderId })}
          />
        )}
        <span className="tray-label">Carpetas</span>
        <div ref={scrollRef} className="tray-scroll" onFocus={handleFocus}>
          <div className="strip-tabs" role="group" aria-label="Pestañas de carpetas" onKeyDown={handleToolbarKeyDown}>
            {folders.map((folder, index) => (
              <FolderTab
                key={folder.id}
                tabId={folder.id}
                name={folder.name}
                color={folderColorOf({ folderId: folder.id }, folders)}
                count={counts.get(folder.id) ?? 0}
                dropId={folderDropId(folder.id)}
                isPressed={activeFolderId === folder.id}
                tabIndex={index === stopIndex ? 0 : -1}
                onToggle={toggleTab}
                onContextMenu={handleContextMenu}
              />
            ))}
            <FolderTab
              tabId={UNDATED_TAB_ID}
              name={UNDATED_NAME}
              color={UNDATED_COLOR}
              count={undated.length}
              dropId={TRAY_DROP_ID}
              isPressed={panel === 'undated'}
              tabIndex={folders.length === stopIndex ? 0 : -1}
              onToggle={toggleTab}
            />
          </div>
        </div>
        <button type="button" className="strip-add" aria-label="Nueva carpeta" onClick={() => openDialog({ kind: 'create' })}>
          + Carpeta
        </button>
        <button type="button" className="tray-create" aria-label="Nueva tarea en la bandeja" onClick={onCreate}>
          +
        </button>
      </footer>
      {(dialog?.kind === 'create' || editing) && (
        <FolderDialog folder={editing ?? undefined} onSubmit={submitDialog} onCancel={closeDialog} />
      )}
      {deleting && (
        <FolderDeleteDialog
          name={deleting.name}
          taskCount={counts.get(deleting.id) ?? 0}
          onDelete={confirmDelete}
          onCancel={closeDialog}
        />
      )}
    </>
  )
}
