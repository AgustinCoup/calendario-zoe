import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, open, settled } from './helpers'
import type { Seed } from './helpers'

// helpers.NOW is Tuesday 2026-11-24: its week is Mon 23 - Sun 29.
const SEEDS: Seed[] = [
  { id: 'meet', title: 'Reunión', date: '2026-11-24', start: '10:00', durationMin: 120 },
  { id: 'call', title: 'Llamada', date: '2026-11-24', start: '10:30', durationMin: 60 },
  { id: 'late', title: 'Cena', date: '2026-11-24', start: '23:00', durationMin: 60 },
  { id: 'free', title: 'Todo el día', date: '2026-11-24' },
  { id: 'next', title: 'Semana siguiente', date: '2026-12-01', start: '09:00' },
]

const switcher = (page: Page, name: string) => page.getByRole('group', { name: 'Vista' }).getByRole('button', { name, exact: true })
const weekBlock = (page: Page, title: string) => page.getByTestId('day-timeline').getByRole('button', { name: new RegExp(title) })

test.beforeEach(async ({ page }) => {
  await open(page, SEEDS)
})

test('the switcher shows the first row as the week of today and remembers the view after a reload', async ({ page }) => {
  await switcher(page, '2 sem').click()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(14)
  await expect(page.locator('[role="gridcell"]').first()).toHaveAttribute('data-date', '2026-11-23')
  await expect(switcher(page, '2 sem')).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(14)
})

test('hotkeys 1-4 change the view and are ignored in a text field', async ({ page }) => {
  await page.keyboard.press('4')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(21)
  await page.keyboard.press('2')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(7)
  await page.keyboard.press('1')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  await page.keyboard.press('n')
  await page.getByLabel('Título').fill('3')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
})

test('rows have the same height, blocks follow their time and overlapping ones sit side by side', async ({ page }) => {
  await page.keyboard.press('3')
  await settled(page)
  const heights = await page.evaluate(() =>
    [...document.querySelectorAll('[role="gridcell"]')].map((c) => Math.round(c.getBoundingClientRect().height)),
  )
  expect(new Set(heights).size).toBe(1)
  const meet = await weekBlock(page, 'Reunión').boundingBox()
  const call = await weekBlock(page, 'Llamada').boundingBox()
  expect(meet && call && Math.abs(meet.y - call.y) > 0).toBe(true)
  expect(meet && call && (meet.x + meet.width <= call.x + 1 || call.x + call.width <= meet.x + 1)).toBe(true)
  // 10:00-12:00 is twice as tall as 1 h: height follows the duration.
  const next = await weekBlock(page, 'Semana siguiente').boundingBox()
  expect(next && meet && meet.height / next.height).toBeCloseTo(2, 0)
})

test('the all-day strip holds the untimed task and the cell scrolls inside instead of growing', async ({ page }) => {
  await page.keyboard.press('4')
  await expect(cell(page, '2026-11-24').getByTestId('allday-strip')).toContainText('Todo el día')
  const scroll = cell(page, '2026-11-24').locator('.week-scroll')
  const sizes = await scroll.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }))
  expect(sizes.scroll).toBeGreaterThan(sizes.client)
  await expect(page.locator('body')).not.toContainText('más')
})

test('the full-day toggle reaches 00:00 and is remembered', async ({ page }) => {
  await page.keyboard.press('2')
  const before = (await cell(page, '2026-11-24').locator('.day-timeline').boundingBox())?.height ?? 0
  await page.getByRole('button', { name: /Día completo/ }).click()
  const after = (await cell(page, '2026-11-24').locator('.day-timeline').boundingBox())?.height ?? 0
  expect(after).toBeGreaterThan(before)
  await page.reload()
  await expect(page.getByRole('button', { name: /Día completo/ })).toHaveAttribute('aria-pressed', 'true')
})

test('a block opens the popover, Enter on the cell opens the day, and deleting removes the block', async ({ page }) => {
  await page.keyboard.press('3')
  await weekBlock(page, 'Cena').click()
  await expect(page.getByRole('dialog', { name: 'Cena' })).toBeVisible()
  await page.getByRole('button', { name: 'Borrar' }).click()
  await page.getByRole('button', { name: /Sí|Confirmar|Borrar/ }).last().click()
  await expect(weekBlock(page, 'Cena')).toHaveCount(0)
  await cell(page, '2026-11-24').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.day-panel')).toBeVisible()
})

test('the wheel and PageDown do not move the weeks, and arrows stop at the visible edges', async ({ page }) => {
  await page.keyboard.press('3')
  await page.mouse.move(400, 400)
  await page.mouse.wheel(0, 300)
  await page.waitForTimeout(500)
  await expect(page.locator('[role="gridcell"]').first()).toHaveAttribute('data-date', '2026-11-23')
  await cell(page, '2026-11-24').focus()
  await page.keyboard.press('PageDown')
  await expect(cell(page, '2026-11-24')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(cell(page, '2026-12-01')).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await expect(cell(page, '2026-12-06')).toBeFocused()
})

test('annotating is unavailable in the week views, with an explanation', async ({ page }) => {
  await page.keyboard.press('2')
  const annotate = page.getByRole('button', { name: 'Modo anotar' })
  await expect(annotate).toBeDisabled()
  await expect(annotate).toHaveAttribute('title', /vista Mes/)
  await page.keyboard.press('a')
  await expect(page.getByRole('toolbar')).toHaveCount(0)
})

test('back to the month, the view is anchored on the month of the first row', async ({ page }) => {
  await page.keyboard.press('3')
  await page.keyboard.press('1')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  await expect(page.locator('h1')).toContainText('Noviembre')
})

test('a 320x480 phone does not overflow in a week view and every switcher button is 24px or more', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await page.keyboard.press('3')
  const overflow = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    bar: [...document.querySelectorAll('.topbar > *')].map((el) => Math.round(el.getBoundingClientRect().right)),
  }))
  expect(overflow.page).toBeLessThanOrEqual(0)
  expect(Math.max(...overflow.bar)).toBeLessThanOrEqual(320)
  await expect(page.locator('h1')).toBeHidden()
  for (const button of await page.getByRole('group', { name: 'Vista' }).getByRole('button').all()) {
    const box = await button.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(24)
    expect(box?.height).toBeGreaterThanOrEqual(24)
  }
})
