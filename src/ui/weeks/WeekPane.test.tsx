import { render, screen } from '@testing-library/react'
import { createLocalAnnotationStorage } from '../../annotations/annotationStorage'
import type { AnnotationStorage } from '../../annotations/annotationStorage'
import { makePostIt } from '../../annotations/fixtures'
import { DndShell } from '../../dnd/DndShell'
import { GENERAL_FOLDER } from '../../domain/folders'
import type { Item } from '../../domain/types'
import { fakeStorage } from '../../test-utils/fakeStorage'
import { item } from '../../test-utils/weekGridHarness'
import { FoldersContext } from '../FoldersContext'
import { WeekPane } from './WeekPane'

// Week of 23 Nov: nothing timed. Week of 30 Nov: a task at 03:00, which Fit opens the hours down to (a 6 h window: 00:00-06:00).
const EARLY = item('early', { date: '2026-12-02', start: '03:00', durationMin: 60 })

interface Extra {
  items?: Item[]
  count?: 1 | 2 | 3
  annotationStorage?: AnnotationStorage
}

function pane(firstWeek: string, layoutWeek: string, isLive = true, { items = [EARLY], count = 1, annotationStorage }: Extra = {}) {
  return (
    <FoldersContext.Provider value={[GENERAL_FOLDER]}>
      <DndShell items={items} dispatch={vi.fn()}>
        <WeekPane
          firstWeek={firstWeek}
          layoutWeek={layoutWeek}
          count={count}
          isLive={isLive}
          items={items}
          today="2026-11-25"
          preset="day"
          fit="fit"
          isStretching={false}
          onOpenDay={vi.fn()}
          onOpenTask={vi.fn()}
          onShiftWeeks={vi.fn()}
          canStep
          annotationStorage={annotationStorage ?? createLocalAnnotationStorage(localStorage)}
        />
      </DndShell>
    </FoldersContext.Provider>
  )
}

/** The fr shares of the `minmax(…, Nfr)` tracks of a template. */
const sharesOf = (template: string) => [...template.matchAll(/([\d.]+)fr\)/g)].map((m) => Number(m[1]))
const rowShares = () => sharesOf((document.querySelector('[role="grid"]') as HTMLElement).style.gridTemplateRows)
const bandShares = () => sharesOf((document.querySelector('.week-bands') as HTMLElement).style.gridTemplateRows)
// Three tasks crowd 09:00 on Wednesday 25 Nov; one of them is in another folder (the filter hides it).
const crowd = ['09:00', '09:05', '09:10'].map((start, i) =>
  item(`c${i}`, { date: '2026-11-25', start, durationMin: 5, folderId: i === 0 ? 'work' : 'general' }),
)
const withNote = () => {
  const storage = createLocalAnnotationStorage(fakeStorage())
  // 23 Nov is row 4 of the November grid (a sixth each without tasks): a note in its middle.
  storage.save('2026-11', { strokes: [], postits: [makePostIt('n', { y: 4.5 / 6 - 0.02, h: 0.04 })] })
  return storage
}

const firstHourLine = () => Number(document.querySelector('.hour-line')!.getAttribute('data-minute'))

describe('WeekPane', () => {
  it('draws the rows of its own first week with the Fit hours of the settled week', () => {
    const view = render(pane('2026-11-30', '2026-11-23'))
    expect(screen.getByRole('gridcell', { name: /2 de diciembre/ })).toBeInTheDocument()
    // The settled week has nothing timed: the Fixed preset (06:00), although this pane holds a 03:00 task.
    expect(firstHourLine()).toBe(6 * 60)
    view.rerender(pane('2026-11-30', '2026-11-30'))
    expect(firstHourLine()).toBe(0)
  })

  it('a picture is inert', () => {
    const { container } = render(pane('2026-11-30', '2026-11-30', false))
    expect(container.querySelector('[role="grid"]')).toHaveAttribute('inert')
  })

  it('lays the rows and the notes over them out on the very same tracks (one layout for both)', () => {
    render(pane('2026-11-23', '2026-11-23', true, { items: crowd, count: 3, annotationStorage: withNote() }))
    expect(bandShares()).toHaveLength(3)
    expect(bandShares()).toEqual(rowShares())
    expect(rowShares()[0]).toBeGreaterThan(rowShares()[1])
  })

  it('recomputes the layout, for the rows and the notes alike, when the folder filter changes the visible tasks', () => {
    const storage = withNote()
    const view = render(pane('2026-11-23', '2026-11-23', true, { items: crowd, count: 3, annotationStorage: storage }))
    const before = rowShares()
    view.rerender(pane('2026-11-23', '2026-11-23', true, { items: crowd.filter((i) => i.folderId === 'general'), count: 3, annotationStorage: storage }))
    expect(rowShares()[0]).toBeLessThan(before[0])
    expect(rowShares()[0]).toBeGreaterThan(rowShares()[1])
    expect(bandShares()).toEqual(rowShares())
  })
})
