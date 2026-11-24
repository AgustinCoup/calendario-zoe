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

test('outside annotate mode the post-it is edited by clicking, and the calendar stays clickable around it', async ({ page }) => {
  await addPostIt(page)
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(postit(page)).toHaveCount(1)

  await text(page).click()
  await page.keyboard.type('fuera del modo anotar')
  await page.getByRole('button', { name: 'Color musgo' }).click()
  await expect(postit(page)).toHaveAttribute('data-color', 'moss')
  await expect(text(page)).toHaveValue('fuera del modo anotar')

  // A day far from the post-it still opens, and the month navigation still works.
  await page.locator('[role="gridcell"][data-date="2026-11-02"]').click({ position: { x: 6, y: 6 } })
  await expect(page.locator('.day-panel')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await expect(postit(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Mes anterior' }).click()
  await expect(text(page)).toHaveValue('fuera del modo anotar')
})

test('while annotating, drawing works around the post-it and a press on it does not draw', async ({ page }) => {
  await addPostIt(page)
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
