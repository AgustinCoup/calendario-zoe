import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../domain/types'
import { GENERAL_FOLDER } from '../domain/folders'
import { FoldersContext } from './FoldersContext'
import { PARCHMENT } from './heatColors'
import { DayCell } from './DayCell'

const makeItem = (n: number, over: Partial<Item> = {}): Item => ({
  id: `i${n}`,
  title: `Tarea ${n}`,
  date: '2026-11-10',
  folderId: 'general',
  done: false,
  createdAt: n,
  ...over,
})

function setup(items: Item[], fitCount: number, today?: string, tabIndex?: 0 | -1) {
  const onOpenDay = vi.fn()
  const onOpenTask = vi.fn()
  const view = render(
    <DayCell
      dateKey="2026-11-10"
      inMonth
      isToday={false}
      items={items}
      spanCols={1}
      hidden={false}
      today={today}
      fitCount={fitCount}
      tabIndex={tabIndex}
      onOpenDay={onOpenDay}
      onOpenTask={onOpenTask}
    />,
  )
  return { onOpenDay, onOpenTask, unmount: view.unmount, cell: () => screen.getByRole('gridcell') }
}

describe('DayCell', () => {
  it('shows only fitCount tasks and a "+N más" button that opens the day', async () => {
    const items = Array.from({ length: 20 }, (_, i) => makeItem(i))
    const { onOpenDay } = setup(items, 3)
    expect(screen.getAllByTestId('task-block')).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: '+17 más' }))
    expect(onOpenDay).toHaveBeenCalledWith('2026-11-10', expect.any(HTMLElement))
    expect(onOpenDay).toHaveBeenCalledTimes(1)
  })

  it('keeps the tasks and "+N más" of a cell that is not the tab stop out of the tab order', () => {
    setup(Array.from({ length: 5 }, (_, i) => makeItem(i)), 2)
    expect(screen.getByRole('button', { name: '+3 más' })).toHaveAttribute('tabindex', '-1')
    for (const block of screen.getAllByTestId('task-block')) expect(block).toHaveAttribute('tabindex', '-1')
  })

  it('puts the visible tasks and "+N más" of the tab-stop cell in the tab order', () => {
    setup(Array.from({ length: 5 }, (_, i) => makeItem(i)), 2, undefined, 0)
    expect(screen.getByRole('button', { name: '+3 más' })).toHaveAttribute('tabindex', '0')
    for (const block of screen.getAllByTestId('task-block')) expect(block).toHaveAttribute('tabindex', '0')
  })

  it('shows no overflow button when everything fits', () => {
    setup([makeItem(1), makeItem(2)], 5)
    expect(screen.queryByText(/más$/)).toBeNull()
  })

  it('clicking the cell opens the day', async () => {
    const { onOpenDay } = setup([makeItem(1)], 5)
    await userEvent.click(screen.getByRole('gridcell'))
    expect(onOpenDay).toHaveBeenCalledWith('2026-11-10', expect.any(HTMLElement))
  })

  it('clicking a task opens the task and not the day', async () => {
    const { onOpenDay, onOpenTask } = setup([makeItem(1)], 5)
    await userEvent.click(screen.getByText('Tarea 1'))
    expect(onOpenTask).toHaveBeenCalledWith('i1', expect.any(HTMLElement))
    expect(onOpenDay).not.toHaveBeenCalled()
  })

  it('shows every task in the General folder tone (temporary shim until folder colours)', () => {
    setup([makeItem(1)], 5)
    expect(screen.getByTestId('task-block')).toHaveStyle({ background: GENERAL_FOLDER.color })
  })

  describe('date proximity', () => {
    const label = () => screen.getByRole('gridcell').getAttribute('aria-label')!

    it.each([
      ['2026-11-10', 'vence hoy'],
      ['2026-11-09', 'vence mañana'],
      ['2026-11-03', 'vence en 7 días'],
      ['2026-11-11', 'vencida'],
    ])('with today %s the name says "%s"', (today, words) => {
      setup([makeItem(1)], 5, today)
      expect(label()).toBe(`martes 10 de noviembre de 2026, 1 tarea pendiente, ${words}`)
    })

    it('adds no words and no extra sharpness for a date 21 or more days away', () => {
      setup([makeItem(1)], 5, '2026-10-20')
      expect(label()).toBe('martes 10 de noviembre de 2026, 1 tarea pendiente')
    })

    it('is sharper with a close date than with a far one', () => {
      const far = setup([makeItem(1)], 5, '2026-10-01')
      const farBackground = far.cell().style.getPropertyValue('--bgc')
      far.unmount()
      const close = setup([makeItem(1)], 5, '2026-11-10')
      expect(close.cell().style.getPropertyValue('--bgc')).not.toBe(farBackground)
    })

    it('says nothing when every task is finished', () => {
      setup([makeItem(1, { done: true })], 5, '2026-11-10')
      expect(label()).toBe('martes 10 de noviembre de 2026, 1 tarea')
    })
  })
})

describe('DayCell colour and name', () => {
  const FOLDERS = [GENERAL_FOLDER, { id: 'verde', name: 'Verde', color: '#4d6e3a', createdAt: 1 }]
  const green = (n: number, over: Partial<Item> = {}) => makeItem(n, { folderId: 'verde', ...over })
  const bg = () => screen.getByRole('gridcell').style.getPropertyValue('--bgc')
  const label = () => screen.getByRole('gridcell').getAttribute('aria-label')!

  function paint(items: Item[], today = '2026-10-01', inMonth = true) {
    return render(
      <FoldersContext.Provider value={FOLDERS}>
        <DayCell dateKey="2026-11-10" inMonth={inMonth} isToday={false} items={items} spanCols={1} hidden={false}
          today={today} fitCount={9} onOpenDay={() => {}} onOpenTask={() => {}} />
      </FoldersContext.Provider>,
    )
  }

  it('names the pending tasks, singular and plural, before the due text', () => {
    paint([green(1), green(2), green(3)], '2026-11-10')
    expect(label()).toBe('martes 10 de noviembre de 2026, 3 tareas pendientes, vence hoy')
  })

  it('names the total and the pending ones when some are finished', () => {
    paint([green(1), green(2, { done: true })])
    expect(label()).toBe('martes 10 de noviembre de 2026, 2 tareas, 1 tarea pendiente')
  })

  it('gives a day with 4 green tasks more body than one with 1 (same tone, same date)', () => {
    const one = paint([green(1)])
    const oneBg = bg()
    one.unmount()
    paint([green(1), green(2), green(3), green(4)])
    const away = (hex: string) => [1, 3, 5].reduce((s, i) => s + Math.abs(parseInt(hex.slice(i, i + 2), 16) - parseInt(PARCHMENT.slice(i, i + 2), 16)), 0)
    expect(away(bg())).toBeGreaterThan(away(oneBg))
  })

  it('is plain parchment when every task is finished', () => {
    paint([green(1, { done: true })], '2026-11-10')
    expect(bg()).toBe(PARCHMENT)
    expect(screen.getByRole('gridcell').style.color).not.toBe('')
  })

  it('tints with the folder colour of the pending tasks, not of the finished ones', () => {
    paint([green(1), green(2), green(3), green(4), makeItem(5, { done: true })], '2026-11-10')
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(bg().slice(i, i + 2), 16))
    expect(g).toBeGreaterThan(r) // green-ish, not the beige of General
    expect(g).toBeGreaterThan(b)
  })

  it('dims an off-month cell toward the background green and keeps readable text', () => {
    const view = paint([green(1)], '2026-11-10')
    const inMonthBg = bg()
    view.unmount()
    paint([green(1)], '2026-11-10', false)
    expect(bg()).not.toBe(inMonthBg)
  })
})
