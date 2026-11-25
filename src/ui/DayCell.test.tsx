import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../domain/types'
import { DayCell } from './DayCell'

const makeItem = (n: number, over: Partial<Item> = {}): Item => ({
  id: `i${n}`,
  title: `Tarea ${n}`,
  date: '2026-11-10',
  priority: 'medium',
  done: false,
  createdAt: n,
  ...over,
})

function setup(items: Item[], fitCount: number, today?: string) {
  const onOpenDay = vi.fn()
  const onOpenTask = vi.fn()
  render(
    <DayCell
      dateKey="2026-11-10"
      inMonth
      isToday={false}
      items={items}
      spanCols={1}
      hidden={false}
      heat={0.3}
      today={today}
      fitCount={fitCount}
      onOpenDay={onOpenDay}
      onOpenTask={onOpenTask}
    />,
  )
  return { onOpenDay, onOpenTask }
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

  it('uses the --hi variable as the background of a high-priority task', () => {
    setup([makeItem(1, { priority: 'high' })], 5)
    expect(screen.getByTestId('task-block').getAttribute('style')).toContain('var(--hi)')
  })

  describe('date proximity', () => {
    const label = () => screen.getByRole('gridcell').getAttribute('aria-label')!
    const background = () => screen.getByRole('gridcell').style.getPropertyValue('--bgc')

    it.each([
      ['2026-11-10', 'vence hoy'],
      ['2026-11-09', 'vence mañana'],
      ['2026-11-03', 'vence en 7 días'],
      ['2026-11-11', 'vencida'],
    ])('with today %s the name says "%s"', (today, words) => {
      setup([makeItem(1)], 5, today)
      expect(label()).toBe(`martes 10 de noviembre de 2026, 1 tarea, ${words}`)
    })

    it('adds no words and no extra red for a date 21 or more days away', () => {
      setup([makeItem(1)], 5, '2026-10-20')
      expect(label()).toBe('martes 10 de noviembre de 2026, 1 tarea')
      setup([makeItem(1)], 5)
    })

    it('is redder with a close date than with a far one', () => {
      const { unmount } = render(<span />)
      unmount()
      setup([makeItem(1)], 5, '2026-10-01')
      const far = background()
      document.body.innerHTML = ''
      setup([makeItem(1)], 5, '2026-11-10')
      expect(background()).not.toBe(far)
    })

    it('says nothing when every task is finished', () => {
      setup([makeItem(1, { done: true })], 5, '2026-11-10')
      expect(label()).toBe('martes 10 de noviembre de 2026, 1 tarea')
    })
  })
})
