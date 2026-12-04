import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { cell, open, settled } from './helpers'

const SEEDS = [
  { id: 'a', title: 'Sin hora', date: '2026-11-24' },
  { id: 'b', title: 'Reunión', date: '2026-11-24', start: '10:00', durationMin: 60 },
]

const task = (day: Locator) => day.locator('[data-item-id="a"]')

const rightEdge = async (el: Locator) => {
  const box = (await el.boundingBox())!
  return box.x + box.width
}

/** Hovers for real, waits for the 0.2 s transform transition, and checks the right edge stays inside `container` (the task's clipping parent). */
async function expectHoverInside(page: Page, task: Locator, container: Locator) {
  await task.hover()
  await page.waitForFunction(() => !document.getAnimations().some((a) => a instanceof CSSTransition))
  expect(await rightEdge(task)).toBeLessThanOrEqual((await rightEdge(container)) + 0.01)
}

test.beforeEach(async ({ page }) => {
  await open(page, SEEDS)
})

test('a hovered task in a month cell stays inside the cell', async ({ page }) => {
  const day = cell(page, '2026-11-24')
  await expectHoverInside(page, task(day), task(day).locator('..'))
})

test('a hovered all-day task in a week cell stays inside the cell', async ({ page }) => {
  await page.keyboard.press('2')
  await settled(page)
  const day = cell(page, '2026-11-24')
  await expectHoverInside(page, task(day), task(day).locator('..'))
})

test('the day panel item does not shift on hover', async ({ page }) => {
  await cell(page, '2026-11-24').click({ position: { x: 3, y: 3 } })
  const item = page.locator('.day-item').first()
  await item.hover()
  await page.waitForFunction(() => !document.getAnimations().some((a) => a instanceof CSSTransition))
  expect(await item.evaluate((el) => getComputedStyle(el).transform)).toBe('none')
})
