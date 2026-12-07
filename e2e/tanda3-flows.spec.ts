import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { STORAGE_KEY, cell, firstRowDate, open, settled, weeksSettled } from './helpers'
import { block, dragBlockTo, hoursShown, storedItem, yAt, DRAG_STEPS } from './weekDrag'

// helpers.NOW is Tuesday 2026-11-24 (week of Mon 23 Nov). Spec tanda 3: one pass over the whole batch.
const TODAY = '2026-11-24'
const NEXT_DAY = '2026-11-25'
const THIRD_DAY = '2026-11-26'
const POSTIT_DRAG_PX = { x: 120, y: 60 }
const POSTIT_TOLERANCE = 0.01
const NOTES_KEY = 'calendario-zoe:notes:v1:2026-11'
const PREFS_KEY_PART = 'prefs'

const switcher = (page: Page, name: string) => page.getByRole('group', { name: 'Vista' }).getByRole('button', { name, exact: true })
const fitToggle = (page: Page) => page.getByRole('button', { name: 'Ajustar a tareas' })
const postit = (page: Page) => page.locator('.postit')

async function postitRelative(page: Page) {
  const layer = (await page.locator('.postit-layer').boundingBox())!
  const box = (await postit(page).boundingBox())!
  return { x: (box.x - layer.x) / layer.width, y: (box.y - layer.y) / layer.height }
}

async function dragBy(page: Page, target: Locator, dx: number, dy: number) {
  const box = (await target.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: DRAG_STEPS })
  await page.mouse.up()
}

/** The form's own element overflows neither way (spec §3: no scroll in the form). */
const hasNoScroll = (el: Locator) => el.evaluate((e) => e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth)

test('journey: minutes, precision per view, Fit, post-it, theme and font, week steps, reload', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await open(page, [])

  // A post-it written in annotate mode (Mes), to move later outside it.
  await page.keyboard.press('a')
  await page.getByRole('button', { name: 'Nuevo post-it' }).click()
  await page.keyboard.type('Se mueve solo')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Modo anotar' })).toHaveAttribute('aria-pressed', 'false')

  // A 10:07-10:44 task from the form: minutes, end time, no scroll anywhere in the form.
  await page.getByRole('button', { name: 'Nueva tarea', exact: true }).click()
  const form = page.getByRole('dialog')
  await page.getByLabel('Título').fill('Rara')
  await form.getByLabel('Fecha').fill(TODAY)
  await page.getByLabel('Hora de inicio').fill('10:07')
  await page.getByLabel('Hora de fin').fill('10:44')
  expect(await hasNoScroll(form)).toBe(true)
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(form).toHaveCount(0)
  const created = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).items[0], STORAGE_KEY)
  expect(created).toMatchObject({ title: 'Rara', start: '10:07', durationMin: 37 })
  const id = created.id as string
  const task = (date: string) => block(page, date, id)

  // The post-it moves outside annotate mode (move only) and the move is saved.
  const before = await postitRelative(page)
  await dragBy(page, postit(page), POSTIT_DRAG_PX.x, POSTIT_DRAG_PX.y)
  const layer = (await page.locator('.postit-layer').boundingBox())!
  const after = await postitRelative(page)
  expect(after.x - before.x).toBeCloseTo(POSTIT_DRAG_PX.x / layer.width, 2)
  await expect(page.locator('.day-panel, form')).toHaveCount(0)

  // 1 semana: a drop lands on the 5-minute grid.
  await page.keyboard.press('2')
  await settled(page)
  await dragBlockTo(page, task(TODAY), cell(page, NEXT_DAY), await yAt(page, NEXT_DAY, 11 * 60 + 10))
  await expect.poll(async () => (await storedItem(page, id)).start).toBe('11:10')
  expect((await storedItem(page, id)).date).toBe(NEXT_DAY)
  expect((await storedItem(page, id)).durationMin).toBe(37)

  // 3 semanas: the grid is an hour.
  await page.keyboard.press('4')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(21)
  await settled(page)
  await dragBlockTo(page, task(NEXT_DAY), cell(page, THIRD_DAY), await yAt(page, THIRD_DAY, 14 * 60 + 20))
  await expect.poll(async () => (await storedItem(page, id)).start).toBe('14:00')
  await settled(page)

  // Fit shrinks the range around 14:00-14:37 (a 6-hour window); a drag opens it to the Fixed range and the drop
  // can land outside it.
  expect(await hoursShown(page, THIRD_DAY)).toBe('18')
  await fitToggle(page).click()
  await expect.poll(() => hoursShown(page, THIRD_DAY)).toBe('6')
  await settled(page)
  const source = task(THIRD_DAY)
  await source.hover()
  const box = (await source.boundingBox())!
  const target = (await cell(page, THIRD_DAY).boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 20, { steps: DRAG_STEPS })
  await expect.poll(() => hoursShown(page, THIRD_DAY)).toBe('18')
  await settled(page)
  await page.mouse.move(target.x + target.width / 2, (await yAt(page, THIRD_DAY, 20 * 60)) + box.height / 2, { steps: DRAG_STEPS })
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, id)).start).toBe('20:00')
  await expect.poll(() => hoursShown(page, THIRD_DAY)).toBe('6')

  // Theme and font from the Apariencia panel.
  await page.getByRole('button', { name: 'Apariencia' }).click()
  await page.getByRole('radio', { name: 'Oscuro' }).check()
  await page.getByRole('radio', { name: 'Atkinson Hyperlegible' }).check()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Apariencia' })).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveAttribute('data-font', 'atkinson')

  // Weeks step one at a time with the wheel.
  await settled(page)
  const firstBefore = await firstRowDate(page)
  const body = (await cell(page, THIRD_DAY).locator('.day-timeline').boundingBox())!
  await page.mouse.move(body.x + body.width / 2, body.y + body.height / 2)
  await page.mouse.wheel(0, 100)
  await weeksSettled(page)
  expect(await firstRowDate(page)).not.toBe(firstBefore)
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe(firstBefore)

  // Reload: appearance, hours, view and data persist.
  await page.reload()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(21)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveAttribute('data-font', 'atkinson')
  await expect(fitToggle(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(switcher(page, '3 sem')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => hoursShown(page, THIRD_DAY)).toBe('6')
  expect(await storedItem(page, id)).toMatchObject({ date: THIRD_DAY, start: '20:00', durationMin: 37 })
  expect(await page.evaluate((key) => localStorage.getItem(key), NOTES_KEY)).toContain('Se mueve solo')
  expect(await page.evaluate((part) => Object.keys(localStorage).some((k) => k.includes(part)), PREFS_KEY_PART)).toBe(true)

  // Back in Mes the moved post-it is where it was left.
  await switcher(page, 'Mes').click()
  await settled(page)
  const reloaded = await postitRelative(page)
  expect(Math.abs(reloaded.x - after.x)).toBeLessThan(POSTIT_TOLERANCE)
  expect(Math.abs(reloaded.y - after.y)).toBeLessThan(POSTIT_TOLERANCE)
})
