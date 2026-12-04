import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { open } from './helpers'

const MOVE_STEPS = 10
const TOLERANCE = 0.01
const DRAG_PX = { x: 120, y: 60 }
const RESIZE_PX = { x: 80, y: 50 }

const postit = (page: Page) => page.locator('.postit')
const toggle = (page: Page) => page.getByRole('button', { name: 'Modo anotar' })
const text = (page: Page) => page.getByRole('textbox', { name: /Texto del post-it/ })

interface Rel { x: number; y: number; w: number; h: number }

/** The post-it box as a fraction of its layer (the grid area). */
async function relative(page: Page): Promise<Rel> {
  const layer = (await page.locator('.postit-layer').boundingBox())!
  const box = (await postit(page).boundingBox())!
  return { x: (box.x - layer.x) / layer.width, y: (box.y - layer.y) / layer.height, w: box.width / layer.width, h: box.height / layer.height }
}

async function dragBy(page: Page, target: Locator, dx: number, dy: number) {
  const box = (await target.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: MOVE_STEPS })
  await page.mouse.up()
}

async function addPostIt(page: Page) {
  await page.keyboard.press('a')
  await page.getByRole('button', { name: 'Nuevo post-it' }).click()
  await expect(postit(page)).toHaveCount(1)
  await expect(text(page)).toBeFocused()
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, [{ id: 't1', title: 'Tarea uno', date: '2026-11-24' }])
})

test('adds, types, drags, resizes and recolours a post-it, and it survives a reload', async ({ page }) => {
  await addPostIt(page)
  const start = await relative(page)
  expect(start.x + start.w / 2).toBeCloseTo(0.5, 2)
  expect(start.y + start.h / 2).toBeCloseTo(0.5, 2)
  await expect(postit(page)).toHaveAttribute('data-color', 'amber')

  await page.keyboard.type('Comprar pan y leche')
  await page.keyboard.press('Tab') // blur commits the text

  await dragBy(page, page.locator('.postit-handle'), DRAG_PX.x, DRAG_PX.y)
  const moved = await relative(page)
  const layer = (await page.locator('.postit-layer').boundingBox())!
  expect(moved.x - start.x).toBeCloseTo(DRAG_PX.x / layer.width, 2)
  expect(moved.y - start.y).toBeCloseTo(DRAG_PX.y / layer.height, 2)

  await dragBy(page, page.locator('.postit-resize'), RESIZE_PX.x, RESIZE_PX.y)
  const resized = await relative(page)
  expect(resized.w - moved.w).toBeCloseTo(RESIZE_PX.x / layer.width, 2)
  expect(resized.h - moved.h).toBeCloseTo(RESIZE_PX.y / layer.height, 2)
  expect(resized.x).toBeCloseTo(moved.x, 3)

  await page.getByRole('button', { name: 'Color arcilla' }).click()
  await expect(postit(page)).toHaveAttribute('data-color', 'clay')

  await page.reload()
  await expect(postit(page)).toHaveCount(1)
  await expect(postit(page)).toHaveAttribute('data-color', 'clay')
  await expect(text(page)).toHaveValue('Comprar pan y leche')
  const after = await relative(page)
  for (const key of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(after[key] - resized[key]), key).toBeLessThan(TOLERANCE)
})

test('outside annotate mode the post-it is read-only: a click opens no day, typing does nothing, the calendar around it stays clickable', async ({ page }) => {
  await addPostIt(page)
  await page.keyboard.type('texto fijo')
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(postit(page)).toHaveCount(1)
  await expect(postit(page).locator('button, .postit-handle, .postit-resize')).toHaveCount(0)

  await postit(page).click({ position: { x: 20, y: 20 } })
  await expect(page.locator('.day-panel')).toHaveCount(0)
  await expect(text(page)).not.toBeFocused()
  await text(page).pressSequentially('no debe entrar', { delay: 0 })
  await expect(text(page)).toHaveValue('texto fijo')
  await expect(page.locator('form, .form-backdrop')).toHaveCount(0)

  // A day far from the post-it still opens, and the month navigation still works.
  await page.locator('[role="gridcell"][data-date="2026-11-02"]').click({ position: { x: 6, y: 6 } })
  await expect(page.locator('.day-panel')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await expect(postit(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Mes anterior' }).click()
  await expect(text(page)).toHaveValue('texto fijo')
})

test('while annotating, drawing works around the post-it and a press on it does not draw', async ({ page }) => {
  await addPostIt(page)
  await page.keyboard.press('Tab') // leaves the text: the click-away guard only acts while it is being edited
  const box = (await page.locator('.postit-layer').boundingBox())!
  const paths = page.locator('.annotation-layer path')
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.25, { steps: MOVE_STEPS })
  await page.mouse.up()
  await expect(paths).toHaveCount(1)
  await dragBy(page, page.locator('.postit-handle'), 40, 20)
  await expect(paths).toHaveCount(1)
})

test('a drag from the unfocused text moves the post-it, leaving no selection and no focus', async ({ page }) => {
  await addPostIt(page)
  await page.keyboard.type('Comprar pan y leche')
  await page.keyboard.press('Tab') // blur: the text is no longer being edited
  await expect(text(page)).not.toBeFocused()
  const start = await relative(page)
  await dragBy(page, text(page), DRAG_PX.x, DRAG_PX.y)
  const moved = await relative(page)
  const layer = (await page.locator('.postit-layer').boundingBox())!
  expect(moved.x - start.x).toBeCloseTo(DRAG_PX.x / layer.width, 2)
  expect(moved.y - start.y).toBeCloseTo(DRAG_PX.y / layer.height, 2)
  await expect(text(page)).not.toBeFocused()
  expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('')
  expect(await page.evaluate(() => { const t = document.querySelector('textarea')!; return t.selectionStart === t.selectionEnd })).toBe(true)
})

test('a drag from the frame padding moves it, and a press without movement on the text focuses it with the caret', async ({ page }) => {
  await addPostIt(page)
  await page.keyboard.type('Comprar pan')
  await page.keyboard.press('Tab')
  const note = (await postit(page).boundingBox())!
  const start = await relative(page)
  const layer = (await page.locator('.postit-layer').boundingBox())!
  await page.mouse.move(note.x + 3, note.y + note.height - 40)
  await page.mouse.down()
  await page.mouse.move(note.x + 3 + DRAG_PX.x, note.y + note.height - 40, { steps: MOVE_STEPS })
  await page.mouse.up()
  const moved = await relative(page)
  expect(moved.x - start.x).toBeCloseTo(DRAG_PX.x / layer.width, 2)

  // Press and release on the text without moving: focus and caret, nothing is moved.
  const box = (await text(page).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(text(page)).toBeFocused()
  expect(await page.evaluate(() => { const t = document.querySelector('textarea')!; return [t.selectionStart, t.selectionEnd, t.value.length] }))
    .toEqual([11, 11, 11])
  const after = await relative(page)
  expect(Math.abs(after.x - moved.x)).toBeLessThan(0.001)
  expect(Math.abs(after.y - moved.y)).toBeLessThan(0.001)

  // A drag inside the text that is already being edited selects it instead of moving the post-it.
  await page.mouse.move(box.x + 4, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 10, box.y + 10, { steps: MOVE_STEPS })
  await page.mouse.up()
  expect(await page.evaluate(() => document.querySelector('textarea')!.value.slice(
    document.querySelector('textarea')!.selectionStart, document.querySelector('textarea')!.selectionEnd).length)).toBeGreaterThan(0)
  const still = await relative(page)
  expect(Math.abs(still.x - moved.x)).toBeLessThan(0.001)
})

test('the click that leaves the text only commits it: it draws nothing, the next click draws', async ({ page }) => {
  await addPostIt(page)
  await page.keyboard.type('Nota firme')
  const box = (await page.locator('.postit-layer').boundingBox())!
  const paths = page.locator('.annotation-layer path')
  const stroke = async () => {
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.25, { steps: MOVE_STEPS })
    await page.mouse.up()
  }
  await stroke()
  await expect(paths).toHaveCount(0)
  await expect(text(page)).not.toBeFocused()
  await expect.poll(async () => JSON.parse((await page.evaluate(() => localStorage.getItem('calendario-zoe:notes:v1:2026-11')))!).postits[0].text).toBe('Nota firme')
  await stroke()
  await expect(paths).toHaveCount(1)
})

test('the toolbar acts on its first click while the text is edited, committing it first', async ({ page }) => {
  await addPostIt(page)
  await page.keyboard.type('Antes de salir')
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(text(page)).toHaveValue('Antes de salir')
  await page.reload()
  await expect(text(page)).toHaveValue('Antes de salir')
})

test('deletes a post-it for good', async ({ page }) => {
  await addPostIt(page)
  await page.getByRole('button', { name: 'Borrar post-it' }).click()
  await expect(postit(page)).toHaveCount(0)
  await page.reload()
  await expect(postit(page)).toHaveCount(0)
})

test('resizing the window keeps the post-it at the same relative position', async ({ page }) => {
  await addPostIt(page)
  await dragBy(page, page.locator('.postit-handle'), DRAG_PX.x, DRAG_PX.y)
  const before = await relative(page)
  await page.setViewportSize({ width: 800, height: 600 })
  await expect.poll(async () => (await page.locator('.postit-layer').boundingBox())!.width, { timeout: 5000 }).toBeLessThan(800)
  const after = await relative(page)
  // Position is a fraction of the layer; the size may only grow, because of the pixel floor of a small note.
  for (const key of ['x', 'y'] as const) expect(Math.abs(after[key] - before[key]), key).toBeLessThan(TOLERANCE)
  expect(after.w).toBeGreaterThanOrEqual(before.w - TOLERANCE)
})

test('Esc leaves annotate mode from the post-it text area and keeps the text', async ({ page }) => {
  await addPostIt(page)
  await page.keyboard.type('antes de salir')
  await page.keyboard.press('Escape')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(text(page)).toHaveValue('antes de salir')
})

test('a post-it shrunk to the minimum keeps every control inside the note', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 })
  await addPostIt(page)
  await dragBy(page, page.locator('.postit-resize'), -2000, -2000)
  const note = (await postit(page).boundingBox())!
  const inside = async (locator: Locator, name: string) => {
    const b = (await locator.boundingBox())!
    expect(b.x, name).toBeGreaterThanOrEqual(note.x - 1)
    expect(b.y, name).toBeGreaterThanOrEqual(note.y - 1)
    expect(b.x + b.width, name).toBeLessThanOrEqual(note.x + note.width + 1)
    expect(b.y + b.height, name).toBeLessThanOrEqual(note.y + note.height + 1)
  }
  for (const name of ['Color ámbar', 'Color musgo', 'Color arcilla', 'Borrar post-it']) {
    await inside(page.getByRole('button', { name }), name)
  }
  await inside(page.locator('.postit-resize'), 'grip')
  expect((await text(page).boundingBox())!.height).toBeGreaterThanOrEqual(20)
})

const NOTES_KEY = 'calendario-zoe:notes:v1:2026-11'
const savedPostIt = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).postits[0] as { x: number; y: number }, NOTES_KEY)

async function leaveAnnotateMode(page: Page) {
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
}

test('outside annotate mode a post-it moves with a drag, opens nothing, survives a reload, and annotate mode undoes the move', async ({ page }) => {
  await addPostIt(page)
  await page.keyboard.type('Se mueve solo')
  await page.keyboard.press('Tab')
  await leaveAnnotateMode(page)
  const start = await relative(page)
  const layer = (await page.locator('.postit-layer').boundingBox())!

  // Press without passing the threshold: nothing moves, nothing opens.
  const box = (await postit(page).boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + 22, box.y + 21)
  await page.mouse.up()
  await expect(page.locator('.day-panel, form, .form-backdrop')).toHaveCount(0)
  const still = await relative(page)
  expect(Math.abs(still.x - start.x)).toBeLessThan(0.001)

  await dragBy(page, postit(page), DRAG_PX.x, DRAG_PX.y)
  const moved = await relative(page)
  expect(moved.x - start.x).toBeCloseTo(DRAG_PX.x / layer.width, 2)
  expect(moved.y - start.y).toBeCloseTo(DRAG_PX.y / layer.height, 2)
  await expect(page.locator('.day-panel, form, .form-backdrop')).toHaveCount(0)
  await expect(text(page)).not.toBeFocused()
  await expect(text(page)).toHaveValue('Se mueve solo')

  await page.reload()
  const after = await relative(page)
  for (const key of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(after[key] - moved[key]), key).toBeLessThan(TOLERANCE)

  // The move is one step of the month's history (kept in memory, so move again after the reload): entering
  // annotate mode and undoing puts it back.
  await dragBy(page, postit(page), -DRAG_PX.x, 0)
  expect((await relative(page)).x).toBeLessThan(moved.x)
  await page.keyboard.press('a')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+z')
  await expect.poll(async () => Math.abs((await relative(page)).x - moved.x)).toBeLessThan(TOLERANCE)
})

test('a post-it dragged over a task never starts a task drag and drops nothing on the day below', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await addPostIt(page)
  await page.keyboard.press('Tab')
  await leaveAnnotateMode(page)
  const before = await savedPostIt(page)
  await dragBy(page, postit(page), 0, 90)
  const saved = await savedPostIt(page)
  expect(saved.y).toBeGreaterThan(before.y)
  await expect(page.getByText('Tarea uno').first()).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('calendario-zoe:items:v2')!).items[0].date)).toBe('2026-11-24')
})

test('in a week view the faint post-it cannot be moved', async ({ page }) => {
  await page.evaluate(
    (key) => localStorage.setItem(key, JSON.stringify({ version: 1, strokes: [], postits: [{ id: 'p', x: 0.1, y: 0.7, w: 0.2, h: 0.04, text: 'Nota', color: 'amber' }] })),
    NOTES_KEY,
  )
  await page.reload()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  await page.keyboard.press('4')
  const note = page.locator('.week-annotations [data-postit-id="p"]')
  await expect(note).toHaveCount(1)
  const before = (await note.boundingBox())!
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 + 80, before.y + before.height / 2 + 30, { steps: MOVE_STEPS })
  await page.mouse.up()
  const after = (await note.boundingBox())!
  expect(after).toEqual(before)
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).postits[0], NOTES_KEY)
  expect(stored).toMatchObject({ x: 0.1, y: 0.7 })
})
