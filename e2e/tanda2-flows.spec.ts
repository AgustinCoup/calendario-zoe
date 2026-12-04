import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { endTimeOf } from '../src/domain/duration'
import { STORAGE_KEY, cell, firstRowDate, monthSettled, open, settled, weeksSettled } from './helpers'

// helpers.NOW is Tuesday 2026-11-24 (week of Mon 23 Nov); 1-week view = 06:00-24:00 over 18 hours.
const TODAY = '2026-11-24'
const DRAG_STEPS = 12
const RANGE_START_MIN = 360
const RANGE_MINUTES = 1080
const NOTE_KEY = 'calendario-zoe:notes:v1:2026-11'

const doc = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), STORAGE_KEY)
const taskNamed = async (page: Page, title: string) => (await doc(page)).items.find((i: { title: string }) => i.title === title)
const switcher = (page: Page, name: string) => page.getByRole('group', { name: 'Vista' }).getByRole('button', { name, exact: true })
const heading = (page: Page) => page.locator('h1')

async function createTask(page: Page, title: string, folder: string, start: string, duration: string, date = TODAY) {
  await page.getByRole('button', { name: 'Nueva tarea', exact: true }).click()
  await page.getByLabel('Título').fill(title)
  await page.getByRole('dialog').getByLabel('Carpeta').selectOption({ label: folder })
  await page.getByRole('dialog').getByLabel('Fecha').fill(date)
  await page.getByLabel('Hora de inicio').fill(start)
  await page.getByLabel('Hora de fin').fill(endTimeOf(start, Number(duration)))
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('journey: folder, timed tasks, post-it, weeks, drag across hours, stepping, annotations, drag and burn after the step, month, reload', async ({ page }) => {
  await open(page, [])
  // A December note, high in its band: it must follow its week row when the rows step.
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ version: 1, strokes: [], postits: [{ id: 'dic', x: 0.1, y: 0.02, w: 0.2, h: 0.04, text: 'Diciembre', color: 'amber' }] })), 'calendario-zoe:notes:v1:2026-12')
  await page.reload()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)

  // A folder with its own colour, and two tasks with hours in it.
  await page.getByRole('button', { name: 'Nueva carpeta' }).click()
  await page.getByLabel('Nombre').fill('Casa')
  await page.getByRole('radio', { name: 'Verde musgo' }).click()
  await page.getByRole('button', { name: 'Crear' }).click()
  await expect(page.getByRole('button', { name: 'Casa, 0 tareas' })).toBeVisible()
  await createTask(page, 'Pintar', 'Casa', '10:00', '60')
  await createTask(page, 'Cocinar', 'Casa', '18:00', '45', '2026-12-02')
  await expect(page.getByRole('button', { name: 'Casa, 2 tareas' })).toBeVisible()

  // A post-it: written in annotate mode, read-only outside it.
  await page.keyboard.press('a')
  await page.getByRole('button', { name: 'Nuevo post-it' }).click()
  await page.keyboard.type('Recordar la pintura')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Modo anotar' })).toHaveAttribute('aria-pressed', 'false')
  const note = page.getByRole('textbox', { name: /Texto del post-it/ })
  await expect(note).toHaveValue('Recordar la pintura')
  await expect(note).toHaveAttribute('readonly', '')

  // Weeks: the folder colour paints the day, the task sits on its hour.
  await page.keyboard.press('3') // two weeks: 23-29 Nov and 30 Nov - 6 Dec
  await settled(page)
  await expect(cell(page, TODAY).locator('[data-item-id]')).toHaveCount(1)
  const block = cell(page, TODAY).locator('[data-item-id]').first()

  // Drag across days and hours: Wednesday 25 at 12:00 (mid-height, clear of the auto-scroll edges).
  await block.hover()
  const from = (await block.boundingBox())!
  const to = (await cell(page, '2026-11-25').boundingBox())!
  const timeline = (await cell(page, '2026-11-25').locator('.day-timeline').boundingBox())!
  const topY = timeline.y + (((12 * 60) - RANGE_START_MIN) / RANGE_MINUTES) * timeline.height
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, topY + from.height / 2, { steps: DRAG_STEPS })
  await page.mouse.up()
  await expect.poll(async () => (await taskNamed(page, 'Pintar')).date).toBe('2026-11-25')
  expect((await taskNamed(page, 'Pintar')).start).toBe('12:00')

  // Step to the week of Cocinar (Mon 30 Nov): one wheel gesture = one week, the label follows, the colours stay.
  const decNote = page.locator('.week-band[data-month="2026-12"]')
  await expect(decNote).toHaveCount(1) // the 2-week view already shows 1-6 Dec, in its second row
  const noteBefore = (await decNote.boundingBox())!.y
  const body = (await cell(page, '2026-11-26').locator('.week-scroll').boundingBox())!
  await page.mouse.move(body.x + body.width / 2, body.y + body.height / 2)
  await page.mouse.wheel(0, 100)
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe('2026-11-30')
  const cocinar = cell(page, '2026-12-02').locator('[data-item-id]')
  await expect(cocinar).toHaveCount(1)
  // The annotation band followed its row: it is now the first row, higher than before the step.
  await expect(decNote).toHaveCount(1)
  expect((await decNote.boundingBox())!.y).toBeLessThan(noteBefore)
  expect(await cell(page, '2026-12-02').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--bgc'))).not.toBe('')

  // Filter by folder keeps working after the step.
  await page.getByRole('button', { name: /^General, / }).click()
  await expect(cocinar).toHaveCount(0)
  await page.getByRole('button', { name: /^General, / }).click()
  await expect(cocinar).toHaveCount(1)

  // Drag after the step: Cocinar to Thursday 3 Dec at 09:00 (the timeline opens on its first task, so aim by the clock).
  const target = cell(page, '2026-12-03').locator('.day-timeline')
  await cocinar.hover()
  const grabbed = (await cocinar.boundingBox())!
  const dest = (await target.boundingBox())!
  const destY = dest.y + (((9 * 60) - RANGE_START_MIN) / RANGE_MINUTES) * dest.height
  await page.mouse.down()
  await page.mouse.move(dest.x + dest.width / 2, destY + grabbed.height / 2, { steps: DRAG_STEPS })
  await page.mouse.up()
  await expect.poll(async () => (await taskNamed(page, 'Cocinar')).date).toBe('2026-12-03')
  expect((await taskNamed(page, 'Cocinar')).start).toBe('09:00')
  // Burn in the weeks view: deleting a block deletes at once and a ghost burns.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  // dnd-kit swallows any click for 50 ms after a drop (its own release click): a click that lands inside that window
  // opens nothing, so the click is retried until the popover is up (a person cannot click that fast).
  const dropped = cell(page, '2026-12-03').locator('[data-testid="task-block"]')
  await expect(async () => {
    await dropped.click({ timeout: 1000 })
    await expect(page.getByRole('button', { name: 'Borrar' })).toBeVisible({ timeout: 500 })
  }).toPass()
  await page.getByRole('button', { name: 'Borrar' }).click()
  await page.getByRole('button', { name: 'Sí, borrar' }).click()
  expect(await taskNamed(page, 'Cocinar')).toBeUndefined()
  await expect(page.getByTestId('burn-ghost')).toHaveCount(1)
  await expect(page.getByTestId('burn-ghost')).toHaveCount(0, { timeout: 5000 })

  // Back to the month of the first visible week (December starts on Tuesday: 30 Nov is a December-grid day).
  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await weeksSettled(page)
  await switcher(page, 'Mes').click()
  await expect(heading(page)).toContainText('Diciembre')
  await monthSettled(page)

  // Reload: the data, the view and the post-it survive.
  await page.reload()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  expect((await taskNamed(page, 'Pintar')).start).toBe('12:00')
  expect(await taskNamed(page, 'Cocinar')).toBeUndefined()
  expect(await page.evaluate((key) => localStorage.getItem(key), NOTE_KEY)).toContain('Recordar la pintura')
})
