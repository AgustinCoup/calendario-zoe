import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { MIGRATION_BACKUP_KEY, NOW, STORAGE_KEY, STORAGE_KEY_V1, cell, open } from './helpers'

const TODAY = '2026-11-24'
const LONG_NOTE = 'Una nota de más de setenta caracteres, escrita para que la celda se extienda hacia sus vecinas.'
const SPAN_CELLS = 3
const EDGE_TOLERANCE_PX = 0.5
const BACKUP_PREFIX = `${STORAGE_KEY}:corrupt-backup`
const CORRUPT = '{"version":1,"items":[{"id":'

const box = async (page: Page, date: string) => (await cell(page, date).boundingBox())!
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)

async function seedRaw(page: Page, raw: string) {
  await page.clock.setFixedTime(NOW)
  await page.addInitScript(([key, value]) => localStorage.getItem(key) === null && localStorage.setItem(key, value), [STORAGE_KEY, raw])
  await page.goto('/')
}

test('N opens the form, and the saved task shows in its day', async ({ page }) => {
  await open(page, [])
  await page.keyboard.press('n')
  await page.getByLabel('Título').fill('Comprar pintura')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(cell(page, TODAY).getByText('Comprar pintura')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('finishing a task strikes it through and Deshacer restores it', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Llamar', date: TODAY }])
  const block = cell(page, TODAY).locator('[data-item-id="t1"]')
  await block.click()
  await page.getByRole('button', { name: 'Dar por cumplida' }).click()
  await expect(block).toHaveClass(/done/)
  await expect.poll(async () => JSON.parse((await stored(page))!).items[0].done).toBe(true)

  await block.click()
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(block).not.toHaveClass(/done/)
  await expect.poll(async () => JSON.parse((await stored(page))!).items[0].done).toBe(false)
})

test('a 71+ character note spreads over empty neighbours and shows in full', async ({ page }) => {
  await open(page, [{ id: 'n1', title: 'Larga', date: '2026-11-10', note: LONG_NOTE }])
  await expect(cell(page, '2026-11-11')).toBeHidden()
  await expect(cell(page, '2026-11-12')).toBeHidden()
  const wide = await box(page, '2026-11-10')
  const single = await box(page, '2026-11-13')
  expect(wide.width).toBeGreaterThan(single.width * (SPAN_CELLS - 0.5))
  const note = cell(page, '2026-11-10').locator('.task-note')
  await expect(note).toBeVisible()
  const clipped = await note.evaluate((el) => el.scrollHeight > el.clientHeight + 1)
  expect(clipped).toBe(false)
})

test('with an occupied neighbour the note does not cover that neighbour', async ({ page }) => {
  await open(page, [
    { id: 'n1', title: 'Larga', date: '2026-11-10', note: LONG_NOTE },
    { id: 'n2', title: 'Vecina', date: '2026-11-11' },
  ])
  await expect(cell(page, '2026-11-11')).toBeVisible()
  const left = await box(page, '2026-11-10')
  const neighbour = await box(page, '2026-11-11')
  expect(left.x + left.width).toBeLessThanOrEqual(neighbour.x + EDGE_TOLERANCE_PX)
  const note = (await cell(page, '2026-11-10').locator('.task-note').boundingBox())!
  expect(note.x + note.width).toBeLessThanOrEqual(neighbour.x + EDGE_TOLERANCE_PX)
  await expect(cell(page, '2026-11-11').getByText('Vecina')).toBeVisible()
})

test('reloading keeps the data', async ({ page }) => {
  await open(page, [])
  await page.keyboard.press('n')
  await page.getByLabel('Título').fill('Persistente')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(cell(page, TODAY).getByText('Persistente')).toBeVisible()
  await page.reload()
  await expect(cell(page, TODAY).getByText('Persistente')).toBeVisible()
})

test('corrupt stored data shows the banner and is neither overwritten nor lost', async ({ page }) => {
  await seedRaw(page, CORRUPT)
  await expect(page.getByRole('alert')).toContainText('dañados')
  // Edits while the banner is up must not touch the stored value.
  await page.keyboard.press('n')
  await page.getByLabel('Título').fill('No se guarda')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(cell(page, TODAY).getByText('No se guarda')).toBeVisible()
  expect(await stored(page)).toBe(CORRUPT)
  const backups = await page.evaluate(
    ([prefix, key]) =>
      Object.keys(localStorage).filter((k) => k.startsWith(prefix) && k !== key).map((k) => localStorage.getItem(k)),
    [BACKUP_PREFIX, STORAGE_KEY],
  )
  expect(backups).toContain(CORRUPT)
})

test('edits a task from its popover and then deletes it with the confirmation', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Llamar', date: TODAY }])
  await cell(page, TODAY).locator('[data-item-id="t1"]').click()
  await page.getByRole('button', { name: 'Editar' }).click()
  await page.getByLabel('Título').fill('Llamar al banco')
  await page.getByRole('button', { name: 'Guardar' }).click()
  const block = cell(page, TODAY).locator('[data-item-id="t1"]')
  await expect(block).toContainText('Llamar al banco')
  await page.reload()
  await expect(cell(page, TODAY).locator('[data-item-id="t1"]')).toContainText('Llamar al banco')

  await cell(page, TODAY).locator('[data-item-id="t1"]').click()
  await page.getByRole('button', { name: 'Borrar' }).click()
  await page.getByRole('button', { name: 'Sí, borrar' }).click()
  await expect(cell(page, TODAY).locator('[data-item-id="t1"]')).toHaveCount(0)
  await page.reload()
  await expect(cell(page, TODAY).locator('[data-item-id="t1"]')).toHaveCount(0)
})

test('a v1 document is migrated to v2 behind a backup and the v1 copy stays', async ({ page }) => {
  const v1 = JSON.stringify({
    version: 1,
    items: [{ id: 'old', title: 'Tarea antigua', date: TODAY, priority: 'high', time: '9:5', done: false, createdAt: 1 }],
  })
  await page.clock.setFixedTime(NOW)
  await page.addInitScript(([key, value]) => localStorage.getItem(key) === null && localStorage.setItem(key, value), [STORAGE_KEY_V1, v1])
  await page.goto('/')
  await expect(cell(page, TODAY).getByText('Tarea antigua')).toBeVisible()
  const doc = JSON.parse((await stored(page))!)
  expect(doc).toMatchObject({ version: 2, items: [{ id: 'old', folderId: 'general', start: '09:05' }] })
  expect(doc.items[0]).not.toHaveProperty('priority')
  expect(await page.evaluate((k) => localStorage.getItem(k), MIGRATION_BACKUP_KEY)).toBe(v1)
  expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY_V1)).toBe(v1)
})

test('the form saves folder, start and duration; the month shows HH:MM and the popover the range', async ({ page }) => {
  await open(page, [], [{ id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 1 }])
  await page.keyboard.press('n')
  await page.getByLabel('Título').fill('Reunión')
  await page.getByRole('dialog').getByLabel('Carpeta').selectOption('work')
  await page.getByLabel('Hora de inicio').fill('09:30')
  await page.getByLabel('Hora de fin').fill('09:32')
  await page.getByRole('button', { name: 'Guardar' }).click()
  // Invalid: the form stays open and the first invalid field has the focus.
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByLabel('Hora de fin')).toBeFocused()
  await expect(page.getByRole('alert')).toContainText('al menos 5 minutos')
  await page.getByLabel('Hora de fin').fill('11:00')
  await page.getByRole('button', { name: 'Guardar' }).click()
  const block = cell(page, TODAY).locator('[data-testid="task-block"]')
  await expect(block).toContainText('09:30Reunión')
  await expect(block).toHaveCSS('background-color', 'rgb(53, 98, 154)')
  await block.click()
  await expect(page.getByTestId('pop-time')).toHaveText('09:30 – 11:00 (1 h 30 min)')
  await expect(page.getByRole('dialog').getByText('Trabajo')).toBeVisible()
  await expect.poll(async () => JSON.parse((await stored(page))!).items[0]).toMatchObject({
    folderId: 'work', start: '09:30', durationMin: 90,
  })
})
