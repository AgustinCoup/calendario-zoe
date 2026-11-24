import { useCallback, useEffect, useState } from 'react'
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

type FormState = { initial?: Item; defaultDate: string | null }

export function App() {
  const { items, dispatch, storageIssue, startFresh, backupOk } = useItems(storage)
  const [month, setMonth] = useState(currentMonth)
  const [open, setOpen] = useState<{ id: string; anchor: HTMLElement } | null>(null)
  const openItem = open ? items.find((i) => i.id === open.id) : undefined
  const closePopover = useCallback(() => setOpen(null), [])
  const [form, setForm] = useState<FormState | null>(null)
  const openCreate = useCallback((defaultDate: string | null) => {
    setOpen(null)
    setForm({ defaultDate })
  }, [])
  const closeForm = useCallback(() => setForm(null), [])
  const createToday = useCallback(() => openCreate(todayKey()), [openCreate])
  useCreateHotkey(createToday, !form)

  const submitForm = (draft: ItemDraft) => {
    if (form?.initial) dispatch({ type: 'update', id: form.initial.id, patch: { note: undefined, time: undefined, ...draft } })
    else dispatch({ type: 'add', item: createItem(draft) })
    setForm(null)
  }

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
            setOpen(null)
            setForm({ initial: item, defaultDate: item.date })
          }}
        />
      )}
      <Tray onCreate={() => openCreate(null)} />
      {form && (
        <ItemForm
          initial={form.initial}
          defaultDate={form.defaultDate}
          onSubmit={submitForm}
          onCancel={closeForm}
        />
      )}
    </div>
  )
}
