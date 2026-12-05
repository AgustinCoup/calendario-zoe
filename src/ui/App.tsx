import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { shiftMonth } from '../domain/dates'
import type { DateKey, Item } from '../domain/types'
import { prefersReducedMotion } from '../prefs/motion'
import { createItem } from '../state/itemsReducer'
import type { ItemDraft } from '../state/itemsReducer'
import { filterByFolder, useFolderFilter } from '../state/useFolderFilter'
import { useItems } from '../state/useItems'
import type { FolderPatch } from '../state/folderActions'
import type { Folder } from '../domain/types'
import { createLocalItemStorage } from '../storage/itemStorage'
import { DndShell } from '../dnd/DndShell'
import { AnnotationLayer } from '../annotations/AnnotationLayer'
import { createLocalAnnotationStorage } from '../annotations/annotationStorage'
import { BrushToolbar } from '../annotations/BrushToolbar'
import { DEFAULT_TOOL, type Tool } from '../annotations/brush'
import { useAnnotateFocus } from '../annotations/useAnnotateFocus'
import { useAnnotateHotkeys } from '../annotations/useAnnotateHotkeys'
import { useAnnotations } from '../annotations/useAnnotations'
import { usePostIts } from '../annotations/usePostIts'
import { DayExpanded } from './DayExpanded'
import { fallbackFocusTarget } from './focusFallback'
import { FoldersContext } from './FoldersContext'
import { ThemeContext } from '../theme/ThemeContext'
import { THEMES } from '../theme/themes'
import { AppearancePanel } from './AppearancePanel'
import { useAppearance } from './useAppearance'
import { ItemForm } from './ItemForm'
import { CalendarViews } from './CalendarViews'
import { StorageBanner } from './StorageBanner'
import { TaskPopover } from './TaskPopover'
import { FolderStrip } from './FolderStrip'
import type { DeleteMode } from './FolderDeleteDialog'
import { BurnLayer } from './burn/BurnLayer'
import { collectBurnTargets } from './burn/burnTimeline'
import { useBurnQueue } from './burn/useBurnQueue'
import { TopBar } from './TopBar'
import { ViewSwitcher } from './ViewSwitcher'
import { useCalendarView } from './useCalendarView'
import { useCreateHotkey } from './useCreateHotkey'
import { useToday } from './useToday'

// One instance for the whole app: useItems keys its save effect on it.
const storage = createLocalItemStorage()
const annotationStorage = createLocalAnnotationStorage()

const currentMonth = () => {
  const now = new Date()
  return { year: now.getFullYear(), monthIndex: now.getMonth() }
}

type OpenDay = { key: DateKey; opener: HTMLElement; rect: DOMRect }
type FormState = { key: string; initial?: Item; defaultDate: string | null }

export function App() {
  const { items, folders, dispatch, storageIssue, startFresh, backupOk } = useItems(storage)
  const today = useToday()
  const { activeFolderId, setFilter } = useFolderFilter(folders)
  const visibleItems = useMemo(() => filterByFolder(items, activeFolderId), [items, activeFolderId])
  const [isFolderDialogOpen, setIsFolderDialogOpen] = useState(false)
  const [month, setMonth] = useState(currentMonth)
  const monthKey = `${month.year}-${String(month.monthIndex + 1).padStart(2, '0')}`
  const {
    annotations, dispatch: annotate, undo, redo, canUndo, canRedo, canUndoNow, canRedoNow,
    storageIssue: annotationIssue, startFresh: startAnnotationsFresh, backupOk: annotationBackupOk,
  } = useAnnotations(annotationStorage, monthKey)
  const postIts = usePostIts(annotations, annotate, monthKey)
  const [isAnnotating, setIsAnnotating] = useState(false)
  const [tool, setTool] = useState<Tool>(DEFAULT_TOOL)
  const isAnnotatingRef = useRef(false)
  isAnnotatingRef.current = isAnnotating
  const [open, setOpen] = useState<{ id: string; anchor: HTMLElement } | null>(null)
  const openItem = open ? items.find((i) => i.id === open.id) : undefined
  const openTask = useCallback((id: string, anchor: HTMLElement) => {
    if (!isAnnotatingRef.current) setOpen({ id, anchor })
  }, [])
  const closePopover = useCallback(() => setOpen(null), [])
  const openRef = useRef(open)
  openRef.current = open
  const pressDismissedPopover = useRef(false)
  useEffect(() => {
    // Capture phase: runs before the popover's own mousedown handler closes it.
    const onDown = () => (pressDismissedPopover.current = openRef.current !== null)
    // A keyboard activation has no preceding press, so a stale flag must not swallow it.
    const onKey = () => (pressDismissedPopover.current = false)
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [])
  const [day, setDay] = useState<OpenDay | null>(null)
  const dayItems = useMemo(() => (day ? visibleItems.filter((i) => i.date === day.key) : []), [visibleItems, day])
  const closeDay = useCallback(() => {
    setOpen(null)
    setDay(null)
  }, [])
  const openDay = useCallback((key: DateKey, opener: HTMLElement) => {
    // The press that dismissed a popover must not also expand the day under the pointer.
    if (pressDismissedPopover.current || isAnnotatingRef.current) return
    const cell = opener.closest('[role="gridcell"]') ?? opener
    setOpen(null)
    setDay({ key, opener, rect: cell.getBoundingClientRect() })
  }, [])
  const shift = useCallback(
    (delta: number) => {
      closeDay()
      setMonth((m) => shiftMonth(m, delta))
    },
    [closeDay],
  )
  const [form, setForm] = useState<FormState | null>(null)
  const formCount = useRef(0)
  const lastFormItemId = useRef<string | null>(null)
  // A form that is already open is never replaced; each target gets its own key so state resets.
  const openForm = useCallback((next: { initial?: Item; defaultDate: string | null }) => {
    setOpen(null)
    setForm((current) => current ?? { ...next, key: next.initial?.id ?? `new-${++formCount.current}` })
  }, [])
  // While a drag is live the sensor listens to Space/Enter/Esc: no form may open on top of it.
  const isDragging = useRef(false)
  const [dragActive, setDragActive] = useState(false)
  const changeDragActive = useCallback((isActive: boolean) => {
    isDragging.current = isActive
    setDragActive(isActive)
    if (isActive) setOpen(null)
  }, [])
  const openCreate = useCallback(
    (defaultDate: string | null) => {
      if (!isDragging.current) openForm({ defaultDate })
    },
    [openForm],
  )
  const closeForm = useCallback(() => setForm(null), [])
  const createToday = useCallback(() => openCreate(today), [openCreate, today])
  const appearance = useAppearance({ isBusy: !!day || !!open || !!form || dragActive || isFolderDialogOpen, isAnnotating })
  // N: the expanded day if there is one, else today.
  const createForDay = useCallback(() => openCreate(day?.key ?? today), [openCreate, day, today])
  useCreateHotkey(createForDay, !form && !dragActive && !isAnnotating && !isFolderDialogOpen && !appearance.isOpen)

  const { announcement, rememberFocus } = useAnnotateFocus(isAnnotating)
  const enterAnnotate = useCallback(() => {
    rememberFocus()
    // The popover and the day panel give way to the drawing layer.
    closeDay()
    setIsAnnotating(true)
  }, [closeDay, rememberFocus])
  const clearPostItSelection = postIts.clearSelection
  const exitAnnotate = useCallback(() => {
    setIsAnnotating(false)
    clearPostItSelection()
  }, [clearPostItSelection])
  const toggleAnnotate = isAnnotating ? exitAnnotate : enterAnnotate
  const isFree = !day && !open && !form && !isAnnotating && !dragActive && !isFolderDialogOpen && !appearance.isOpen
  const calendarView = useCalendarView({ today, month, setMonth, hotkeysEnabled: isFree, onBeforeChange: closeDay })
  useAnnotateHotkeys({
    isAnnotating,
    canEnter: !form && !open && !day && !dragActive && !isFolderDialogOpen && !calendarView.isWeeks,
    isFormOpen: form !== null,
    canUndo: canUndoNow,
    canRedo: canRedoNow,
    onToggle: toggleAnnotate,
    onExit: exitAnnotate,
    onUndo: undo,
    onRedo: redo,
  })

  const addFolder = useCallback((folder: Folder) => dispatch({ type: 'addFolder', folder }), [dispatch])
  const updateFolder = useCallback((id: string, patch: FolderPatch) => dispatch({ type: 'updateFolder', id, patch }), [dispatch])
  const burn = useBurnQueue()
  const { startBurn, announce } = burn
  // Deleting is immediate; the ghost is drawn from what is on screen right now, so it is read before the dispatch.
  const burnTasks = useCallback(
    (doomed: readonly Item[], preferred?: HTMLElement) => {
      if (!prefersReducedMotion()) collectBurnTargets(doomed, preferred).forEach((t) => startBurn(t.rect, t.snapshot))
      if (doomed.length > 0) announce(doomed.length === 1 ? 'Tarea eliminada' : `${doomed.length} tareas eliminadas`)
    },
    [startBurn, announce],
  )
  const removeTask = useCallback(
    (item: Item, anchor: HTMLElement) => {
      burnTasks([item], anchor)
      dispatch({ type: 'remove', id: item.id })
    },
    [burnTasks, dispatch],
  )
  // The one door for deleting a folder: removing it burns its tasks, moving them burns nothing.
  const deleteFolder = useCallback(
    (id: string, mode: DeleteMode) => {
      if (mode === 'remove') burnTasks(items.filter((i) => i.folderId === id))
      dispatch({ type: 'deleteFolder', id, mode })
    },
    [burnTasks, items, dispatch],
  )

  const submitForm = (draft: ItemDraft) => {
    if (form?.initial) dispatch({ type: 'update', id: form.initial.id, patch: { note: undefined, start: undefined, durationMin: undefined, ...draft } })
    else dispatch({ type: 'add', item: createItem(draft, items) })
    setForm(null)
  }

  // When the form closes and focus is lost, land on the edited task, else on the grid.
  useEffect(() => {
    if (form) {
      lastFormItemId.current = form.initial?.id ?? null
      return
    }
    const active = document.activeElement
    if (active && active !== document.body) return
    const id = lastFormItemId.current
    lastFormItemId.current = null
    const blocks = id ? Array.from(document.querySelectorAll<HTMLElement>('[data-item-id], [data-tray-id]')).filter((el) => (el.dataset.itemId ?? el.dataset.trayId) === id) : []
    // With a day open only its rows qualify: the grid blocks sit behind the modal backdrop.
    const hasPanel = document.querySelector('.day-panel') !== null
    const block = hasPanel ? blocks.find((el) => el.closest('.day-panel')) : blocks[0]
    ;(block ?? fallbackFocusTarget())?.focus()
  }, [form])

  // Never keep a stale `open` around once its item is gone.
  useEffect(() => {
    if (open && !openItem) setOpen(null)
  }, [open, openItem])

  return (
    <FoldersContext.Provider value={folders}>
    <ThemeContext.Provider value={THEMES[appearance.theme]}>
    <DndShell items={items} dispatch={dispatch} onDragActiveChange={changeDragActive} isDisabled={isAnnotating}>
      <div className="app">
        <div className="sr-only" role="status" aria-live="polite" aria-label="Estado del modo anotar">{announcement}</div>
        <BurnLayer ghosts={burn.ghosts} announcement={burn.announcement} onDone={burn.finishBurn} />
        {storageIssue && (
          <StorageBanner issue={storageIssue} onStartFresh={startFresh} backupOk={backupOk} />
        )}
        {annotationIssue && (
          // Keyed by month: the pending "are you sure?" of one month never carries over to the next.
          <StorageBanner
            key={monthKey}
            subject="anotaciones"
            issue={annotationIssue}
            onStartFresh={startAnnotationsFresh}
            backupOk={annotationBackupOk}
          />
        )}
        <TopBar
          month={calendarView.labelMonth}
          onShift={calendarView.isWeeks ? calendarView.shiftWeeks : shift}
          isWeekView={calendarView.isWeeks}
          views={<ViewSwitcher view={calendarView.view} onChange={calendarView.changeView} range={calendarView.range} onRangeChange={calendarView.changeRange} fit={calendarView.fit} onFitChange={calendarView.changeFit} />}
          onCreate={createToday}
          isAnnotating={isAnnotating}
          onToggleAnnotate={toggleAnnotate}
          appearance={{
            isOpen: appearance.isOpen,
            onToggle: appearance.toggle,
            panel: (
              <AppearancePanel theme={appearance.theme} font={appearance.font} onTheme={appearance.setTheme} onFont={appearance.setFont} onClose={appearance.close} />
            ),
          }}
          toolbar={
            <BrushToolbar
              tool={tool}
              onChange={setTool}
              canUndo={canUndo}
              canRedo={canRedo}
              onUndo={undo}
              onRedo={redo}
              onExit={exitAnnotate}
              onAddPostIt={postIts.add}
              canAddPostIt={postIts.canAdd}
            />
          }
        />
        <CalendarViews
          calendarView={calendarView}
          month={month}
          items={visibleItems}
          today={today}
          onOpenDay={openDay} onOpenTask={openTask} isDragging={dragActive}
          isAnnotating={isAnnotating}
          canStep={isFree}
          onShiftMonth={shift}
          annotationStorage={annotationStorage}
          monthOverlay={
            <AnnotationLayer
              annotations={annotations}
              mode={isAnnotating}
              movable
              tool={tool}
              monthKey={monthKey}
              dispatch={annotate}
              selectedPostIt={postIts.selectedId}
              onSelectPostIt={postIts.select}
              focusPostIt={postIts.focusId}
              onPostItFocused={postIts.clearFocus}
            />
          }
        />
        {day && (
          <DayExpanded
            dateKey={day.key}
            items={dayItems}
            originRect={day.rect}
            opener={day.opener}
            isTopLayer={!open && !form}
            onClose={closeDay}
            onOpenTask={openTask}
            onCreate={openCreate}
          />
        )}
        {open && openItem && (
          <TaskPopover
            item={openItem}
            anchor={open.anchor}
            dispatch={dispatch}
            onRemove={removeTask}
            onClose={closePopover}
            onEdit={(item) => {
              openForm({ initial: item, defaultDate: item.date })
            }}
          />
        )}
        <FolderStrip
          items={items}
          activeFolderId={activeFolderId}
          onFilterChange={setFilter}
          onOpenTask={openTask}
          onCreate={() => openCreate(null)}
          onAddFolder={addFolder}
          onUpdateFolder={updateFolder}
          onDeleteFolder={deleteFolder}
          isInert={isAnnotating}
          isLayerOpen={!!form || !!open || !!day}
          onDialogChange={setIsFolderDialogOpen}
        />
        {form && (
          <ItemForm
            key={form.key}
            initial={form.initial}
            defaultDate={form.defaultDate}
            defaultFolderId={activeFolderId ?? undefined}
            onSubmit={submitForm}
            onCancel={closeForm}
          />
        )}
      </div>
    </DndShell>
    </ThemeContext.Provider>
    </FoldersContext.Provider>
  )
}
