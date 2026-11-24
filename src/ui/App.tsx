import { useCallback, useEffect, useRef, useState } from 'react'
import { shiftMonth, todayKey } from '../domain/dates'
import type { Item } from '../domain/types'
import { createItem } from '../state/itemsReducer'
import type { ItemDraft } from '../state/itemsReducer'
import { useItems } from '../state/useItems'
import { createLocalItemStorage } from '../storage/itemStorage'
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

const noop = () => {}

type FormState = { key: string; initial?: Item; defaultDate: string | null }

export function App() {
  const { items, dispatch, storageIssue, startFresh, backupOk } = useItems(storage)
  const [month, setMonth] = useState(currentMonth)
  const [open, setOpen] = useState<{ id: string; anchor: HTMLElement } | null>(null)
  const openItem = open ? items.find((i) => i.id === open.id) : undefined
  const closePopover = useCallback(() => setOpen(null), [])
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
    const block = id ? Array.from(document.querySelectorAll<HTMLElement>('[data-item-id]')).find((el) => el.dataset.itemId === id) : null
    ;(block ?? document.querySelector<HTMLElement>('[role="grid"]'))?.focus()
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
          setOpen(null)
          setMonth((m) => shiftMonth(m, d))
        }} onCreate={createToday} />
      <MonthGrid month={month} items={items} onOpenDay={noop} onOpenTask={(id, anchor) => setOpen({ id, anchor })} />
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
