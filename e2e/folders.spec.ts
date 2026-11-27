import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { STORAGE_KEY, cell, open } from './helpers'

const DRAG_STEPS = 12
const MAX_ARROW_PRESSES = 40
const WORK = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
const HOME = { id: 'home', name: 'Casa', color: '#d9a23c', createdAt: 3 }

const doc = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), STORAGE_KEY)
const itemOf = async (page: Page, id: string) => (await doc(page)).items.find((i: { id: string }) => i.id === id)
const tab = (page: Page, id: string) => page.locator(`[data-folder-tab="${id}"]`)
const announcement = (page: Page) => page.locator('[role="status"][aria-live="assertive"]')

/** A real pointer drag: press, travel in steps (past the activation distance), release. */
async function drag(page: Page, source: Locator, target: Locator) {
  await source.hover()
  const to = (await target.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: DRAG_STEPS })
  await page.mouse.up()
}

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

test('creates a folder, recolours it and moves a task into it by dragging; the date stays', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Mover', date: '2026-11-24' }])
  await page.getByRole('button', { name: 'Nueva carpeta' }).click()
  await page.getByLabel('Nombre').fill('Casa')
  await page.getByRole('radio', { name: 'Verde musgo' }).click()
  await page.getByRole('button', { name: 'Crear' }).click()
  await expect(page.getByRole('button', { name: 'Casa, 0 tareas' })).toBeVisible()
  const created = (await doc(page)).folders.find((f: { name: string }) => f.name === 'Casa')
  expect(created.color).toBe('#4d6e3a')

  // Recolour with the keyboard (F2 on the focused tab).
  await tab(page, created.id).focus()
  await page.keyboard.press('F2')
  await page.getByRole('radio', { name: 'Rojo teja' }).click()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(tab(page, created.id)).toBeFocused()
  await expect(tab(page, created.id)).toHaveCSS('background-color', 'rgb(154, 51, 41)')

  await drag(page, cell(page, '2026-11-24').locator('[data-item-id="t1"]'), tab(page, created.id))
  await expect.poll(async () => (await itemOf(page, 't1')).folderId).toBe(created.id)
  expect((await itemOf(page, 't1')).date).toBe('2026-11-24')
  await expect(page.getByRole('button', { name: 'Casa, 1 tarea' })).toBeVisible()
})

test('filtering recalculates the calendar and Esc, or a second click, clears it', async ({ page }) => {
  await open(
    page,
    [
      { id: 'a', title: 'General uno', date: '2026-11-24' },
      { id: 'b', title: 'Trabajo uno', date: '2026-11-24', folderId: 'work' },
      { id: 'c', title: 'Trabajo dos', date: null, folderId: 'work' },
    ],
    [WORK],
  )
  const today = cell(page, '2026-11-24')
  await expect(today.locator('[data-item-id]')).toHaveCount(2)
  await tab(page, 'work').click()
  await expect(tab(page, 'work')).toHaveAttribute('aria-pressed', 'true')
  await expect(today.locator('[data-item-id]')).toHaveCount(1)
  await expect(today.locator('[data-item-id="b"]')).toBeVisible()
  await expect(today).toHaveAttribute('aria-label', /1 tarea pendiente/)
  // The panel lists the dated and the undated task of the folder.
  await expect(page.locator('.strip-panel [data-tray-id]')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(today.locator('[data-item-id]')).toHaveCount(2)
  await expect(page.locator('.strip-panel')).toHaveCount(0)
  await tab(page, 'work').click()
  await tab(page, 'work').click()
  await expect(today.locator('[data-item-id]')).toHaveCount(2)
})

test('deleting a folder: moving keeps every task, removing needs the second confirmation', async ({ page }) => {
  await open(
    page,
    [
      { id: 'a', title: 'A', date: '2026-11-24' },
      { id: 'b', title: 'B', date: '2026-11-24', folderId: 'work' },
      { id: 'c', title: 'C', date: null, folderId: 'work' },
      { id: 'd', title: 'D', date: '2026-11-25', folderId: 'home' },
      { id: 'e', title: 'E', date: null, folderId: 'home' },
    ],
    [WORK, HOME],
  )
  // Filter on the folder being deleted: the filter must clear with it.
  await tab(page, 'work').click()
  await page.getByRole('button', { name: 'Eliminar carpeta Trabajo' }).click()
  await page.getByRole('button', { name: 'Mover 2 tareas a General' }).click()
  await expect(tab(page, 'work')).toHaveCount(0)
  await expect(tab(page, 'general')).toBeFocused()
  await expect(page.locator('[data-folder-tab][aria-pressed="true"]')).toHaveCount(0)
  expect((await doc(page)).items.map((i: { folderId: string }) => i.folderId).sort()).toEqual(['general', 'general', 'general', 'home', 'home'])
  await expect(cell(page, '2026-11-24').locator('[data-item-id]')).toHaveCount(2)

  await tab(page, 'home').focus()
  await page.keyboard.press('Delete')
  await page.getByRole('button', { name: 'Eliminar la carpeta y sus 2 tareas' }).click()
  expect((await doc(page)).items).toHaveLength(5)
  await page.getByRole('button', { name: 'Sí, eliminar 2 tareas' }).click()
  await expect.poll(async () => (await doc(page)).items.length).toBe(3)
  expect((await doc(page)).folders.map((f: { id: string }) => f.id)).toEqual(['general'])
})

test('General offers no delete action', async ({ page }) => {
  await open(page, [{ id: 'a', title: 'A', date: '2026-11-24' }])
  await tab(page, 'general').click()
  await expect(page.getByRole('button', { name: /Eliminar carpeta/ })).toHaveCount(0)
  await tab(page, 'general').focus()
  await page.keyboard.press('Delete')
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
})

test('keyboard: a chip from the open panel is lifted with M and dropped on another tab', async ({ page }) => {
  await open(page, [{ id: 'a', title: 'Mover', date: '2026-11-24' }], [WORK])
  await tab(page, 'general').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('[data-tray-id="a"]')).toBeFocused()
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowDown', /carpeta|sin fecha/)
  await arrowUntil(page, 'ArrowRight', /la carpeta Trabajo/)
  await page.keyboard.press('Space')
  await expect.poll(async () => (await itemOf(page, 'a')).folderId).toBe('work')
  expect((await itemOf(page, 'a')).date).toBe('2026-11-24')
})

test('dropping a dated chip on "Sin fecha" clears its date', async ({ page }) => {
  await open(page, [{ id: 'a', title: 'Mover', date: '2026-11-24' }])
  await tab(page, 'general').click()
  await drag(page, page.locator('[data-tray-id="a"]'), tab(page, 'undated'))
  await expect.poll(async () => (await itemOf(page, 'a')).date).toBeNull()
})

test('releasing a chip over the open panel changes nothing (dated and undated)', async ({ page }) => {
  await open(
    page,
    [
      { id: 'dated', title: 'Con fecha', date: '2026-11-24', folderId: 'work' },
      { id: 'undated', title: 'Sin fecha', date: null, folderId: 'work' },
    ],
    [WORK],
  )
  await tab(page, 'work').click()
  const panel = page.locator('.strip-panel')
  for (const id of ['dated', 'undated']) {
    const chip = page.locator(`[data-tray-id="${id}"]`)
    await chip.hover()
    const box = (await panel.boundingBox())!
    await page.mouse.down()
    // The empty right-hand part of the panel sits over the grid's bottom row.
    await page.mouse.move(box.x + box.width - 40, box.y + box.height / 2, { steps: DRAG_STEPS })
    await page.mouse.up()
  }
  expect((await itemOf(page, 'dated')).date).toBe('2026-11-24')
  expect((await itemOf(page, 'undated')).date).toBeNull()
})

test('a balloon opened from a panel chip renders above the panel', async ({ page }) => {
  await open(page, [{ id: 'a', title: 'Una', date: null }])
  await tab(page, 'general').click()
  await page.locator('[data-tray-id="a"]').click()
  const popover = page.locator('.popover')
  await expect(popover).toBeVisible()
  const isOnTop = await popover.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
  })
  expect(isOnTop).toBe(true)
})
