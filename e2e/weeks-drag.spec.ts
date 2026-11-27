import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { STORAGE_KEY, cell, open, settled, tabTo } from './helpers'

const DRAG_STEPS = 12
const MAX_ARROW_PRESSES = 12
/** helpers.NOW is Tuesday 2026-11-24: the 1-week view shows Mon 23 - Sun 29, 06:00-24:00 over 18 hours. */
const RANGE_START_MIN = 360
const RANGE_MINUTES = 1080
const HOUR_PX = 28

const storedItem = (page: Page, id: string) =>
  page.evaluate(
    ([key, itemId]) => JSON.parse(localStorage.getItem(key) ?? '{}').items.find((i: { id: string }) => i.id === itemId),
    [STORAGE_KEY, id],
  )

const block = (page: Page, date: string, id: string) => cell(page, date).locator(`[data-item-id="${id}"]`)

async function openWeek(page: Page, seeds: Parameters<typeof open>[1]) {
  await open(page, seeds)
  await page.keyboard.press('2')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(7)
  await settled(page)
}

/** Client y of `minutes` since midnight on a day's timeline (the day must be scrolled so it is visible). */
async function yAt(page: Page, date: string, minutes: number) {
  const box = (await cell(page, date).locator('.day-timeline').boundingBox())!
  return box.y + ((minutes - RANGE_START_MIN) / RANGE_MINUTES) * box.height
}

/** A real pointer drag that grabs the block at its centre and releases with the BLOCK's top at `topY`. */
async function dragBlockTo(page: Page, source: Locator, target: Locator, topY: number) {
  await source.hover()
  const box = (await source.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, topY + box.height / 2, { steps: DRAG_STEPS })
  await page.mouse.up()
}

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

test('the hour snaps to 15 minutes while the same day keeps its date', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00' }])
  // 11:07 is nearer to 11:00 than to 11:15; 10 minutes later it snaps up.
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

test('dragging the bottom edge of a block changes its duration in 15-minute steps', async ({ page }) => {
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

test('resizing an off-grid task keeps a valid document (it reloads)', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Rara', date: '2026-11-24', start: '10:07', durationMin: 60 }])
  const handle = block(page, '2026-11-24', 't1').locator('.resize-handle')
  await handle.hover()
  const box = (await handle.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + HOUR_PX, { steps: DRAG_STEPS })
  await page.mouse.up()
  await expect.poll(async () => (await storedItem(page, 't1')).durationMin).toBe(120)
  await page.reload()
  await expect(block(page, '2026-11-24', 't1')).toBeVisible()
  await expect(page.locator('.storage-banner')).toHaveCount(0)
})

test('a block cannot be stretched past midnight nor below 15 minutes', async ({ page }) => {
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
  await expect.poll(async () => (await storedItem(page, 'late')).durationMin).toBe(15)
})

const announcement = (page: Page) => page.locator('[role="status"]').last()

/** Same as drag.spec's helper: waits for each announcement so no key is lost before dnd-kit listens. */
async function arrowUntil(page: Page, key: string, text: RegExp) {
  await expect(announcement(page)).toContainText('sobre')
  await page.evaluate(() => new Promise<void>((done) => setTimeout(done, 0)))
  for (let i = 0; i < MAX_ARROW_PRESSES; i++) {
    const before = (await announcement(page).textContent()) ?? ''
    const boxBefore = JSON.stringify(await page.getByTestId('drag-preview').boundingBox())
    await page.keyboard.press(key)
    // A press always moves the preview; the announcement changes only when the target does. A lifted chip that
    // overlaps its own folder tab is "over" that tab already, and its first jump lands on the tab's centre.
    await expect
      .poll(async () => ((await announcement(page).textContent()) ?? '') !== before || JSON.stringify(await page.getByTestId('drag-preview').boundingBox()) !== boxBefore)
      .toBe(true)
    // The live region may trail the move by a frame: give it a moment before judging, or the next press would overshoot.
    await expect(announcement(page)).not.toHaveText(before, { timeout: 500 }).catch(() => undefined)
    if (text.test((await announcement(page).textContent()) ?? '')) return
  }
  throw new Error(`never announced ${text} after ${MAX_ARROW_PRESSES} presses of ${key}`)
}

test('keyboard: M, arrows and Enter move the block by 15 minutes and by day', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00', durationMin: 45 }])
  await tabTo(page, block(page, '2026-11-24', 't1'))
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowDown', /martes 24 de noviembre, 10:15/)
  await arrowUntil(page, 'ArrowDown', /martes 24 de noviembre, 10:30/)
  await arrowUntil(page, 'ArrowRight', /miércoles 25 de noviembre, 10:30/)
  await expect(page.getByTestId('drag-preview')).toContainText('miércoles 25 de noviembre, 10:30')
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-25')
  expect(await storedItem(page, 't1')).toMatchObject({ start: '10:30', durationMin: 45 })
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

test('keyboard: going past 24:00 enters the next day at 06:00, and back up returns to 23:45', async ({ page }) => {
  await openWeek(page, [{ id: 't1', title: 'Noche', date: '2026-11-24', start: '23:45', durationMin: 15 }])
  await tabTo(page, block(page, '2026-11-24', 't1'))
  await page.keyboard.press('m')
  await arrowUntil(page, 'ArrowDown', /miércoles 25 de noviembre, 06:00/)
  await arrowUntil(page, 'ArrowUp', /martes 24 de noviembre, 23:45/)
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
  await expect(page.getByRole('status').filter({ hasText: 'Duración 1 h 30 min, termina a las 11:30' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await storedItem(page, 't1')).durationMin).toBe(90)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await target.focus()
  await page.keyboard.press('r')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Escape')
  expect((await storedItem(page, 't1')).durationMin).toBe(90)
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
