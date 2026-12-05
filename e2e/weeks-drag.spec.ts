import { expect, test } from '@playwright/test'
import { cell, tabTo } from './helpers'
import { DRAG_STEPS, HOUR_PX, announcement, arrowUntil, block, dragBlockTo, openWeek, storedItem, yAt } from './weekDrag'

test('dragging a block to another day and hour saves both and survives a reload', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00', durationMin: 60 }])
  await dragBlockTo(page, block(page, '2026-11-24', 't1'), cell(page, '2026-11-26'), await yAt(page, '2026-11-26', 14 * 60))
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-26')
  const stored = await storedItem(page, 't1')
  expect(stored.start).toBe('14:00')
  expect(stored.durationMin).toBe(60)
  await page.reload()
  await expect(block(page, '2026-11-26', 't1')).toBeVisible()
  await expect(block(page, '2026-11-24', 't1')).toHaveCount(0)
})

test('in two weeks the hour snaps to 15 minutes while the same day keeps its date', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00' }], '3')
  // 11:08 is nearer to 11:15 than to 11:00.
  await dragBlockTo(page, block(page, '2026-11-24', 't1'), cell(page, '2026-11-24'), await yAt(page, '2026-11-24', 11 * 60 + 8))
  await expect.poll(async () => (await storedItem(page, 't1')).start).toBe('11:15')
  expect((await storedItem(page, 't1')).date).toBe('2026-11-24')
})

test('a drop on the top of a day (the all-day strip) clears the hour and keeps the other tasks in order', async ({ page }) => {
  await openWeek(page, [
    { id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00', durationMin: 90 },
    { id: 'x', title: 'Ya estaba', date: '2026-11-26', order: 0 },
  ])
  const source = block(page, '2026-11-24', 't1')
  await source.hover()
  const target = (await cell(page, '2026-11-26').boundingBox())!
  await page.mouse.down()
  await page.mouse.move(target.x + target.width / 2, target.y + 8, { steps: DRAG_STEPS })
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-26')
  const moved = await storedItem(page, 't1')
  expect(moved.start).toBeUndefined()
  expect(moved.durationMin).toBeUndefined()
  expect(moved.order).toBe(1)
  expect((await storedItem(page, 'x')).order).toBe(0)
})

test('Escape during a pointer drag in the weeks cancels it', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00' }])
  await block(page, '2026-11-24', 't1').hover()
  await page.mouse.down()
  const target = (await cell(page, '2026-11-26').boundingBox())!
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: DRAG_STEPS })
  await expect(page.getByTestId('drag-preview')).toContainText('jueves 26 de noviembre')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect(await storedItem(page, 't1')).toMatchObject({ date: '2026-11-24', start: '10:00' })
})

test('the preview names the day and hour the block would land on', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00' }])
  const source = block(page, '2026-11-24', 't1')
  await source.hover()
  const box = (await source.boundingBox())!
  const target = (await cell(page, '2026-11-26').boundingBox())!
  await page.mouse.down()
  await page.mouse.move(target.x + target.width / 2, (await yAt(page, '2026-11-26', 15 * 60 + 30)) + box.height / 2, { steps: DRAG_STEPS })
  await expect(page.getByTestId('drag-preview')).toContainText('jueves 26 de noviembre, 15:30')
  await expect(cell(page, '2026-11-26').locator('.drop-ghost')).toBeVisible()
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 't1')).start).toBe('15:30')
})

test('dragging the bottom edge of a block changes its duration, the end on the view grid', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Estirar', date: '2026-11-24', start: '10:00', durationMin: 60 }])
  const handle = block(page, '2026-11-24', 't1').locator('.resize-handle')
  await handle.hover()
  const box = (await handle.boundingBox())!
  await page.mouse.down()
  // The gesture is relative to the press: one hour is 28 px.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + HOUR_PX, { steps: DRAG_STEPS })
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 't1')).durationMin).toBe(120)
  expect((await storedItem(page, 't1')).start).toBe('10:00')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(block(page, '2026-11-24', 't1')).toBeVisible()
})

test('a click on the handle without moving changes nothing, even on a 15-minute block', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Corta', date: '2026-11-24', start: '10:00', durationMin: 15 }])
  const handle = block(page, '2026-11-24', 't1').locator('.resize-handle')
  await handle.hover()
  await page.mouse.down()
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await storedItem(page, 't1')).durationMin).toBe(15)
})

test('a block cannot be stretched past midnight nor below 5 minutes', async ({ page }) => {
  await openWeek(page, [{ id: 'late', title: 'Tarde', date: '2026-11-24', start: '22:00', durationMin: 60 }])
  const handle = block(page, '2026-11-24', 'late').locator('.resize-handle')
  await handle.hover()
  const box = (await handle.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + 200, { steps: DRAG_STEPS })
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 'late')).durationMin).toBe(120)
  const again = block(page, '2026-11-24', 'late').locator('.resize-handle')
  await again.hover()
  const small = (await again.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(small.x + small.width / 2, small.y - 400, { steps: DRAG_STEPS })
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 'late')).durationMin).toBe(5)
})

test('keyboard: M, arrows and Enter move the block by 5 minutes in one week and by day', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00', durationMin: 45 }])
  await tabTo(page, block(page, '2026-11-24', 't1'))
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowDown', /martes 24 de noviembre, 10:05/)
  await arrowUntil(page, 'ArrowDown', /martes 24 de noviembre, 10:10/)
  await arrowUntil(page, 'ArrowRight', /miércoles 25 de noviembre, 10:10/)
  await expect(page.getByTestId('drag-preview')).toContainText('miércoles 25 de noviembre, 10:10')
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-25')
  expect(await storedItem(page, 't1')).toMatchObject({ start: '10:10', durationMin: 45 })
  await expect(block(page, '2026-11-25', 't1')).toBeFocused()
})

test('keyboard: Shift moves an hour at a time', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00' }])
  await tabTo(page, block(page, '2026-11-24', 't1'))
  await page.keyboard.press('m')
  await arrowUntil(page, 'Shift+ArrowDown', /martes 24 de noviembre, 11:00/)
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await storedItem(page, 't1')).start).toBe('11:00')
})

test('keyboard: going past 24:00 enters the next day at 06:00, and back up returns to 23:55 in one week', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Noche', date: '2026-11-24', start: '23:45', durationMin: 15 }])
  await tabTo(page, block(page, '2026-11-24', 't1'))
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowDown', /miércoles 25 de noviembre, 06:00/)
  await arrowUntil(page, 'ArrowUp', /martes 24 de noviembre, 23:55/)
  await arrowUntil(page, 'ArrowDown', /miércoles 25 de noviembre, 06:00/)
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-25')
  expect((await storedItem(page, 't1')).start).toBe('06:00')
})

test('keyboard: Escape cancels the lift and leaves the task untouched', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00' }])
  await tabTo(page, block(page, '2026-11-24', 't1'))
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowRight', /miércoles 25 de noviembre, 10:00/)
  await page.keyboard.press('Escape')
  await expect(announcement(page)).toContainText('cancelado')
  expect(await storedItem(page, 't1')).toMatchObject({ date: '2026-11-24', start: '10:00' })
})

test('keyboard: R resizes with the arrows, Enter accepts and Escape cancels', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Estirar', date: '2026-11-24', start: '10:00', durationMin: 60 }])
  const target = block(page, '2026-11-24', 't1')
  await tabTo(page, target)
  await page.keyboard.press('r')
  await expect(page.getByRole('status').filter({ hasText: 'Duración 1 h' })).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('status').filter({ hasText: 'Duración 1 h 10 min, termina a las 11:10' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await storedItem(page, 't1')).durationMin).toBe(70)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await target.focus()
  await page.keyboard.press('r')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Escape')
  expect((await storedItem(page, 't1')).durationMin).toBe(70)
  await expect(page.getByRole('status').filter({ hasText: 'Duración' })).toHaveCount(0)
})

test('day panel open in the weeks: keyboard lift reorders inside the panel (no hour cursor)', async ({ page }) => {
  await openWeek(page, [
    { id: 'a', title: 'Primera', date: '2026-11-24', order: 0 },
    { id: 'b', title: 'Segunda', date: '2026-11-24', order: 1 },
    { id: 'c', title: 'Tercera', date: '2026-11-24', order: 2 },
  ])
  await cell(page, '2026-11-24').click({ position: { x: 4, y: 4 } })
  const row = page.getByRole('dialog').locator('[data-item-id="a"]')
  await row.focus()
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowDown', /sobre la tarea Tercera/)
  await page.keyboard.press('Space')
  await expect.poll(async () => [(await storedItem(page, 'b')).order, (await storedItem(page, 'c')).order, (await storedItem(page, 'a')).order]).toEqual([0, 1, 2])
  const a = await storedItem(page, 'a')
  expect(a.date).toBe('2026-11-24')
  expect(a.start).toBeUndefined()
})

test('a dated chip lifted from the tray in the weeks still reaches "Sin fecha" with the keyboard', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Pendiente', date: '2026-11-24' }])
  await page.locator('[data-folder-tab="general"]').click()
  await page.locator('[data-tray-id="t1"]').focus()
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowRight', /sin fecha/)
  await page.keyboard.press('Space')
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBeNull()
})

test('a dated chip dragged from the folder panel lands on the hour it is dropped at, even when the task is also in the week', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Pendiente', date: '2026-11-24', start: '10:00', durationMin: 60 }])
  await page.locator('[data-folder-tab="general"]').click()
  const chip = page.locator('[data-tray-id="t1"]')
  await expect(chip).toBeVisible()
  await chip.hover()
  const box = (await chip.boundingBox())!
  const target = (await cell(page, '2026-11-26').boundingBox())!
  const topY = await yAt(page, '2026-11-26', 15 * 60)
  await page.mouse.down()
  await page.mouse.move(target.x + target.width / 2, topY + box.height / 2, { steps: DRAG_STEPS })
  await expect(cell(page, '2026-11-26').locator('.drop-ghost')).toBeVisible()
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-26')
  expect((await storedItem(page, 't1')).start).toBe('15:00')
})
