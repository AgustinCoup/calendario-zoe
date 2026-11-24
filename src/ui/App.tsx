import { useState } from 'react'
import { shiftMonth } from '../domain/dates'
import { useItems } from '../state/useItems'
import { createLocalItemStorage } from '../storage/itemStorage'
import { MonthGrid } from './MonthGrid'
import { StorageBanner } from './StorageBanner'
import { TopBar } from './TopBar'

// One instance for the whole app: useItems keys its save effect on it.
const storage = createLocalItemStorage()

const currentMonth = () => {
  const now = new Date()
  return { year: now.getFullYear(), monthIndex: now.getMonth() }
}

const noop = () => {}

export function App() {
  const { items, storageIssue, startFresh, backupOk } = useItems(storage)
  const [month, setMonth] = useState(currentMonth)

  return (
    <div className="app">
      {storageIssue && (
        <StorageBanner issue={storageIssue} onStartFresh={startFresh} backupOk={backupOk} />
      )}
      <TopBar month={month} onShift={(d) => setMonth((m) => shiftMonth(m, d))} onCreate={noop} />
      <MonthGrid month={month} items={items} onOpenDay={noop} onOpenTask={noop} />
      <footer className="tray">Pendientes</footer>
    </div>
  )
}
