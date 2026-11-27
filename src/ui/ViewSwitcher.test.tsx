import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readStyle } from '../test-utils/cssSource'
import { resolveColor } from '../test-utils/tokens'
import { AA_TEXT, contrastRatio } from './contrast'
import { ViewSwitcher } from './ViewSwitcher'

const setup = (over: Partial<Parameters<typeof ViewSwitcher>[0]> = {}) => {
  const onChange = vi.fn()
  const onRangeChange = vi.fn()
  render(<ViewSwitcher view="month" onChange={onChange} range="day" onRangeChange={onRangeChange} {...over} />)
  return { onChange, onRangeChange }
}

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

  it('shows the full-day toggle only in the week views', async () => {
    const { unmount } = render(<ViewSwitcher view="month" onChange={vi.fn()} range="day" onRangeChange={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /Día completo/ })).not.toBeInTheDocument()
    unmount()
    const { onRangeChange } = setup({ view: 'weeks1' })
    const toggle = screen.getByRole('button', { name: /Día completo/ })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(toggle)
    expect(onRangeChange).toHaveBeenCalledWith('full')
  })

  it('reports the full range as pressed and toggles back to the day range', async () => {
    const { onRangeChange } = setup({ view: 'weeks3', range: 'full' })
    const toggle = screen.getByRole('button', { name: /Día completo/ })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(toggle)
    expect(onRangeChange).toHaveBeenCalledWith('day')
  })

  it('keeps every button at least 24px, and lets the group shrink on a phone', () => {
    const css = readStyle('weeks.css')
    expect(css).toMatch(/\.view-switcher button\s*\{[^}]*min-width:\s*24px[^}]*height:\s*24px/)
    const phone = css.slice(css.indexOf('@media (max-width: 560px)'))
    // The month name is the page's only heading: hidden visually on a phone, never from assistive tech.
    expect(phone).toMatch(/\.topbar h1\s*\{[^}]*clip-path:\s*inset\(50%\)/)
    expect(phone).not.toMatch(/\.topbar h1\s*\{[^}]*display:\s*none/)
  })

  describe('pressed look (the view buttons and the 24 h toggle)', () => {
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
