import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, firstRowDate, open, tabTo, weeksSettled } from './helpers'

// helpers.NOW is Tuesday 2026-11-24: the first row is Mon 23 Nov. One step = 7 days.
const SEEDS = [
  { id: 'a', title: 'Reunión', date: '2026-11-24', start: '10:00', durationMin: 60 },
  { id: 'b', title: 'Sin hora', date: '2026-12-02' },
]

const heading = (page: Page) => page.locator('h1')
const rows = (page: Page) => page.locator('.weeks-wrap')
const block = (page: Page, date: string, id: string) => cell(page, date).locator(`[data-item-id="${id}"]`)

/** Wheels with the pointer over the body of a day (its timeline): the normal gesture. */
async function wheelOverWeeks(page: Page, deltaY: number) {
  await overDayBody(page)
  await page.mouse.wheel(0, deltaY)
}

async function overDayBody(page: Page, date?: string) {
  // By default the Thursday of the first visible row, whatever the rows are.
  const day = date ? cell(page, date) : page.locator('[role="gridcell"]').nth(3)
  const box = (await day.locator('.day-timeline').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  return box
}

test.beforeEach(async ({ page }) => {
  await open(page, SEEDS)
  await page.keyboard.press('3')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(14)
})

test('one wheel notch advances exactly one week, downward = future, and the label follows the first row', async ({ page }) => {
  expect(await firstRowDate(page)).toBe('2026-11-23')
  await wheelOverWeeks(page, 100)
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe('2026-11-30')
  await expect(heading(page)).toContainText('Noviembre')
  await wheelOverWeeks(page, 100)
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe('2026-12-07')
  await expect(heading(page)).toContainText('Diciembre')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(14)
  await wheelOverWeeks(page, -100)
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe('2026-11-30')
})

test('a long inertial burst is a single week', async ({ page }) => {
  await overDayBody(page)
  for (let i = 0; i < 25; i++) await page.mouse.wheel(0, 20)
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe('2026-11-30')
})

test('PageDown / PageUp from a focused day step a week and keep the same weekday and row', async ({ page }) => {
  await cell(page, '2026-11-25').focus()
  await page.keyboard.press('PageDown')
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe('2026-11-30')
  await expect(cell(page, '2026-12-02')).toBeFocused()
  await page.keyboard.press('PageUp')
  await weeksSettled(page)
  await expect(cell(page, '2026-11-25')).toBeFocused()
})

test('the top-bar arrows step weeks and the grid stays one Tab stop', async ({ page }) => {
  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe('2026-11-30')
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe('2026-11-23')
  await expect(page.locator('[role="gridcell"][tabindex="0"]')).toHaveCount(1)
  await tabTo(page, page.locator('[role="gridcell"][tabindex="0"]'))
})

test('arrows at the edge of the visible weeks stay put: they never step', async ({ page }) => {
  await cell(page, '2026-12-06').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  expect(await firstRowDate(page)).toBe('2026-11-23')
  await expect(cell(page, '2026-12-06')).toBeFocused()
})

test('going back to the month shows the month of the first visible week', async ({ page }) => {
  await wheelOverWeeks(page, 100)
  await weeksSettled(page)
  await wheelOverWeeks(page, 100)
  await weeksSettled(page)
  await page.keyboard.press('1')
  await expect(heading(page)).toContainText('Diciembre')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
})

test('a view hotkey pressed from a focused day leaves focus on the new grid', async ({ page }) => {
  await cell(page, '2026-11-25').focus()
  await page.keyboard.press('1')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  await expect(page.locator('[role="gridcell"]:focus')).toHaveCount(1)
  await page.keyboard.press('2')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(7)
  await expect(page.locator('[role="gridcell"]:focus')).toHaveCount(1)
})

test('stepping is off under a day panel, a popover, the form and a folder dialog', async ({ page }) => {
  await cell(page, '2026-11-26').click()
  await expect(page.locator('.day-panel')).toBeVisible()
  await page.mouse.wheel(0, 100)
  expect(await firstRowDate(page)).toBe('2026-11-23')
  await page.keyboard.press('Escape')
  await block(page, '2026-11-24', 'a').click()
  await expect(page.getByRole('dialog', { name: 'Reunión' })).toBeVisible()
  await wheelOverWeeks(page, 100)
  expect(await firstRowDate(page)).toBe('2026-11-23')
  await page.keyboard.press('Escape')
  await page.keyboard.press('n')
  await expect(page.getByLabel('Título')).toBeVisible()
  await page.mouse.wheel(0, 100)
  expect(await firstRowDate(page)).toBe('2026-11-23')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Nueva carpeta' }).click()
  await page.mouse.wheel(0, 100)
  expect(await firstRowDate(page)).toBe('2026-11-23')
})

test('stepping is off during a keyboard drag and in the R resize mode', async ({ page }) => {
  await tabTo(page, block(page, '2026-11-24', 'a'))
  await page.keyboard.press('m')
  await expect(page.getByTestId('drag-preview')).toBeVisible()
  await wheelOverWeeks(page, 100)
  await page.keyboard.press('PageDown')
  expect(await firstRowDate(page)).toBe('2026-11-23')
  await page.keyboard.press('Escape')
  await block(page, '2026-11-24', 'a').focus()
  await page.keyboard.press('r')
  await expect(page.getByRole('status').filter({ hasText: 'Duración' })).toBeVisible()
  await wheelOverWeeks(page, 100)
  await page.keyboard.press('PageDown')
  expect(await firstRowDate(page)).toBe('2026-11-23')
  await page.keyboard.press('Escape')
})

test('the wheel over a timeline always steps, and nothing in a day ever scrolls (Shift+wheel included)', async ({ page }) => {
  const scrollable = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.week-cell, .week-cell *')].filter((el) => {
        const style = getComputedStyle(el)
        return /auto|scroll/.test(style.overflowX + style.overflowY) || el.scrollTop > 0 || el.scrollLeft > 0
      }).length,
    )
  expect(await scrollable()).toBe(0)
  await wheelOverWeeks(page, 100)
  await weeksSettled(page)
  expect(await firstRowDate(page)).toBe('2026-11-30')
  await overDayBody(page, '2026-12-03')
  await page.keyboard.down('Shift')
  await page.mouse.wheel(0, 60)
  await page.keyboard.up('Shift')
  await weeksSettled(page)
  expect(await scrollable()).toBe(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('every day shows its whole range: the first task and the range ends are inside the cell, with no scroll', async ({ page }) => {
  const timeline = (await cell(page, '2026-11-24').locator('.day-timeline').boundingBox())!
  const day = (await cell(page, '2026-11-24').boundingBox())!
  expect(timeline.y + timeline.height).toBeLessThanOrEqual(day.y + day.height + 0.5)
  const task = (await block(page, '2026-11-24', 'a').boundingBox())!
  expect(task.y).toBeGreaterThanOrEqual(timeline.y - 0.5)
  expect(task.y + task.height).toBeLessThanOrEqual(timeline.y + timeline.height + 0.5)
  const lines = cell(page, '2026-11-24').locator('.hour-line')
  await expect(lines).toHaveCount(19)
  expect((await lines.first().boundingBox())!.y).toBeCloseTo(timeline.y, 0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('the step does not animate under reduced motion, and the rows still move', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  expect(await rows(page).evaluate((el) => el.getAnimations().length)).toBe(0)
  expect(await firstRowDate(page)).toBe('2026-11-30')
})

test('with animations on the step settles and no grid element is left with a transform', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await weeksSettled(page)
  const transforms = await page.evaluate(() =>
    ['.weeks', '.weeks-grid', '.week-cell', '.day-timeline'].map((s) => getComputedStyle(document.querySelector(s)!).transform),
  )
  expect(transforms.every((t) => t === 'none')).toBe(true)
})
