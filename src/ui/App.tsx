import { useCallback, useEffect, useState } from 'react'
import { shiftMonth } from '../domain/dates'
import { useItems } from '../state/useItems'
import { createLocalItemStorage } from '../storage/itemStorage'
import { MonthGrid } from './MonthGrid'
import { StorageBanner } from './StorageBanner'
import { TaskPopover } from './TaskPopover'
import { TopBar } from './TopBar'

// One instance for the whole app: useItems keys its save effect on it.
const storage = createLocalItemStorage()

const currentMonth = () => {
  const now = new Date()
  return { year: now.getFullYear(), monthIndex: now.getMonth() }
}

const noop = () => {}

export function App() {
  const { items, dispatch, storageIssue, startFresh, backupOk } = useItems(storage)
  const [month, setMonth] = useState(currentMonth)
  const [open, setOpen] = useState<{ id: string; anchor: HTMLElement } | null>(null)
  const openItem = open ? items.find((i) => i.id === open.id) : undefined
  const closePopover = useCallback(() => setOpen(null), [])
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
        }} onCreate={noop} />
      <MonthGrid month={month} items={items} onOpenDay={noop} onOpenTask={(id, anchor) => setOpen({ id, anchor })} />
      {open && openItem && (
        <TaskPopover
          item={openItem}
          anchor={open.anchor}
          dispatch={dispatch}
          onClose={closePopover}
          onEdit={noop} // Task 7: opens the edit form
        />
      )}
      <footer className="tray">Pendientes</footer>
    </div>
  )
}
