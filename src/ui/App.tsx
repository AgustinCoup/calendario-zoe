import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { shiftMonth, todayKey } from '../domain/dates'
import type { DateKey, Item } from '../domain/types'
import { createItem } from '../state/itemsReducer'
import type { ItemDraft } from '../state/itemsReducer'
import { useItems } from '../state/useItems'
import { createLocalItemStorage } from '../storage/itemStorage'
import { DayExpanded } from './DayExpanded'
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
  const [day, setDay] = useState<OpenDay | null>(null)
  const dayItems = useMemo(() => (day ? items.filter((i) => i.date === day.key) : []), [items, day])
  const closeDay = useCallback(() => {
    setOpen(null)
    setDay(null)
  }, [])
  const openDay = useCallback((key: DateKey, opener: HTMLElement) => {
    const cell = opener.closest('[role="gridcell"]') ?? opener
    setOpen(null)
    setDay({ key, opener, rect: cell.getBoundingClientRect() })
  }, [])
  const [form, setForm] = useState<FormState | null>(null)
  const formCount = useRef(0)
  const lastFormItemId = useRef<string | null>(null)
  // A form that is already open is never replaced; each target gets its own key so state resets.
  const openForm = useCallback((next: { initial?: Item; defaultDate: string | null }) => {
    setOpen(null)
    setForm((current) => current ?? { ...next, key: next.initial?.id ?? `new-${++formCount.current}` })
  }, [])
  const openCreate = useCallback((defaultDate: string | null) => openForm({ defaultDate }), [openForm])
  const closeForm = useCallback(() => setForm(null), [])
  const createToday = useCallback(() => openCreate(todayKey()), [openCreate])
  useCreateHotkey(createToday, !form)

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
    const blocks = id ? Array.from(document.querySelectorAll<HTMLElement>('[data-item-id]')).filter((el) => el.dataset.itemId === id) : []
    // Prefer the row in the open day panel over the block hidden behind it.
    const block = blocks.find((el) => el.closest('.day-panel')) ?? blocks[0]
    ;(block ?? document.querySelector<HTMLElement>('.day-panel') ?? document.querySelector<HTMLElement>('[role="grid"]'))?.focus()
  }, [form])

  // Never keep a stale `open` around once its item is gone.
  useEffect(() => {
    if (open && !openItem) setOpen(null)
  }, [open, openItem])

  return (
    <div className="app">
      {storageIssue && (
        <StorageBanner issue={storageIssue} onStartFresh={startFresh} backupOk={backupOk} />
      )}
      <TopBar month={month} onShift={(d) => {
          closeDay()
          setMonth((m) => shiftMonth(m, d))
        }} onCreate={createToday} />
      <MonthGrid month={month} items={items} onOpenDay={openDay} onOpenTask={openTask} />
      {day && (
        <DayExpanded
          dateKey={day.key}
          items={dayItems}
          dispatch={dispatch}
          originRect={day.rect}
          opener={day.opener}
          escapeEnabled={!open && !form}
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
      <Tray onCreate={() => openCreate(null)} />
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
  )
}
