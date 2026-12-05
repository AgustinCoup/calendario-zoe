import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readStyle } from '../test-utils/cssSource'
import { resolveColor } from '../test-utils/tokens'
import { AA_TEXT, contrastRatio } from './contrast'
import { ViewSwitcher } from './ViewSwitcher'

const setup = (over: Partial<Parameters<typeof ViewSwitcher>[0]> = {}) => {
  const onChange = vi.fn()
  const onRangeChange = vi.fn()
  const onFitChange = vi.fn()
  render(<ViewSwitcher view="month" onChange={onChange} range="day" onRangeChange={onRangeChange} fit="fixed" onFitChange={onFitChange} {...over} />)
  return { onChange, onRangeChange, onFitChange }
}
const PRESETS = ['06–24', '00–24', '08–20']
const presetButtons = () => within(screen.getByRole('group', { name: 'Horas visibles' })).getAllByRole('button').slice(0, 3)
const fitToggle = () => screen.getByRole('button', { name: 'Ajustar a tareas' })

describe('ViewSwitcher', () => {
  it('offers Mes, 1 sem, 2 sem and 3 sem as a pressed-state group', () => {
    setup({ view: 'weeks2' })
    const buttons = screen.getAllByRole('button').slice(0, 4)
    expect(buttons.map((b) => b.textContent)).toEqual(['Mes', '1 sem', '2 sem', '3 sem'])
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true', 'false'])
    expect(screen.getByRole('group', { name: 'Vista' })).toBeInTheDocument()
  })

  it.each([
    ['Mes', 'month'],
    ['1 sem', 'weeks1'],
    ['2 sem', 'weeks2'],
    ['3 sem', 'weeks3'],
  ])('%s selects %s', async (name, view) => {
    const { onChange } = setup({ view: view === 'month' ? 'weeks1' : 'month' })
    await userEvent.click(screen.getByRole('button', { name }))
    expect(onChange).toHaveBeenCalledWith(view)
  })

  it('shows the hour controls only in the week views', () => {
    setup({ view: 'month' })
    expect(screen.queryByRole('group', { name: 'Horas visibles' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajustar a tareas' })).not.toBeInTheDocument()
  })

  it.each([
    ['day', 0],
    ['full', 1],
    ['work', 2],
  ] as const)('the preset group 06–24 | 00–24 | 08–20 marks %s as pressed', (range, index) => {
    setup({ view: 'weeks1', range })
    expect(presetButtons().map((b) => b.textContent)).toEqual(PRESETS)
    expect(presetButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(PRESETS.map((_, i) => String(i === index)))
  })

  it.each([
    ['06–24', 'day'],
    ['00–24', 'full'],
    ['08–20', 'work'],
  ])('%s picks the %s range', async (name, range) => {
    const { onRangeChange } = setup({ view: 'weeks2', range: range === 'day' ? 'full' : 'day' })
    await userEvent.click(screen.getByRole('button', { name }))
    expect(onRangeChange).toHaveBeenCalledWith(range)
  })

  it('"Ajustar a tareas" is an independent toggle', async () => {
    const { onFitChange, onRangeChange } = setup({ view: 'weeks3' })
    expect(fitToggle()).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(fitToggle())
    expect(onFitChange).toHaveBeenCalledWith('fit')
    expect(onRangeChange).not.toHaveBeenCalled()
  })

  it('with Fit on the toggle is pressed, it turns back to Fixed, and the preset stays selectable', async () => {
    const { onFitChange, onRangeChange } = setup({ view: 'weeks1', fit: 'fit', range: 'work' })
    expect(fitToggle()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '08–20' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: '00–24' }))
    expect(onRangeChange).toHaveBeenCalledWith('full')
    await userEvent.click(fitToggle())
    expect(onFitChange).toHaveBeenCalledWith('fixed')
  })

  it('every hour control is reachable with the keyboard', async () => {
    const { onRangeChange } = setup({ view: 'weeks1' })
    screen.getByRole('button', { name: '00–24' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(onRangeChange).toHaveBeenCalledWith('full')
  })

  it('keeps every button at least 24px, and lets the group shrink on a phone', () => {
    const css = readStyle('weeks.css')
    expect(css).toMatch(/\.view-switcher button\s*\{[^}]*min-width:\s*24px[^}]*height:\s*24px/)
    const phone = css.slice(css.indexOf('@media (max-width: 560px)'))
    // The month name is the page's only heading: hidden visually on a phone, never from assistive tech.
    expect(phone).toMatch(/\.topbar h1\s*\{[^}]*clip-path:\s*inset\(50%\)/)
    expect(phone).not.toMatch(/\.topbar h1\s*\{[^}]*display:\s*none/)
  })

  describe('pressed look (the view buttons and the hour controls)', () => {
    const annotations = readStyle('annotations.css')
    const block = (selector: string) => new RegExp(`${selector.replace(/[[\]"]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(annotations)?.[1] ?? ''
    const colorOf = (css: string, property: string) => resolveColor(new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+)`).exec(css)?.[1].trim() ?? '')
    const pressed = block('.topbar button[aria-pressed="true"]')
    const hover = block('.topbar button[aria-pressed="true"]:hover')

    it('is not overridden by a more specific weeks rule that drops the shared AA-safe style', () => {
      expect(readStyle('weeks.css').match(/[^}]*aria-pressed[^{]*\{[^}]*\}/g) ?? []).toEqual([])
    })

    it('reads AA: ink on an opaque brass, also on hover', () => {
      expect(pressed).toMatch(/background:\s*var\(--brass\)/)
      expect(contrastRatio(colorOf(pressed, 'color'), colorOf(pressed, 'background'))).toBeGreaterThanOrEqual(AA_TEXT)
      expect(contrastRatio(colorOf(pressed, 'color'), colorOf(hover, 'background'))).toBeGreaterThanOrEqual(AA_TEXT)
    })
  })
})
