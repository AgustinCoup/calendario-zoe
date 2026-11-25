import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, monthSettled, open } from './helpers'

const MOVE_STEPS = 12
const RELATIVE_TOLERANCE = 0.01

const grid = (page: Page) => page.getByRole('grid')
const paths = (page: Page) => page.locator('.annotation-layer path')
const toggle = (page: Page) => page.getByRole('button', { name: 'Modo anotar' })

/** Draws a drag from one point to another, given as fractions of the grid. */
async function drag(page: Page, from: [number, number], to: [number, number], steps = MOVE_STEPS) {
  const box = (await grid(page).boundingBox())!
  const at = ([fx, fy]: [number, number]) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy })
  await page.mouse.move(at(from).x, at(from).y)
  await page.mouse.down()
  await page.mouse.move(at(to).x, at(to).y, { steps })
  await page.mouse.up()
}

/** Bounding box of the first path, as a fraction of the layer (the grid area). */
async function relativeBox(page: Page) {
  return page.evaluate(() => {
    const svg = document.querySelector<SVGSVGElement>('.annotation-layer')!
    const path = svg.querySelector<SVGPathElement>('path')!
    const box = path.getBBox()
    const rect = svg.getBoundingClientRect()
    return { x: box.x / rect.width, y: box.y / rect.height, w: box.width / rect.width, h: box.height / rect.height }
  })
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, [{ id: 't1', title: 'Tarea uno', date: '2026-11-24' }])
})

test('draws a stroke that survives a reload', async ({ page }) => {
  await page.keyboard.press('a')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await drag(page, [0.2, 0.3], [0.7, 0.6])
  await expect(paths(page)).toHaveCount(1)
  await page.reload()
  await expect(paths(page)).toHaveCount(1)
})

test('each month keeps its own layer', async ({ page }) => {
  await page.keyboard.press('a')
  await drag(page, [0.2, 0.3], [0.7, 0.6])
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await monthSettled(page)
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(paths(page)).toHaveCount(0)
  await drag(page, [0.1, 0.8], [0.4, 0.9])
  await drag(page, [0.5, 0.8], [0.9, 0.9])
  await expect(paths(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Mes anterior' }).click()
  await expect(paths(page)).toHaveCount(1)
  await page.reload()
  await expect(paths(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await expect(paths(page)).toHaveCount(2)
})

test('resizing the window keeps the stroke at the same relative position', async ({ page }) => {
  await page.keyboard.press('a')
  await drag(page, [0.2, 0.3], [0.7, 0.6])
  const before = await relativeBox(page)
  await page.setViewportSize({ width: 800, height: 600 })
  await expect.poll(async () => (await relativeBox(page)).w, { timeout: 5000 }).toBeCloseTo(before.w, 2)
  const after = await relativeBox(page)
  for (const key of ['x', 'y', 'w', 'h'] as const) {
    expect(Math.abs(after[key] - before[key]), key).toBeLessThan(RELATIVE_TOLERANCE)
  }
})

test('a fast eraser swipe removes every stroke it crosses, in one undo step', async ({ page }) => {
  await page.keyboard.press('a')
  await drag(page, [0.4, 0.5], [0.6, 0.5])
  await drag(page, [0.4, 0.8], [0.6, 0.8])
  await drag(page, [0.1, 0.5], [0.25, 0.5]) // off the swipe path
  await expect(paths(page)).toHaveCount(3)
  await page.getByRole('button', { name: 'Goma' }).click()
  // A single 600 px jump: no sample lands on either stroke, so only the segment test can find them.
  await drag(page, [0.5, 0.3], [0.5, 0.95], 1)
  await expect(paths(page)).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(paths(page)).toHaveCount(3)
  await page.keyboard.press('Control+Shift+z')
  await expect(paths(page)).toHaveCount(1)
})

test('Ctrl+Z and Ctrl+Shift+Z undo and redo', async ({ page }) => {
  await page.keyboard.press('a')
  await drag(page, [0.2, 0.5], [0.8, 0.5])
  await page.keyboard.press('Control+z')
  await expect(paths(page)).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await expect(paths(page)).toHaveCount(1)
})

test('while annotating the calendar does not react, and Esc gives it back', async ({ page }) => {
  await page.keyboard.press('a')
  const box = (await cell(page, '2026-11-24').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 4)
  await expect(page.locator('.day-panel')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('n')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.keyboard.press('Escape')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByTestId('annotation-layer')).toHaveAttribute('data-active', 'false')
  await cell(page, '2026-11-24').click({ position: { x: 6, y: 6 } })
  await expect(page.locator('.day-panel')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.getByText('Tarea uno').first().click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
})

test('a single click leaves a visible dot', async ({ page }) => {
  await page.keyboard.press('a')
  await page.getByRole('button', { name: 'Trazo grueso' }).click()
  const box = (await grid(page).boundingBox())!
  const clip = { x: box.x + box.width * 0.5 - 12, y: box.y + box.height * 0.5 - 12, width: 24, height: 24 }
  const before = await page.screenshot({ clip })
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await expect(paths(page)).toHaveCount(1)
  expect((await page.screenshot({ clip })).equals(before)).toBe(false)
})
