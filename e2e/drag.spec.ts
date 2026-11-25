import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { STORAGE_KEY, cell, open, tabTo } from './helpers'
const DRAG_STEPS = 12
const LONG_NOTE = 'Una nota bastante larga para que la celda se extienda sobre las vecinas vacías de su fila.'

const storedItem = (page: Page, id: string) =>
  page.evaluate(
    ([key, itemId]) => JSON.parse(localStorage.getItem(key) ?? '{}').items.find((i: { id: string }) => i.id === itemId),
    [STORAGE_KEY, id],
  )

/** A real pointer drag: press, travel in steps (past the activation distance), release. */
async function drag(page: Page, source: Locator, target: Locator, at: { x: number; y: number } = { x: 0.5, y: 0.5 }) {
  // hover() waits until the source really receives pointer events (e.g. the day panel's grow clip is done).
  await source.hover()
  const to = (await target.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(to.x + to.width * at.x, to.y + to.height * at.y, { steps: DRAG_STEPS })
  await page.mouse.up()
}

test('dragging a task from the 24th to the 26th moves it and survives a reload', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24' }])
  await drag(page, cell(page, '2026-11-24').locator('[data-item-id="t1"]'), cell(page, '2026-11-26'))
  await expect(cell(page, '2026-11-26').locator('[data-item-id="t1"]')).toBeVisible()
  await expect(cell(page, '2026-11-24').locator('[data-item-id="t1"]')).toHaveCount(0)
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-26')
  await page.reload()
  await expect(cell(page, '2026-11-26').locator('[data-item-id="t1"]')).toBeVisible()
})

test('a plain click on a task still opens its popover', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24' }])
  await cell(page, '2026-11-24').locator('[data-item-id="t1"]').click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('dragging a task to the tray leaves it undated', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24' }])
  await drag(page, cell(page, '2026-11-24').locator('[data-item-id="t1"]'), page.locator('.tray'))
  await expect(page.locator('[data-tray-id="t1"]')).toBeVisible()
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBeNull()
  await page.reload()
  await expect(page.locator('[data-tray-id="t1"]')).toBeVisible()
})

test('dropping on a spanned cell moves the task to the spanning cell\'s own day', async ({ page }) => {
  await open(page, [
    { id: 'big', title: 'Larga', date: '2026-11-24', note: LONG_NOTE },
    { id: 't1', title: 'Mover', date: '2026-11-20' },
  ])
  // 25 and 26 are hidden behind the 24th, which spans three columns: aim at the 26th's visual area.
  await expect(cell(page, '2026-11-26')).toBeHidden()
  await drag(page, cell(page, '2026-11-20').locator('[data-item-id="t1"]'), cell(page, '2026-11-24'), { x: 0.9, y: 0.5 })
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-24')
  await expect(cell(page, '2026-11-24').locator('[data-item-id="t1"]')).toBeVisible()
})

test('dragging a chip from the tray onto a day dates it', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Pendiente', date: null }])
  await drag(page, page.locator('[data-tray-id="t1"]'), cell(page, '2026-11-27'))
  await expect(cell(page, '2026-11-27').locator('[data-item-id="t1"]')).toBeVisible()
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-27')
})

test('inside the expanded day, dragging to another priority group changes the priority', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', priority: 'medium' }])
  await cell(page, '2026-11-24').click({ position: { x: 4, y: 4 } })
  const panel = page.getByRole('dialog')
  await expect(panel).toBeVisible()
  await drag(page, panel.locator('[data-item-id="t1"]'), panel.locator('.day-group[data-priority="high"]'))
  await expect(panel.locator('.day-group[data-priority="high"] [data-item-id="t1"]')).toBeVisible()
  await expect.poll(async () => (await storedItem(page, 't1')).priority).toBe('high')
  await expect(panel).toBeVisible()
})

test('Escape while dragging cancels without moving anything', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24' }])
  const block = cell(page, '2026-11-24').locator('[data-item-id="t1"]')
  const from = (await block.boundingBox())!
  const to = (await cell(page, '2026-11-26').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: DRAG_STEPS })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(cell(page, '2026-11-24').locator('[data-item-id="t1"]')).toBeVisible()
  expect((await storedItem(page, 't1')).date).toBe('2026-11-24')
})

const MAX_ARROW_PRESSES = 12
const announcement = (page: Page) => page.locator('[role="status"]').last()

/**
 * Presses `key` until the screen-reader live region says the lifted task is over `text`.
 * Each step waits for the live region to change: the lift first says "recogida" and only then reports
 * the starting target, and keys pressed before that (or before the previous move rendered) are lost.
 *
 * The live region alone is not proof that the sensor listens: dnd-kit's KeyboardSensor attaches its keydown
 * listener in a `setTimeout(0)` after the lift, and React can render (and announce "sobre ...") before that timer
 * fires. An arrow dispatched in that gap is lost (seen as 1 flake in ~15: the probe logged the ArrowDown with
 * `defaultPrevented: false` in the same millisecond as the M). A timer queued from the page now runs after the
 * sensor's, so awaiting it makes sure the listener is attached.
 */
async function arrowUntil(page: Page, key: string, text: RegExp) {
  await expect(announcement(page)).toContainText('sobre')
  await page.evaluate(() => new Promise<void>((done) => setTimeout(done, 0)))
  for (let i = 0; i < MAX_ARROW_PRESSES; i++) {
    const before = (await announcement(page).textContent()) ?? ''
    await page.keyboard.press(key)
    await expect(announcement(page)).not.toHaveText(before)
    if (text.test((await announcement(page).textContent()) ?? '')) return
  }
  throw new Error(`never announced ${text} after ${MAX_ARROW_PRESSES} presses of ${key}`)
}

test('Esc during a pointer drag inside the day panel cancels it and keeps the panel open', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', priority: 'medium' }])
  await cell(page, '2026-11-24').click({ position: { x: 4, y: 4 } })
  const panel = page.getByRole('dialog')
  const row = panel.locator('[data-item-id="t1"]')
  await row.hover()
  await page.mouse.down()
  await page.mouse.move(100, 100, { steps: DRAG_STEPS })
  await expect(page.getByTestId('drag-preview')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(panel).toBeVisible()
  expect((await storedItem(page, 't1')).priority).toBe('medium')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
})

test('keyboard: M, arrows and Space move a task to another day and it persists', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24' }])
  // Tab from the page start: today's cell is the grid's tab stop and its tasks follow it.
  await tabTo(page, cell(page, '2026-11-24').locator('[data-item-id="t1"]'))
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowRight', /jueves 26 de noviembre/)
  await page.keyboard.press('Space')
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-26')
  await expect(cell(page, '2026-11-26').locator('[data-item-id="t1"]')).toBeFocused()
  await page.reload()
  await expect(cell(page, '2026-11-26').locator('[data-item-id="t1"]')).toBeVisible()
})

test('keyboard: M, arrows and Space send a task to the tray', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24' }])
  // Tab from the page start: today's cell is the grid's tab stop and its tasks follow it.
  await tabTo(page, cell(page, '2026-11-24').locator('[data-item-id="t1"]'))
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowDown', /pendientes/)
  await page.keyboard.press('Space')
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBeNull()
  await expect(page.locator('[data-tray-id="t1"]')).toBeVisible()
})

test('keyboard: inside the day panel, ArrowDown and Space change the priority', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', priority: 'medium' }])
  await cell(page, '2026-11-24').click({ position: { x: 4, y: 4 } })
  const panel = page.getByRole('dialog')
  const row = panel.locator('[data-item-id="t1"]')
  await expect(row).toBeVisible()
  await row.focus()
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowDown', /prioridad baja/)
  await page.keyboard.press('Space')
  await expect.poll(async () => (await storedItem(page, 't1')).priority).toBe('low')
  await expect(panel).toBeVisible()
})
