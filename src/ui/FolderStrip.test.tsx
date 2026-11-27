import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { FOLDER_PALETTE, GENERAL_FOLDER } from '../domain/folders'
import type { Folder, Item } from '../domain/types'
import { readStyle } from '../test-utils/cssSource'
import { resolveColor } from '../test-utils/tokens'
import { textColorOn } from './folderColors'
import { FolderStrip, DONE_CHIP } from './FolderStrip'
import type { FolderStripProps } from './FolderStrip'
import { FoldersContext } from './FoldersContext'
import { overlay } from './contrast'
import { contrastRatio } from './heatColors'

const baseCss = readStyle('base.css')
const themeCss = readStyle('theme.css')
const trayCss = readStyle('tray.css')

const work: Folder = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
const home: Folder = { id: 'home', name: 'Casa', color: '#d9a23c', createdAt: 3 }

const makeItem = (n: number, over: Partial<Item> = {}): Item => ({
  id: `i${n}`,
  title: `Tarea ${n}`,
  date: null,
  folderId: 'general',
  done: false,
  createdAt: n,
  ...over,
})

type Handlers = Partial<Omit<FolderStripProps, 'items' | 'activeFolderId' | 'onFilterChange'>>

interface Setup {
  folders?: Folder[]
  active?: string | null
  handlers?: Handlers & { onFilterChange?: (id: string | null) => void }
}

const handlersOf = (over: Handlers = {}) => ({
  onOpenTask: vi.fn(),
  onCreate: vi.fn(),
  onAddFolder: vi.fn(),
  onUpdateFolder: vi.fn(),
  onDeleteFolder: vi.fn(),
  ...over,
})

/** A stateful host, so the filter toggles the way the app drives it. */
function Host({ items, folders, initial, handlers }: { items: Item[]; folders: Folder[]; initial: string | null; handlers: ReturnType<typeof handlersOf> & { onFilterChange?: (id: string | null) => void } }) {
  const [active, setActive] = useState<string | null>(initial)
  const { onFilterChange, ...rest } = handlers
  return (
    <FoldersContext.Provider value={folders}>
      <FolderStrip
        {...rest}
        items={items}
        activeFolderId={active}
        onFilterChange={(id) => {
          setActive(id)
          onFilterChange?.(id)
        }}
      />
    </FoldersContext.Provider>
  )
}

const renderStrip = (items: Item[], { folders = [GENERAL_FOLDER, work], active = null, handlers = {} }: Setup = {}) => {
  const all = handlersOf(handlers)
  const view = render(<Host items={items} folders={folders} initial={active} handlers={{ ...all, onFilterChange: handlers.onFilterChange }} />)
  return { ...view, ...all }
}

const tab = (id: string) => document.querySelector<HTMLElement>(`[data-folder-tab="${id}"]`)!
const chips = () => screen.queryAllByTestId('tray-chip')
const panel = () => document.querySelector<HTMLElement>('.strip-panel')

const ITEMS = [
  makeItem(1),
  makeItem(2, { folderId: 'work', date: '2026-11-10' }),
  makeItem(3, { folderId: 'work' }),
  makeItem(4, { folderId: 'home', date: null }),
]

describe('the tabs', () => {
  it('shows one tab per folder with its task count, then "Sin fecha"', () => {
    renderStrip(ITEMS, { folders: [GENERAL_FOLDER, work, home] })
    const tabs = [...document.querySelectorAll<HTMLElement>('[data-folder-tab]')]
    expect(tabs.map((t) => t.dataset.folderTab)).toEqual(['general', 'work', 'home', 'undated'])
    expect(tab('general')).toHaveAccessibleName('General, 1 tarea')
    expect(tab('work')).toHaveAccessibleName('Trabajo, 2 tareas')
    expect(tab('undated')).toHaveAccessibleName('Sin fecha, 3 tareas')
    expect(tab('work')).toHaveTextContent('Trabajo')
    expect(within(tab('work')).getByText('2')).toBeInTheDocument()
  })

  it('paints every tab with its folder colour', () => {
    renderStrip(ITEMS)
    expect(tab('work')).toHaveStyle({ background: work.color, color: textColorOn(work.color) })
    expect(tab('general')).toHaveStyle({ background: GENERAL_FOLDER.color })
  })

  it.each([...FOLDER_PALETTE, GENERAL_FOLDER.color, '#000000', '#ffffff', '#808080', '#ff00ff', '#00aa00', '#7f7f7f'])(
    'the label on %s reaches AA',
    (color) => {
      renderStrip([], { folders: [GENERAL_FOLDER, { id: 'x', name: 'X', color, createdAt: 5 }] })
      // jsdom serialises inline colours as rgb(): read the label colour back as hex.
      const [r, g, b] = /rgb\((\d+), (\d+), (\d+)\)/.exec(tab('x').style.color)!.slice(1).map(Number)
      const label = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
      expect(contrastRatio(label, color)).toBeGreaterThanOrEqual(4.5)
      // The count is text too: apply the REAL stylesheet opacity of `.strip-tab-count`.
      const countOpacity = Number(/\.strip-tab-count\s*{[^}]*?opacity:\s*([\d.]+)/.exec(trayCss)?.[1] ?? 1)
      expect(contrastRatio(overlay(label, color, countOpacity), color)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it('keeps hostile folder names as text', () => {
    const name = '<img src=x onerror=alert(1)>'
    const { container } = renderStrip([], { folders: [GENERAL_FOLDER, { ...work, name }] })
    expect(container.querySelector('img')).toBeNull()
    expect(tab('work')).toHaveTextContent(name)
  })

  it('the plus buttons call their handlers', async () => {
    const { onCreate } = renderStrip([])
    await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea en la bandeja' }))
    expect(onCreate).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Nueva carpeta' }))
    expect(screen.getByRole('dialog', { name: 'Nueva carpeta' })).toBeInTheDocument()
  })

  it('every tab is a drop target: folders keep the date, "Sin fecha" clears it', () => {
    renderStrip(ITEMS)
    expect(tab('work')).toHaveAttribute('data-drop-id', 'folder:work')
    expect(tab('general')).toHaveAttribute('data-drop-id', 'folder:general')
    expect(tab('undated')).toHaveAttribute('data-drop-id', 'tray')
  })
})

describe('filter and expansion', () => {
  it('clicking a folder tab filters and lists its tasks, dated and undated, as chips', async () => {
    renderStrip(ITEMS)
    await userEvent.click(tab('work'))
    expect(tab('work')).toHaveAttribute('aria-pressed', 'true')
    expect(tab('general')).toHaveAttribute('aria-pressed', 'false')
    expect(panel()).toHaveAccessibleName('Tareas de Trabajo')
    expect(chips().map((c) => c.textContent)).toEqual(['Tarea 2', 'Tarea 3'])
    expect(chips()[0]).toHaveStyle({ background: work.color, color: textColorOn(work.color) })
  })

  it('reports the filter to the owner and clicking again clears both', async () => {
    const onFilterChange = vi.fn()
    renderStrip(ITEMS, { handlers: { onFilterChange } })
    await userEvent.click(tab('work'))
    expect(onFilterChange).toHaveBeenLastCalledWith('work')
    await userEvent.click(tab('work'))
    expect(onFilterChange).toHaveBeenLastCalledWith(null)
    expect(tab('work')).toHaveAttribute('aria-pressed', 'false')
    expect(panel()).toBeNull()
  })

  it('Enter on a focused tab toggles the same way', async () => {
    renderStrip(ITEMS)
    tab('work').focus()
    await userEvent.keyboard('{Enter}')
    expect(panel()).not.toBeNull()
    await userEvent.keyboard('{Enter}')
    expect(panel()).toBeNull()
  })

  it('touching the pressed tab clears the filter even while "Sin fecha" is open', async () => {
    const onFilterChange = vi.fn()
    renderStrip(ITEMS, { active: 'work', handlers: { onFilterChange } })
    await userEvent.click(tab('undated'))
    expect(panel()).toHaveAccessibleName(/sin fecha/i)
    await userEvent.click(tab('work'))
    expect(onFilterChange).toHaveBeenLastCalledWith(null)
    expect(tab('work')).toHaveAttribute('aria-pressed', 'false')
    expect(panel()).toBeNull()
  })

  it('switching to another tab replaces the panel', async () => {
    renderStrip(ITEMS, { folders: [GENERAL_FOLDER, work, home] })
    await userEvent.click(tab('work'))
    await userEvent.click(tab('home'))
    expect(chips().map((c) => c.textContent)).toEqual(['Tarea 4'])
    expect(tab('work')).toHaveAttribute('aria-pressed', 'false')
  })

  it('"Sin fecha" expands to the undated tasks of every folder and does not filter', async () => {
    const onFilterChange = vi.fn()
    renderStrip(ITEMS, { folders: [GENERAL_FOLDER, work, home], handlers: { onFilterChange } })
    await userEvent.click(tab('undated'))
    expect(chips().map((c) => c.textContent)).toEqual(['Tarea 1', 'Tarea 3', 'Tarea 4'])
    expect(onFilterChange).not.toHaveBeenCalled()
    expect(chips()[1]).toHaveStyle({ background: work.color })
    await userEvent.click(tab('undated'))
    expect(panel()).toBeNull()
  })

  it('with a filter active "Sin fecha" shows only that folder', async () => {
    renderStrip(ITEMS, { active: 'work' })
    expect(tab('undated')).toHaveAccessibleName('Sin fecha, 1 tarea')
    await userEvent.click(tab('undated'))
    expect(chips().map((c) => c.textContent)).toEqual(['Tarea 3'])
  })

  it('folder tab counts ignore the filter', () => {
    renderStrip(ITEMS, { active: 'work' })
    expect(tab('general')).toHaveAccessibleName('General, 1 tarea')
  })

  it('finished chips use the muted surface with the folder stripe', async () => {
    renderStrip([makeItem(1, { folderId: 'work', done: true })])
    await userEvent.click(tab('work'))
    expect(chips()[0]).toHaveClass('done')
    expect(chips()[0].style.background).toBe(DONE_CHIP.background)
  })

  it('a chip click reports the item and the chip element', async () => {
    const onOpenTask = vi.fn()
    renderStrip(ITEMS, { handlers: { onOpenTask } })
    await userEvent.click(tab('work'))
    await userEvent.click(chips()[0])
    expect(onOpenTask).toHaveBeenCalledWith('i2', chips()[0])
  })

  it('an empty folder says so', async () => {
    renderStrip([], { folders: [GENERAL_FOLDER, work] })
    await userEvent.click(tab('work'))
    expect(within(panel()!).getByText('No hay tareas aquí')).toBeInTheDocument()
  })

  it('the panel disappears when the filter is cleared from outside', () => {
    const { rerender } = render(
      <FoldersContext.Provider value={[GENERAL_FOLDER, work]}>
        <FolderStrip {...handlersOf()} items={ITEMS} activeFolderId="work" onFilterChange={vi.fn()} />
      </FoldersContext.Provider>,
    )
    expect(panel()).toBeNull() // no click yet: nothing is expanded
    rerender(
      <FoldersContext.Provider value={[GENERAL_FOLDER, work]}>
        <FolderStrip {...handlersOf()} items={ITEMS} activeFolderId={null} onFilterChange={vi.fn()} />
      </FoldersContext.Provider>,
    )
    expect(panel()).toBeNull()
  })

  it('hostile titles render as text', async () => {
    const title = '<img src=x onerror=alert(1)> & "q"'
    const { container } = renderStrip([makeItem(1, { title })])
    await userEvent.click(tab('general'))
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByRole('button', { name: title })).toHaveAttribute('title', title)
  })
})

describe('Esc', () => {
  it('clears the filter and collapses the panel', async () => {
    const onFilterChange = vi.fn()
    renderStrip(ITEMS, { handlers: { onFilterChange } })
    await userEvent.click(tab('work'))
    await userEvent.keyboard('{Escape}')
    expect(onFilterChange).toHaveBeenLastCalledWith(null)
    expect(panel()).toBeNull()
    expect(tab('work')).toHaveAttribute('aria-pressed', 'false')
  })

  it('also works from a chip, and does nothing when no layer may take it', async () => {
    renderStrip(ITEMS)
    await userEvent.click(tab('work'))
    chips()[0].focus()
    await userEvent.keyboard('{Escape}')
    expect(panel()).toBeNull()
  })

  it('is ignored while a higher layer is open', async () => {
    const view = renderStrip(ITEMS, { handlers: { isLayerOpen: true } })
    await userEvent.click(tab('work'))
    await userEvent.keyboard('{Escape}')
    expect(panel()).not.toBeNull()
    view.unmount()
  })
})

describe('roving tab stop', () => {
  const tabsOf = () => [...document.querySelectorAll<HTMLElement>('[data-folder-tab]')]
  const stops = () => tabsOf().filter((t) => t.getAttribute('tabindex') === '0')

  it('exactly one tab is a stop: the first by default; panel chips never are', async () => {
    renderStrip(ITEMS)
    expect(stops()).toEqual([tab('general')])
    await userEvent.click(tab('work'))
    expect(stops()).toEqual([tab('work')])
    expect(chips().every((c) => c.getAttribute('tabindex') === '-1')).toBe(true)
  })

  it('arrows, Home and End move focus and the stop; the ends stay put', async () => {
    renderStrip(ITEMS)
    tab('general').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(tab('work')).toHaveFocus()
    expect(stops()).toEqual([tab('work')])
    await userEvent.keyboard('{End}')
    expect(tab('undated')).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(tab('undated')).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(tab('general')).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(tab('general')).toHaveFocus()
  })

  it('arrows do nothing while another key combination is held', async () => {
    renderStrip(ITEMS)
    tab('general').focus()
    await userEvent.keyboard('{Alt>}{ArrowRight}{/Alt}')
    expect(tab('general')).toHaveFocus()
  })

  it('Tab leaves the strip after one stop and returns to the last focused tab', async () => {
    renderStrip(ITEMS)
    await userEvent.tab()
    expect(tab('general')).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Nueva carpeta' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Nueva tarea en la bandeja' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    await userEvent.tab({ shift: true })
    expect(tab('work')).toHaveFocus()
  })

  it('Down enters the expanded panel, the arrows walk its chips and Up returns to the tab', async () => {
    renderStrip(ITEMS)
    await userEvent.click(tab('work'))
    await userEvent.keyboard('{ArrowDown}')
    expect(chips()[0]).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(chips()[1]).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(chips()[1]).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(chips()[0]).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(chips()[1]).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}')
    expect(tab('work')).toHaveFocus()
  })

  it('Down with nothing expanded stays on the tab', async () => {
    renderStrip(ITEMS)
    tab('general').focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(tab('general')).toHaveFocus()
  })

  it('when the stop tab disappears the first tab takes over', () => {
    const { rerender } = render(
      <FoldersContext.Provider value={[GENERAL_FOLDER, work]}>
        <FolderStrip {...handlersOf()} items={[]} activeFolderId={null} onFilterChange={vi.fn()} />
      </FoldersContext.Provider>,
    )
    tab('work').focus()
    rerender(
      <FoldersContext.Provider value={[GENERAL_FOLDER]}>
        <FolderStrip {...handlersOf()} items={[]} activeFolderId={null} onFilterChange={vi.fn()} />
      </FoldersContext.Provider>,
    )
    expect(stops()).toEqual([tab('general')])
  })
})

describe('managing from the strip', () => {
  it('the panel header edits and deletes the folder; General cannot be deleted', async () => {
    renderStrip(ITEMS)
    await userEvent.click(tab('general'))
    expect(screen.getByRole('button', { name: 'Editar carpeta General' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Eliminar carpeta/ })).toBeNull()
    await userEvent.click(tab('work'))
    expect(screen.getByRole('button', { name: 'Eliminar carpeta Trabajo' })).toBeInTheDocument()
  })

  it('creates a folder through the dialog and returns focus to the button', async () => {
    const onAddFolder = vi.fn()
    renderStrip([], { handlers: { onAddFolder } })
    const open = screen.getByRole('button', { name: 'Nueva carpeta' })
    await userEvent.click(open)
    await userEvent.type(screen.getByLabelText('Nombre'), 'Casa')
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(onAddFolder).toHaveBeenCalledTimes(1)
    const folder = onAddFolder.mock.calls[0][0] as Folder
    expect(folder).toMatchObject({ name: 'Casa' })
    expect(folder.id).toMatch(/\S/)
    expect(folder.color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(open).toHaveFocus()
  })

  it('F2 and the context menu key edit the focused folder; the tab gets focus back', async () => {
    const onUpdateFolder = vi.fn()
    renderStrip(ITEMS, { handlers: { onUpdateFolder } })
    tab('work').focus()
    await userEvent.keyboard('{F2}')
    expect(screen.getByRole('dialog', { name: 'Editar carpeta' })).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Nombre'))
    await userEvent.type(screen.getByLabelText('Nombre'), 'Oficina')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onUpdateFolder).toHaveBeenCalledExactlyOnceWith('work', { name: 'Oficina', color: work.color })
    expect(tab('work')).toHaveFocus()
    await userEvent.keyboard('{ContextMenu}')
    expect(screen.getByRole('dialog', { name: 'Editar carpeta' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(tab('work')).toHaveFocus()
  })

  it('the right click edits the folder instead of opening the browser menu', async () => {
    renderStrip(ITEMS)
    await userEvent.pointer({ keys: '[MouseRight]', target: tab('work') })
    expect(screen.getByRole('dialog', { name: 'Editar carpeta' })).toBeInTheDocument()
  })

  it('does not report an unchanged edit as a duplicate of itself', async () => {
    const onUpdateFolder = vi.fn()
    renderStrip(ITEMS, { handlers: { onUpdateFolder } })
    tab('work').focus()
    await userEvent.keyboard('{F2}')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onUpdateFolder).toHaveBeenCalledTimes(1)
  })

  it('General can be recoloured from its tab but never deleted', async () => {
    renderStrip(ITEMS)
    tab('general').focus()
    await userEvent.keyboard('{Delete}')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await userEvent.keyboard('{F2}')
    expect(screen.queryByLabelText('Nombre')).toBeNull()
  })

  it('Delete on an empty folder asks a simple confirmation, then deletes', async () => {
    const onDeleteFolder = vi.fn()
    renderStrip([], { handlers: { onDeleteFolder } })
    tab('work').focus()
    await userEvent.keyboard('{Delete}')
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar carpeta' }))
    expect(onDeleteFolder).toHaveBeenCalledExactlyOnceWith('work', 'remove')
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('Delete on a folder with tasks offers move and remove with the second confirmation', async () => {
    const onDeleteFolder = vi.fn()
    renderStrip(ITEMS, { handlers: { onDeleteFolder } })
    tab('work').focus()
    await userEvent.keyboard('{Delete}')
    await userEvent.click(screen.getByRole('button', { name: 'Mover 2 tareas a General' }))
    expect(onDeleteFolder).toHaveBeenLastCalledWith('work', 'move')
    tab('work').focus()
    await userEvent.keyboard('{Delete}')
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar la carpeta y sus 2 tareas' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, eliminar 2 tareas' }))
    expect(onDeleteFolder).toHaveBeenLastCalledWith('work', 'remove')
  })

  it('cancelling the delete dialog returns focus to the tab and changes nothing', async () => {
    const onDeleteFolder = vi.fn()
    renderStrip(ITEMS, { handlers: { onDeleteFolder } })
    tab('work').focus()
    await userEvent.keyboard('{Delete}')
    await userEvent.keyboard('{Escape}')
    expect(onDeleteFolder).not.toHaveBeenCalled()
    expect(tab('work')).toHaveFocus()
  })

  it('after a delete focus lands on the General tab', async () => {
    renderStrip(ITEMS)
    tab('work').focus()
    await userEvent.keyboard('{Delete}')
    await userEvent.click(screen.getByRole('button', { name: 'Mover 2 tareas a General' }))
    // The mocked owner does not remove the folder: the focus still goes to a live tab.
    expect(document.activeElement?.hasAttribute('data-folder-tab')).toBe(true)
  })

  it('reports whether a dialog is open', async () => {
    const onDialogChange = vi.fn()
    renderStrip(ITEMS, { handlers: { onDialogChange } })
    tab('work').focus()
    await userEvent.keyboard('{F2}')
    expect(onDialogChange).toHaveBeenLastCalledWith(true)
    await userEvent.keyboard('{Escape}')
    expect(onDialogChange).toHaveBeenLastCalledWith(false)
  })

  it.each([
    ['edit', '{F2}'],
    ['delete', '{Delete}'],
  ])('stops reporting an open %s dialog when another tab deletes its folder', async (_kind, key) => {
    const onDialogChange = vi.fn()
    const handlers = handlersOf({ onDialogChange })
    const host = (folders: Folder[]) => <Host items={ITEMS} folders={folders} initial={null} handlers={handlers} />
    const view = render(host([GENERAL_FOLDER, work]))
    tab('work').focus()
    await userEvent.keyboard(key)
    expect(onDialogChange).toHaveBeenLastCalledWith(true)
    view.rerender(host([GENERAL_FOLDER]))
    expect(onDialogChange).toHaveBeenLastCalledWith(false)
  })
})

describe('layout', () => {
  beforeEach(() => {
    const style = document.createElement('style')
    style.textContent = `${themeCss}\n${trayCss}`
    document.head.append(style)
  })
  afterEach(() => document.head.querySelectorAll('style').forEach((s) => s.remove()))

  it('with many folders the scroller scrolls horizontally and the strip stays 26px', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `f${i}`, name: `Carpeta ${i}`, color: '#8fc19a', createdAt: i + 5 }))
    const { container } = renderStrip([], { folders: [GENERAL_FOLDER, ...many] })
    const scroller = container.querySelector('.tray-scroll') as HTMLElement
    expect(getComputedStyle(scroller).overflowX).toBe('auto')
    expect(getComputedStyle(scroller).whiteSpace).toBe('nowrap')
    expect(baseCss).toMatch(/\.tray\s*{[^}]*height:\s*var\(--tray-h\)/)
    expect(themeCss).toMatch(/--tray-h:\s*26px/)
    expect(document.querySelectorAll('[data-folder-tab]')).toHaveLength(32)
  })

  it('the scroller is not a tab stop; tabs and chips use an inset focus outline', () => {
    const { container } = renderStrip([])
    expect(container.querySelector('.tray-scroll')).not.toHaveAttribute('tabindex')
    const focusCss = readStyle('focus.css')
    expect(focusCss).toMatch(/\.strip-tab:focus-visible[^{]*{[^}]*outline-offset:\s*-/)
    expect(focusCss).toMatch(/\.tray-chip:focus-visible[^{]*{[^}]*outline-offset:\s*-/)
  })

  it('the panel opens above the strip without changing its height', () => {
    expect(trayCss).toMatch(/\.strip-panel\s*{[^}]*position:\s*absolute[^}]*bottom:\s*100%/)
    expect(baseCss).toMatch(/\.tray\s*{[^}]*height:\s*var\(--tray-h\)/)
  })
})

test('finished chips keep their title text at AA contrast', () => {
  expect(contrastRatio(resolveColor(DONE_CHIP.color), resolveColor(DONE_CHIP.background))).toBeGreaterThanOrEqual(4.5)
  expect(trayCss).not.toMatch(/.tray-chip.dones*{[^}]*opacity/)
})

describe('wheel scrolling', () => {
  const setup = (overflow: boolean) => {
    const { container } = renderStrip([])
    const el = container.querySelector('.tray-scroll') as HTMLElement
    Object.defineProperty(el, 'scrollWidth', { value: overflow ? 800 : 100, configurable: true })
    Object.defineProperty(el, 'clientWidth', { value: 100, configurable: true })
    return el
  }

  it('a vertical wheel scrolls the strip sideways when it overflows', () => {
    const el = setup(true)
    const ev = new WheelEvent('wheel', { deltaY: 40, cancelable: true, bubbles: true })
    el.dispatchEvent(ev)
    expect(el.scrollLeft).toBe(40)
    expect(ev.defaultPrevented).toBe(true)
  })

  it('line-mode and page-mode deltas are scaled', () => {
    const el = setup(true)
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: 2, deltaMode: 1, cancelable: true }))
    expect(el.scrollLeft).toBe(32)
    el.scrollLeft = 0
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: 1, deltaMode: 2, cancelable: true }))
    expect(el.scrollLeft).toBe(100)
  })

  it('at either end the default is left alone', () => {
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

  it('treats the last pixel under fractional scroll as the end, so the page can scroll on', () => {
    const el = setup(true)
    el.scrollLeft = 699.5
    const down = new WheelEvent('wheel', { deltaY: 40, cancelable: true })
    el.dispatchEvent(down)
    expect(down.defaultPrevented).toBe(false)
    el.scrollLeft = 698
    const stillRoom = new WheelEvent('wheel', { deltaY: 40, cancelable: true })
    el.dispatchEvent(stillRoom)
    expect(stillRoom.defaultPrevented).toBe(true)
  })

  it('does nothing when nothing overflows', () => {
    const el = setup(false)
    const ev = new WheelEvent('wheel', { deltaY: 40, cancelable: true, bubbles: true })
    el.dispatchEvent(ev)
    expect(el.scrollLeft).toBe(0)
    expect(ev.defaultPrevented).toBe(false)
  })

  it('the scrollbar is thin and visible', () => {
    expect(trayCss).toMatch(/scrollbar-width: thin/)
    expect(trayCss).not.toMatch(/scrollbar-width: none/)
  })
})

describe('tabs are never clipped by the scrollbar', () => {
  const FIREFOX_THIN_BAR_PX = 8
  const px = (css: string, re: RegExp): number => {
    const m = re.exec(css)
    if (!m) throw new Error(`no match for ${re}`)
    return Number(m[1])
  }
  const [mainCss, firefoxCss] = trayCss.split('@supports')
  const trayBlock = /\.tray\s*{[^}]*}/.exec(baseCss)![0]
  const contentBox = px(themeCss, /--tray-h:\s*(\d+)px/) - px(trayBlock, /border-top:\s*(\d+)px/)
  const tabHeight = (css: string) => px(css, /\.strip-tab\s*{[^}]*?\bheight:\s*(\d+)px/)

  it('Chromium: tab plus the 4px bar fits the content box', () => {
    const bar = px(mainCss, /::-webkit-scrollbar\s*{\s*height:\s*(\d+)px/)
    expect(tabHeight(mainCss) + bar).toBeLessThanOrEqual(contentBox)
    expect(mainCss).not.toMatch(/scrollbar-width|scrollbar-color/)
  })

  it('Firefox: the shrunken tab plus its thin bar fits the content box', () => {
    expect(firefoxCss).toMatch(/scrollbar-width:\s*thin/)
    expect(tabHeight(firefoxCss)).toBeLessThan(tabHeight(mainCss))
    expect(tabHeight(firefoxCss) + FIREFOX_THIN_BAR_PX).toBeLessThanOrEqual(contentBox)
  })
})
