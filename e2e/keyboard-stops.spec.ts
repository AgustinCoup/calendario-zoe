import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, open, tabTo } from './helpers'
import type { Seed } from './helpers'

const TODAY = '2026-11-24'
const MAX_TABS = 30
const BUSY: Seed[] = [
  ...Array.from({ length: 6 }, (_, i) => ({ id: `d${i}`, title: `Tarea ${i}`, date: TODAY })),
  { id: 'o', title: 'Otro día', date: '2026-11-25' },
  { id: 'p1', title: 'Pendiente uno', date: null },
  { id: 'p2', title: 'Pendiente dos', date: null },
  { id: 'p3', title: 'Pendiente tres', date: null },
]

const describeFocus = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el) return 'none'
    if (el.getAttribute('role') === 'gridcell') return 'cell'
    if (el.matches('.task')) return `task@${el.closest('[role="gridcell"]')?.getAttribute('data-date')}`
    if (el.matches('.more')) return 'more'
    if (el.matches('.strip-tab')) return 'tab'
    if (el.matches('.strip-add')) return 'addfolder'
    if (el.matches('.tray-chip')) return 'chip'
    if (el.matches('.tray-create')) return 'create'
    return el.tagName.toLowerCase()
  })

/** The focus order of one full Tab cycle: from the first time focus leaves the page (body) to the next. */
async function tabCycle(page: Page): Promise<string[]> {
  const cycle: string[] = []
  let started = false
  for (let i = 0; i < MAX_TABS * 2; i++) {
    await page.keyboard.press('Tab')
    const kind = await describeFocus(page)
    if (kind === 'body') {
      if (started) return cycle
      started = true
    } else if (started) cycle.push(kind)
  }
  throw new Error(`Tab never completed a cycle: ${cycle.join(', ')}`)
}

test('a loaded month is one Tab stop for the grid (plus the tasks of that one cell) and one for the folder tabs', async ({ page }) => {
  await open(page, BUSY)
  const cycle = await tabCycle(page)
  expect(cycle.filter((k) => k === 'cell')).toHaveLength(1)
  expect(cycle.filter((k) => k === 'tab')).toHaveLength(1)
  expect(cycle.filter((k) => k === 'chip')).toHaveLength(0)
  expect(cycle.slice(-2)).toEqual(['addfolder', 'create'])
  // Only the focused cell's tasks (and its "+N más") join the cycle; other days add nothing.
  const tasks = cycle.filter((k) => k.startsWith('task'))
  expect(tasks.length).toBeGreaterThan(0)
  expect(new Set(tasks)).toEqual(new Set([`task@${TODAY}`]))
  expect(cycle.indexOf('cell')).toBeLessThan(cycle.findIndex((k) => k.startsWith('task')))
  expect(cycle.at(-1)).toBe('create')
})

test('post-its add no Tab stops outside annotate mode, and entering annotate mode makes them stops again', async ({ page }) => {
  const notes = JSON.stringify({
    version: 1,
    strokes: [],
    postits: [
      { id: 'p1', x: 0.3, y: 0.3, w: 0.2, h: 0.2, text: 'uno', color: 'amber' },
      { id: 'p2', x: 0.6, y: 0.5, w: 0.2, h: 0.2, text: 'dos', color: 'moss' },
    ],
  })
  await page.addInitScript((value) => localStorage.setItem('calendario-zoe:notes:v1:2026-11', value), notes)
  await open(page, BUSY)
  await expect(page.locator('.postit')).toHaveCount(2)
  const without = await tabCycle(page)
  expect(without.filter((k) => k === 'textarea' || k === 'div')).toEqual([])
  expect(without.filter((k) => k === 'cell')).toHaveLength(1)
  expect(without.at(-1)).toBe('create')
  // Still in the accessibility tree, as read-only text with its name.
  await expect(page.getByRole('group', { name: 'Post-it 2 de 2' })).toHaveCount(1)
  await expect(page.getByRole('textbox', { name: 'Texto del post-it 1 de 2' })).toHaveAttribute('readonly', '')

  await page.keyboard.press('a')
  await page.getByRole('group', { name: 'Post-it 1 de 2' }).focus()
  await expect(page.getByRole('group', { name: 'Post-it 1 de 2' })).toBeFocused()
})

test('arrows move between panel chips; Enter opens the balloon; Esc returns to the chip', async ({ page }) => {
  await open(page, BUSY)
  for (let i = 0; i < MAX_TABS && (await describeFocus(page)) !== 'tab'; i++) await page.keyboard.press('Tab')
  await page.keyboard.press('End') // "Sin fecha"
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('button', { name: 'Pendiente uno' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Pendiente dos' })).toBeFocused()
  await page.keyboard.press('End')
  await expect(page.getByRole('button', { name: 'Pendiente tres' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.popover')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Pendiente tres' })).toBeFocused()
})

test('from a focused cell: Enter opens the day, Tab reaches its tasks, Enter opens the balloon and M lifts', async ({ page }) => {
  await open(page, BUSY)
  for (let i = 0; i < MAX_TABS && (await describeFocus(page)) !== 'cell'; i++) await page.keyboard.press('Tab')
  await expect(cell(page, TODAY)).toBeFocused()
  await page.keyboard.press('Enter')
  const panel = page.locator('.day-panel')
  await expect(panel).toBeVisible()
  const first = panel.getByTestId('day-item').first()
  for (let i = 0; i < MAX_TABS && !(await first.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab')
  await expect(first).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.popover')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(first).toBeFocused()
  await page.keyboard.press('m')
  await expect(page.getByTestId('drag-preview')).toBeVisible()
  // dnd-kit attaches its key listener in a setTimeout(0) after the lift; a timer queued now runs after it.
  await expect(page.locator('[role="status"]').last()).toContainText('sobre')
  await page.evaluate(() => new Promise<void>((done) => setTimeout(done, 0)))
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('drag-preview')).toHaveCount(0)
  await expect(page.locator('.day-panel')).toBeVisible()
})

test('a keyboard-only user moves a dated task to another day: Tab, M, ArrowRight, Space', async ({ page }) => {
  await open(page, [{ id: 'k1', title: 'Mover', date: TODAY }])
  await tabTo(page, cell(page, TODAY).locator('[data-item-id="k1"]'))
  await page.keyboard.press('m')
  await expect(page.locator('[role="status"]').last()).toContainText('sobre')
  await page.evaluate(() => new Promise<void>((done) => setTimeout(done, 0)))
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[role="status"]').last()).toContainText('miércoles 25 de noviembre')
  await page.keyboard.press('Space')
  await expect(cell(page, '2026-11-25').locator('[data-item-id="k1"]')).toBeFocused()
})
