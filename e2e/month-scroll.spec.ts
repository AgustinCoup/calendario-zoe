import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { STORAGE_KEY, cell, followed, monthSettled as settledStep, open, watchFollow } from './helpers'

const heading = (page: Page) => page.locator('h1')
const pager = (page: Page) => page.locator('.month-pager')
const monthSettled = settledStep
const status = (page: Page) => page.getByRole('status', { name: 'Mes mostrado' })

test.beforeEach(async ({ page }) => {
  await open(page, [
    { id: 'a', title: 'Tarea A', date: '2026-11-24' },
    // Also shown by the November grid (30 Nov - 6 Dec rows): mounted twice while stepping.
    { id: 'b', title: 'Tarea B', date: '2026-12-02' },
  ])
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

/** Highest scrollTop the clipped pager reaches while the step runs (it must stay 0: the track slides by transform only). */
async function maxPagerScroll(page: Page, trigger: () => Promise<void>) {
  await page.evaluate(() => {
    const el = document.querySelector('.month-pager')!
    const w = window as unknown as { __maxScroll: number; __recording: boolean }
    w.__maxScroll = 0
    w.__recording = true
    const tick = () => {
      w.__maxScroll = Math.max(w.__maxScroll, el.scrollTop)
      if (w.__recording) requestAnimationFrame(tick)
    }
    tick()
  })
  await trigger()
  await expect(page.locator('.pager-track[data-stepping="true"]')).toHaveCount(1)
  await monthSettled(page)
  return page.evaluate(() => {
    const w = window as unknown as { __maxScroll: number; __recording: boolean }
    w.__recording = false
    return w.__maxScroll
  })
}

test('focusing the new cell during a PageDown step never scrolls the clipped pager', async ({ page }) => {
  await cell(page, '2026-11-17').focus()
  expect(await maxPagerScroll(page, () => page.keyboard.press('PageDown'))).toBe(0)
})

test('a wheel step with the grid focused never scrolls the clipped pager', async ({ page }) => {
  await cell(page, '2026-11-17').focus()
  const box = (await pager(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  expect(await maxPagerScroll(page, () => page.mouse.wheel(0, 100))).toBe(0)
  await expect(page.locator('[role="gridcell"]:focus')).toHaveAttribute('data-date', '2026-12-17')
})

test('after a step a task can be dragged to another day of the new month and it lands there', async ({ page }) => {
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await monthSettled(page)
  const task = cell(page, '2026-12-02').locator('[data-item-id="b"]')
  await expect(task).toHaveCount(1)
  await task.hover()
  const to = (await cell(page, '2026-12-12').boundingBox())!
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
  await page.mouse.up()
  await expect(cell(page, '2026-12-12').locator('[data-item-id="b"]')).toBeVisible()
  await expect(cell(page, '2026-12-02').locator('[data-item-id="b"]')).toHaveCount(0)
  await expect
    .poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').items.find((i: { id: string }) => i.id === 'b').date, STORAGE_KEY))
    .toBe('2026-12-12')
})

/** A precision-touchpad swipe over the month: fractional pixel deltas (never mistaken for a mouse notch). */
async function trackpadSwipe(page: Page, totalPx: number, perEventPx = 6.5) {
  const box = (await pager(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let moved = 0; moved < Math.abs(totalPx); moved += perEventPx) await page.mouse.wheel(0, Math.sign(totalPx) * perEventPx)
}

test('a trackpad swipe moves the month with it and steps exactly one month when it ends', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const paneHeight = await pager(page).evaluate((el) => el.clientHeight)
  await watchFollow(page, '.month-pager')
  await trackpadSwipe(page, -paneHeight * 0.4)
  // Up to the step the month follows the fingers, the previous one revealed above; the annotation layer is gone.
  await expect(page.locator('.annotation-layer')).toHaveCount(0)
  await monthSettled(page)
  expect(await followed(page)).toBe(true)
  await expect(heading(page)).toContainText('Octubre')
  await expect(page.locator('.pager-pane')).toHaveCount(1)
  await expect(page.locator('.annotation-layer')).toHaveCount(1)
})

test('a short trackpad swipe springs back to the same month', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await watchFollow(page, '.month-pager')
  await trackpadSwipe(page, 39)
  await monthSettled(page)
  expect(await followed(page)).toBe(true)
  await expect(heading(page)).toContainText('Noviembre')
  await expect(page.locator('.pager-pane')).toHaveCount(1)
  expect(await page.locator('.pager-track').evaluate((el) => getComputedStyle(el).transform)).toBe('none')
})
