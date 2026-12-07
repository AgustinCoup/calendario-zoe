import { render, screen } from '@testing-library/react'
import { createLocalAnnotationStorage } from '../../annotations/annotationStorage'
import { DndShell } from '../../dnd/DndShell'
import { GENERAL_FOLDER } from '../../domain/folders'
import { item } from '../../test-utils/weekGridHarness'
import { FoldersContext } from '../FoldersContext'
import { WeekPane } from './WeekPane'

// Week of 23 Nov: nothing timed. Week of 30 Nov: a task at 03:00, which Fit opens the hours down to (a 6 h window: 00:00-06:00).
const EARLY = item('early', { date: '2026-12-02', start: '03:00', durationMin: 60 })

function pane(firstWeek: string, layoutWeek: string, isLive = true) {
  return (
    <FoldersContext.Provider value={[GENERAL_FOLDER]}>
      <DndShell items={[EARLY]} dispatch={vi.fn()}>
        <WeekPane
          firstWeek={firstWeek}
          layoutWeek={layoutWeek}
          count={1}
          isLive={isLive}
          items={[EARLY]}
          today="2026-11-25"
          preset="day"
          fit="fit"
          isStretching={false}
          onOpenDay={vi.fn()}
          onOpenTask={vi.fn()}
          onShiftWeeks={vi.fn()}
          canStep
          annotationStorage={createLocalAnnotationStorage(localStorage)}
        />
      </DndShell>
    </FoldersContext.Provider>
  )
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
})
