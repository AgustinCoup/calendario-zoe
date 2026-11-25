import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, monthSettled as settledStep, open } from './helpers'

const heading = (page: Page) => page.locator('h1')
const pager = (page: Page) => page.locator('.month-pager')
const monthSettled = settledStep
const status = (page: Page) => page.getByRole('status', { name: 'Mes mostrado' })

test.beforeEach(async ({ page }) => {
  await open(page, [{ id: 'a', title: 'Tarea A', date: '2026-11-24' }])
})

test('one wheel notch advances exactly one month, downward = future, and the grid keeps 42 cells', async ({ page }) => {
  await expect(heading(page)).toContainText('Noviembre')
  const box = (await pager(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, 100)
  await monthSettled(page)
  await expect(heading(page)).toContainText('Diciembre')
  await expect(status(page)).toHaveText('Diciembre de 2026')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  await page.mouse.wheel(0, -100)
  await monthSettled(page)
  await expect(heading(page)).toContainText('Noviembre')
})

test('a long inertial burst is a single step', async ({ page }) => {
  const box = (await pager(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let i = 0; i < 25; i++) await page.mouse.wheel(0, 20)
  await monthSettled(page)
  await expect(heading(page)).toContainText('Diciembre')
})

test('while stepping only one live grid is exposed and the annotation layer is absent', async ({ page }) => {
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await expect(page.locator('.pager-track[data-stepping="true"] .pager-pane')).toHaveCount(2)
  await expect(page.getByRole('grid')).toHaveCount(1)
  await expect(page.locator('.annotation-layer')).toHaveCount(0)
  await monthSettled(page)
  await expect(page.locator('.annotation-layer')).toHaveCount(1)
  await expect(page.locator('.pager-pane')).toHaveCount(1)
})

test('top-bar arrows and PageDown/PageUp step one month; focus keeps the day number', async ({ page }) => {
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await monthSettled(page)
  await expect(heading(page)).toContainText('Diciembre')
  await page.getByRole('button', { name: 'Mes anterior' }).click()
  await monthSettled(page)
  await cell(page, '2026-11-17').focus()
  await page.keyboard.press('PageDown')
  await monthSettled(page)
  await expect(page.locator('[role="gridcell"]:focus')).toHaveAttribute('data-date', '2026-12-17')
  await page.keyboard.press('PageUp')
  await monthSettled(page)
  await expect(page.locator('[role="gridcell"]:focus')).toHaveAttribute('data-date', '2026-11-17')
})

test('the wheel does nothing while a day is expanded', async ({ page }) => {
  await cell(page, '2026-11-24').click()
  await expect(page.locator('.day-panel')).toBeVisible()
  await page.mouse.wheel(0, 100)
  await expect(heading(page)).toContainText('Noviembre')
})

test('the wheel does nothing in annotate mode', async ({ page }) => {
  await page.keyboard.press('a')
  const box = (await pager(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, 100)
  await expect(heading(page)).toContainText('Noviembre')
})

test('a wheel over the folder strip never steps the month', async ({ page }) => {
  const strip = page.getByRole('group', { name: 'Pestañas de carpetas' })
  const box = (await strip.boundingBox())!
  await page.mouse.move(box.x + 10, box.y + box.height / 2)
  await page.mouse.wheel(0, 100)
  await expect(heading(page)).toContainText('Noviembre')
})

test('reduced motion: the step is immediate, with no second month mounted', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await expect(page.locator('.pager-pane')).toHaveCount(1)
  await expect(heading(page)).toContainText('Diciembre')
})
