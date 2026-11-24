import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { shiftMonth, todayKey } from '../domain/dates'
import type { DateKey, Item } from '../domain/types'
import { createItem } from '../state/itemsReducer'
import type { ItemDraft } from '../state/itemsReducer'
import { useItems } from '../state/useItems'
import { createLocalItemStorage } from '../storage/itemStorage'
import { DndShell } from '../dnd/DndShell'
import { DayExpanded } from './DayExpanded'
import { fallbackFocusTarget } from './focusFallback'
import { ItemForm } from './ItemForm'
import { MonthGrid } from './MonthGrid'
import { StorageBanner } from './StorageBanner'
import { TaskPopover } from './TaskPopover'
import { Tray } from './Tray'
import { TopBar } from './TopBar'
import { useCreateHotkey } from './useCreateHotkey'

// One instance for the whole app: useItems keys its save effect on it.
const storage = createLocalItemStorage()

const currentMonth = () => {
  const now = new Date()
  return { year: now.getFullYear(), monthIndex: now.getMonth() }
}

type OpenDay = { key: DateKey; opener: HTMLElement; rect: DOMRect }
type FormState = { key: string; initial?: Item; defaultDate: string | null }

export function App() {
  const { items, dispatch, storageIssue, startFresh, backupOk } = useItems(storage)
  const [month, setMonth] = useState(currentMonth)
  const [open, setOpen] = useState<{ id: string; anchor: HTMLElement } | null>(null)
  const openItem = open ? items.find((i) => i.id === open.id) : undefined
  const openTask = useCallback((id: string, anchor: HTMLElement) => setOpen({ id, anchor }), [])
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
  const dayItems = useMemo(() => (day ? items.filter((i) => i.date === day.key) : []), [items, day])
  const closeDay = useCallback(() => {
    setOpen(null)
    setDay(null)
  }, [])
  const openDay = useCallback((key: DateKey, opener: HTMLElement) => {
    // The press that dismissed a popover must not also expand the day under the pointer.
    if (pressDismissedPopover.current) return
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
  const createToday = useCallback(() => openCreate(todayKey()), [openCreate])
  // N: the expanded day if there is one, else today.
  const createForDay = useCallback(() => openCreate(day?.key ?? todayKey()), [openCreate, day])
  useCreateHotkey(createForDay, !form && !dragActive)

  const submitForm = (draft: ItemDraft) => {
    if (form?.initial) dispatch({ type: 'update', id: form.initial.id, patch: { note: undefined, time: undefined, ...draft } })
    else dispatch({ type: 'add', item: createItem(draft) })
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
    <DndShell items={items} dispatch={dispatch} onDragActiveChange={changeDragActive}>
      <div className="app">
        {storageIssue && (
          <StorageBanner issue={storageIssue} onStartFresh={startFresh} backupOk={backupOk} />
        )}
        <TopBar month={month} onShift={shift} onCreate={createToday} />
        <MonthGrid month={month} items={items} onOpenDay={openDay} onOpenTask={openTask} onShiftMonth={shift} />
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
            onClose={closePopover}
            onEdit={(item) => {
              openForm({ initial: item, defaultDate: item.date })
            }}
          />
        )}
        <Tray items={items} onOpenTask={openTask} onCreate={() => openCreate(null)} />
        {form && (
          <ItemForm
            key={form.key}
            initial={form.initial}
            defaultDate={form.defaultDate}
            onSubmit={submitForm}
            onCancel={closeForm}
          />
        )}
      </div>
    </DndShell>
  )
}
