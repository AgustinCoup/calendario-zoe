import { render } from '@testing-library/react'
import { DndShell } from '../dnd/DndShell'
import { weeksFrom } from '../domain/dates'
import { GENERAL_FOLDER } from '../domain/folders'
import type { Folder, Item } from '../domain/types'
import { FoldersContext } from '../ui/FoldersContext'
import { TIMELINE_RANGES } from '../ui/weeks/timelineLayout'
import { WeekGrid } from '../ui/weeks/WeekGrid'

/** A harness for WeekGrid: rows from the Monday of TODAY's week, inside the drag shell and the folders. */
export const TODAY = '2026-11-25'
export const item = (id: string, over: Partial<Item> = {}): Item => ({
  id, title: `Tarea ${id}`, date: TODAY, folderId: 'general', done: false, createdAt: 1, ...over,
})

export interface Options {
  items?: Item[]
  count?: 1 | 2 | 3
  folders?: Folder[]
  onOpenDay?: (key: string, el: HTMLElement) => void
  onOpenTask?: (id: string, el: HTMLElement) => void
  range?: 'day' | 'full'
  onShiftWeeks?: (delta: -1 | 1) => void
  canStep?: boolean
}
export const renderWeeks = ({ items = [], count = 2, folders = [GENERAL_FOLDER], onOpenDay = vi.fn(), onOpenTask = vi.fn(), range = 'day', onShiftWeeks, canStep = true }: Options = {}) =>
  render(
    <FoldersContext.Provider value={folders}>
      <DndShell items={items} dispatch={vi.fn()}>
        <WeekGrid
          weeks={weeksFrom(TODAY, count)}
          items={items}
          today={TODAY}
          range={TIMELINE_RANGES[range]}
          onOpenDay={onOpenDay}
          onOpenTask={onOpenTask}
          onShiftWeeks={onShiftWeeks}
          canStep={canStep}
        />
      </DndShell>
    </FoldersContext.Provider>,
  )

export const cell = (key: string) => document.querySelector(`[role="gridcell"][data-date="${key}"]`) as HTMLElement
