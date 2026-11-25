import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../domain/types'
import { readStyle } from '../test-utils/cssSource'
import { GENERAL_FOLDER } from '../domain/folders'
import { textColorOn } from './folderColors'
import { FoldersContext } from './FoldersContext'
import { resolveColor } from '../test-utils/tokens'
import { contrastRatio } from './heatColors'
import { DONE_CHIP, Tray } from './Tray'

const baseCss = readStyle('base.css')
const themeCss = readStyle('theme.css')
const trayCss = readStyle('tray.css')

const makeItem = (n: number, over: Partial<Item> = {}): Item => ({
  id: `i${n}`,
  title: `Pendiente ${n}`,
  date: null,
  folderId: 'general',
  done: false,
  createdAt: n,
  ...over,
})

const renderTray = (items: Item[], handlers: { onOpenTask?: () => void; onCreate?: () => void } = {}) =>
  render(<Tray items={items} onOpenTask={handlers.onOpenTask ?? vi.fn()} onCreate={handlers.onCreate ?? vi.fn()} />)

const chips = () => screen.queryAllByTestId('tray-chip')

test('shows only the undated items', () => {
  renderTray([makeItem(1), makeItem(2, { date: '2026-11-10' }), makeItem(3)])
  expect(chips().map((c) => c.textContent)).toEqual(['Pendiente 1', 'Pendiente 3'])
})

test('finished items go last', () => {
  renderTray([makeItem(1, { done: true }), makeItem(2)])
  expect(chips().map((c) => c.textContent)).toEqual(['Pendiente 2', 'Pendiente 1'])
  expect(chips()[1]).toHaveClass('done')
  expect(chips()[1].style.background).toBe(DONE_CHIP.background)
  expect(chips()[1]).toHaveStyle({ color: DONE_CHIP.color })
})

test('a chip carries its folder colour with AA text', () => {
  const work = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
  render(
    <FoldersContext.Provider value={[GENERAL_FOLDER, work]}>
      <Tray items={[makeItem(1, { folderId: 'work' }), makeItem(2)]} onOpenTask={vi.fn()} onCreate={vi.fn()} />
    </FoldersContext.Provider>,
  )
  expect(chips()[0]).toHaveStyle({ background: work.color, color: textColorOn(work.color) })
  expect(chips()[1]).toHaveStyle({ background: GENERAL_FOLDER.color, color: textColorOn(GENERAL_FOLDER.color) })
  expect(contrastRatio(resolveColor(textColorOn(work.color)), work.color)).toBeGreaterThanOrEqual(4.5)
})

test('a chip click reports the item and the chip element', async () => {
  const onOpenTask = vi.fn()
  renderTray([makeItem(1)], { onOpenTask })
  await userEvent.click(chips()[0])
  expect(onOpenTask).toHaveBeenCalledWith('i1', chips()[0])
})

test('the plus button calls onCreate', async () => {
  const onCreate = vi.fn()
  renderTray([], { onCreate })
  await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea en la bandeja' }))
  expect(onCreate).toHaveBeenCalledTimes(1)
})

test('shows a muted hint when there are no undated items', () => {
  renderTray([makeItem(1, { date: '2026-11-10' })])
  expect(screen.getByText('Sin pendientes')).toBeInTheDocument()
  expect(chips()).toHaveLength(0)
})

test('hostile titles render as text and keep the full title accessible', () => {
  const title = '<img src=x onerror=alert(1)> & "q"'
  const { container } = renderTray([makeItem(1, { title })])
  expect(container.querySelector('img')).toBeNull()
  expect(chips()[0]).toHaveTextContent(title)
  expect(screen.getByRole('button', { name: title })).toHaveAttribute('title', title)
})

describe('layout', () => {
  beforeEach(() => {
    const style = document.createElement('style')
    style.textContent = `${themeCss}\n${trayCss}`
    document.head.append(style)
  })
  afterEach(() => document.head.querySelectorAll('style').forEach((s) => s.remove()))

  test('with 40 items the scroller scrolls horizontally and the tray stays 26px', () => {
    const { container } = renderTray(Array.from({ length: 40 }, (_, i) => makeItem(i)))
    const tray = container.querySelector('.tray') as HTMLElement
    const scroller = within(tray).getByRole('list').parentElement as HTMLElement
    expect(getComputedStyle(scroller).overflowX).toBe('auto')
    expect(getComputedStyle(scroller).whiteSpace).toBe('nowrap')
    expect(baseCss).toMatch(/\.tray\s*{[^}]*height:\s*var\(--tray-h\)/)
    expect(themeCss).toMatch(/--tray-h:\s*26px/)
    expect(chips()).toHaveLength(40)
  })

  test('the scroller is keyboard-focusable and chips use an inset focus outline', () => {
    const { container } = renderTray([makeItem(1)])
    const scroller = container.querySelector('.tray-scroll') as HTMLElement
    expect(scroller).not.toHaveAttribute('tabindex') // the chips are the one tab stop, not the strip
    // The ring lives in focus.css (shared with tasks); it is inset so the tray's clipping cannot cut it.
    expect(readStyle('focus.css')).toMatch(/\.tray-chip:focus-visible[^{]*{[^}]*outline-offset:\s*-/)
  })
})

test('finished chips keep their title text at AA contrast', () => {
  expect(contrastRatio(resolveColor(DONE_CHIP.color), resolveColor(DONE_CHIP.background))).toBeGreaterThanOrEqual(4.5)
  expect(trayCss).not.toMatch(/.tray-chip.dones*{[^}]*opacity/)
})

describe('wheel scrolling', () => {
  const setup = (overflow: boolean) => {
    const { container } = renderTray([makeItem(1)])
    const el = container.querySelector('.tray-scroll') as HTMLElement
    Object.defineProperty(el, 'scrollWidth', { value: overflow ? 800 : 100, configurable: true })
    Object.defineProperty(el, 'clientWidth', { value: 100, configurable: true })
    return el
  }

  test('a vertical wheel scrolls the strip sideways when it overflows', () => {
    const el = setup(true)
    const ev = new WheelEvent('wheel', { deltaY: 40, cancelable: true, bubbles: true })
    el.dispatchEvent(ev)
    expect(el.scrollLeft).toBe(40)
    expect(ev.defaultPrevented).toBe(true)
  })

  test('line-mode and page-mode deltas are scaled', () => {
    const el = setup(true)
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: 2, deltaMode: 1, cancelable: true }))
    expect(el.scrollLeft).toBe(32)
    el.scrollLeft = 0
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: 1, deltaMode: 2, cancelable: true }))
    expect(el.scrollLeft).toBe(100)
  })

  test('at either end the default is left alone', () => {
    const el = setup(true)
    const up = new WheelEvent('wheel', { deltaY: -40, cancelable: true })
    el.dispatchEvent(up)
    expect(up.defaultPrevented).toBe(false)
    el.scrollLeft = 700
    const down = new WheelEvent('wheel', { deltaY: 40, cancelable: true })
    el.dispatchEvent(down)
    expect(down.defaultPrevented).toBe(false)
    expect(el.scrollLeft).toBe(700)
  })

  test('treats the last pixel under fractional scroll as the end, so the page can scroll on', () => {
    const el = setup(true) // max scroll is 700
    el.scrollLeft = 699.5
    const down = new WheelEvent('wheel', { deltaY: 40, cancelable: true })
    el.dispatchEvent(down)
    expect(down.defaultPrevented).toBe(false)
    el.scrollLeft = 698
    const stillRoom = new WheelEvent('wheel', { deltaY: 40, cancelable: true })
    el.dispatchEvent(stillRoom)
    expect(stillRoom.defaultPrevented).toBe(true)
  })

  test('does nothing when nothing overflows', () => {
    const el = setup(false)
    const ev = new WheelEvent('wheel', { deltaY: 40, cancelable: true, bubbles: true })
    el.dispatchEvent(ev)
    expect(el.scrollLeft).toBe(0)
    expect(ev.defaultPrevented).toBe(false)
  })

  test('the scrollbar is thin and visible', () => {
    expect(trayCss).toMatch(/scrollbar-width: thin/)
    expect(trayCss).not.toMatch(/scrollbar-width: none/)
  })
})

describe('chips are never clipped by the scrollbar', () => {
  const FIREFOX_THIN_BAR_PX = 8
  const px = (css: string, re: RegExp): number => {
    const m = re.exec(css)
    if (!m) throw new Error(`no match for ${re}`)
    return Number(m[1])
  }
  const [mainCss, firefoxCss] = trayCss.split('@supports')
  const trayBlock = /\.tray\s*{[^}]*}/.exec(baseCss)![0]
  const contentBox = px(themeCss, /--tray-h:\s*(\d+)px/) - px(trayBlock, /border-top:\s*(\d+)px/)
  const chipHeight = (css: string) => px(css, /\.tray-chip\s*{[^}]*?\bheight:\s*(\d+)px/)

  test('Chromium: chip plus the 4px bar fits the content box', () => {
    const bar = px(mainCss, /::-webkit-scrollbar\s*{\s*height:\s*(\d+)px/)
    expect(chipHeight(mainCss) + bar).toBeLessThanOrEqual(contentBox)
    expect(mainCss).not.toMatch(/scrollbar-width|scrollbar-color/)
  })

  test('Firefox: the shrunken chip plus its thin bar fits the content box', () => {
    expect(firefoxCss).toMatch(/scrollbar-width:\s*thin/)
    expect(chipHeight(firefoxCss)).toBeLessThan(chipHeight(mainCss))
    expect(chipHeight(firefoxCss) + FIREFOX_THIN_BAR_PX).toBeLessThanOrEqual(contentBox)
  })
})

describe('roving tab stop', () => {
  const many = () => [makeItem(1), makeItem(2), makeItem(3)]
  const stops = () => chips().filter((c) => c.getAttribute('tabindex') === '0')

  test('exactly one chip is a tab stop: the first by default', () => {
    renderTray(many())
    expect(stops()).toEqual([chips()[0]])
    expect(chips().slice(1).every((c) => c.getAttribute('tabindex') === '-1')).toBe(true)
  })

  test('arrows, Home and End move focus and the stop between chips; the ends stay put', async () => {
    renderTray(many())
    chips()[0].focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(chips()[1]).toHaveFocus()
    expect(stops()).toEqual([chips()[1]])
    await userEvent.keyboard('{End}')
    expect(chips()[2]).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(chips()[2]).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(chips()[0]).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(chips()[0]).toHaveFocus()
    await userEvent.keyboard('{End}{Home}')
    expect(chips()[0]).toHaveFocus()
  })

  test('Tab leaves the strip after one stop and returns to the last focused chip', async () => {
    renderTray(many())
    await userEvent.tab()
    expect(chips()[0]).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Nueva tarea en la bandeja' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(chips()[1]).toHaveFocus()
  })

  test('clicking a chip makes it the stop, and Enter opens it', async () => {
    const onOpenTask = vi.fn()
    renderTray(many(), { onOpenTask })
    await userEvent.click(chips()[2])
    expect(stops()).toEqual([chips()[2]])
    onOpenTask.mockClear()
    chips()[1].focus()
    await userEvent.keyboard('{Enter}')
    expect(onOpenTask).toHaveBeenCalledExactlyOnceWith('i2', chips()[1])
  })

  test('when the stop chip leaves the tray the first chip takes over', () => {
    const { rerender } = renderTray(many())
    chips()[1].focus()
    rerender(<Tray items={[makeItem(1), makeItem(3)]} onOpenTask={vi.fn()} onCreate={vi.fn()} />)
    expect(stops()).toEqual([chips()[0]])
  })

  test('arrows do nothing to the focus while another key combination is held', async () => {
    renderTray(many())
    chips()[0].focus()
    await userEvent.keyboard('{Alt>}{ArrowRight}{/Alt}')
    expect(chips()[0]).toHaveFocus()
  })
})
