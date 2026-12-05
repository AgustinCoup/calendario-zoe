import { expect, test } from '@playwright/test'
import { cell, tabTo } from './helpers'
import { DRAG_STEPS, HOUR_PX, announcement, arrowUntil, block, dragBlockTo, hoursShown, openWeek, storedItem, yAt } from './weekDrag'

// Spec tanda 3 §6.5-6.6: per-view drag precision on the clock grid, off-grid data left alone, Fixed / Fit hours.

test('in one week a drop lands on the 5-minute grid', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00' }])
  await dragBlockTo(page, block(page, '2026-11-24', 't1'), cell(page, '2026-11-25'), await yAt(page, '2026-11-25', 11 * 60 + 10))
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-25')
  expect((await storedItem(page, 't1')).start).toBe('11:10')
})

test('in three weeks a drop lands on a whole hour', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00' }], '4')
  await dragBlockTo(page, block(page, '2026-11-24', 't1'), cell(page, '2026-11-25'), await yAt(page, '2026-11-25', 11 * 60 + 20))
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-25')
  expect((await storedItem(page, 't1')).start).toBe('11:00')
})

test('in three weeks an off-grid 10:07 task stretched an hour ends at 12:00, never 12:07, and reloads', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Rara', date: '2026-11-24', start: '10:07', durationMin: 60 }], '4')
  const handle = block(page, '2026-11-24', 't1').locator('.resize-handle')
  await handle.hover()
  const box = (await handle.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + HOUR_PX, { steps: DRAG_STEPS })
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 't1')).durationMin).toBe(113)
  await page.reload()
  await expect(block(page, '2026-11-24', 't1')).toBeVisible()
  await expect(page.locator('.storage-banner')).toHaveCount(0)
})

test('keyboard: in three weeks an arrow moves an hour', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00' }], '4')
  await tabTo(page, block(page, '2026-11-24', 't1'))
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowDown', /martes 24 de noviembre, 11:00/)
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await storedItem(page, 't1')).start).toBe('11:00')
})

test('a stored 10:07 / 37 min task is untouched by opening, clicking, and starting and cancelling drags and resizes', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Rara', date: '2026-11-24', start: '10:07', durationMin: 37 }])
  const target = block(page, '2026-11-24', 't1')
  await target.click()
  await expect(page.getByRole('dialog', { name: 'Rara' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // A pointer drag that starts and is cancelled.
  await target.hover()
  await page.mouse.down()
  const box = (await target.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + 60, { steps: DRAG_STEPS })
  await expect(page.getByTestId('drag-preview')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  // A keyboard lift that is cancelled, and R accepted without an arrow.
  await target.focus()
  await page.keyboard.press('m')
  await expect(announcement(page)).toContainText('martes 24 de noviembre, 10:07')
  await page.keyboard.press('Escape')
  await expect(announcement(page)).toContainText('cancelado')
  await target.focus()
  await page.keyboard.press('r')
  await expect(page.getByRole('status').filter({ hasText: 'Duración 37 min' })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.reload()
  await expect(block(page, '2026-11-24', 't1')).toBeVisible()
  expect(await storedItem(page, 't1')).toMatchObject({ start: '10:07', durationMin: 37 })
})

test('in Fit a pointer drag opens the hours to the preset, Escape restores the fitted range', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00', durationMin: 60 }])
  await page.getByRole('button', { name: 'Ajustar a tareas' }).click()
  // 10:00-11:00 fits 07:00-13:00: six hours.
  await expect.poll(() => hoursShown(page, '2026-11-26')).toBe('6')
  const source = block(page, '2026-11-24', 't1')
  await source.hover()
  const box = (await source.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 20, { steps: DRAG_STEPS })
  await expect.poll(() => hoursShown(page, '2026-11-26')).toBe('18')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect.poll(() => hoursShown(page, '2026-11-26')).toBe('6')
  expect(await storedItem(page, 't1')).toMatchObject({ date: '2026-11-24', start: '10:00' })
})

test('in Fit a drop can land outside the fitted hours (15:00), then the range fits the task again', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00', durationMin: 60 }])
  await page.getByRole('button', { name: 'Ajustar a tareas' }).click()
  await expect.poll(() => hoursShown(page, '2026-11-26')).toBe('6')
  const source = block(page, '2026-11-24', 't1')
  await source.hover()
  const box = (await source.boundingBox())!
  const target = (await cell(page, '2026-11-26').boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 20, { steps: DRAG_STEPS })
  // Opened to 06:00-24:00: aim with the widened timeline.
  await expect.poll(() => hoursShown(page, '2026-11-26')).toBe('18')
  await page.mouse.move(target.x + target.width / 2, (await yAt(page, '2026-11-26', 15 * 60)) + box.height / 2, { steps: DRAG_STEPS })
  await expect(page.getByTestId('drag-preview')).toContainText('jueves 26 de noviembre, 15:00')
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 't1')).start).toBe('15:00')
  expect((await storedItem(page, 't1')).date).toBe('2026-11-26')
  // 15:00-16:00 fits 12:00-18:00.
  await expect.poll(() => hoursShown(page, '2026-11-26')).toBe('6')
})

test('in Fit a keyboard lift opens the hours and Escape restores them', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00', durationMin: 60 }])
  await page.getByRole('button', { name: 'Ajustar a tareas' }).click()
  await expect.poll(() => hoursShown(page, '2026-11-24')).toBe('6')
  await tabTo(page, block(page, '2026-11-24', 't1'))
  await page.keyboard.press('m')
  await expect.poll(() => hoursShown(page, '2026-11-24')).toBe('18')
  await arrowUntil(page, 'Shift+ArrowDown', /martes 24 de noviembre, 11:00/)
  await page.keyboard.press('Escape')
  await expect(announcement(page)).toContainText('cancelado')
  await expect.poll(() => hoursShown(page, '2026-11-24')).toBe('6')
})

test('in Fit stretching a block past the fitted end opens the hours, saves the full length, then fits again', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Estirar', date: '2026-11-24', start: '10:00', durationMin: 60 }])
  await page.getByRole('button', { name: 'Ajustar a tareas' }).click()
  // 10:00-11:00 fits 07:00-13:00: the end of a 15:00 stretch would be cut without the union.
  await expect.poll(() => hoursShown(page, '2026-11-24')).toBe('6')
  const handle = block(page, '2026-11-24', 't1').locator('.resize-handle')
  await handle.hover()
  const box = (await handle.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 2 * HOUR_PX, { steps: DRAG_STEPS })
  await expect.poll(() => hoursShown(page, '2026-11-24')).toBe('18')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 4 * HOUR_PX, { steps: DRAG_STEPS })
  // The live block reaches 15:00 inside the opened hours (5 h of 18): not cut at the fitted 13:00.
  const timeline = (await cell(page, '2026-11-24').locator('.day-timeline').boundingBox())!
  const live = (await block(page, '2026-11-24', 't1').boundingBox())!
  expect(live.height / timeline.height).toBeCloseTo(5 / 18, 1)
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 't1')).durationMin).toBe(300)
  // 10:00-15:00 fits 09:00-16:00.
  await expect.poll(() => hoursShown(page, '2026-11-24')).toBe('7')
})
