import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { open, STORAGE_KEY } from './helpers'

const NOTES_KEY = (month: string) => `calendario-zoe:notes:v1:${month}`
const BACKUP_SUFFIX = ':corrupt-backup'
const NOV = '2026-11'
const DEC = '2026-12'
const CORRUPT = '{"version":1,"strokes":[BROKEN'
const MOVE_STEPS = 10
const MAX_TABS = 20
const TOLERANCE = 0.002
const AA_TEXT = 4.5
const GRID_CELLS = 42

const postit = (page: Page) => page.locator('.postit')
const frame = (page: Page, n = 1) => page.getByRole('group', { name: new RegExp(`^Post-it ${n} de \\d+$`) })
const toggle = (page: Page) => page.getByRole('button', { name: 'Modo anotar' })
const addButton = (page: Page) => page.getByRole('button', { name: 'Nuevo post-it' })
const text = (page: Page) => page.getByRole('textbox', { name: /Texto del post-it/ })
const stored = (page: Page, month = NOV) => page.evaluate((k) => localStorage.getItem(k), NOTES_KEY(month))
const activeName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    return el?.getAttribute('aria-label') ?? el?.textContent ?? ''
  })

interface Rel { x: number; y: number; w: number; h: number }

/** The first post-it box as a fraction of its layer (the grid area). */
async function relative(page: Page): Promise<Rel> {
  const layer = (await page.locator('.postit-layer').boundingBox())!
  const box = (await postit(page).first().boundingBox())!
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
  if ((await toggle(page).getAttribute('aria-pressed')) !== 'true') await page.keyboard.press('a')
  const before = await postit(page).count()
  await addButton(page).click()
  await expect(postit(page)).toHaveCount(before + 1)
}

/** Seeds localStorage once (a reload must keep what the test wrote), before the page's own scripts run. */
const seedOnce = (page: Page, entries: Record<string, string>) =>
  page.addInitScript((all) => {
    for (const [k, v] of Object.entries(all)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v)
  }, entries)

const TASK = [{ id: 't1', title: 'Tarea uno', date: '2026-11-24' }]

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
})

test.describe('keyboard on the post-it', () => {
  test.beforeEach(async ({ page }) => open(page, TASK))

  test('moves and resizes with the keyboard, types, and keeps all of it after a reload', async ({ page }) => {
    await addPostIt(page)
    await page.keyboard.type('Llamar al dentista')
    await page.keyboard.press('Escape') // leaves annotate mode: the post-it stays and is still reachable
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')

    const start = await relative(page)
    await frame(page).focus()
    await expect(frame(page)).toHaveClass(/is-selected/)
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Shift+ArrowDown')
    const moved = await relative(page)
    expect(moved.x - start.x).toBeCloseTo(0.03, 2)
    expect(moved.y - start.y).toBeCloseTo(0.05, 2)

    await page.keyboard.press('Alt+ArrowRight')
    await page.keyboard.press('Shift+Alt+ArrowDown')
    const resized = await relative(page)
    expect(resized.w - moved.w).toBeCloseTo(0.01, 2)
    expect(resized.h - moved.h).toBeCloseTo(0.05, 2)
    expect(resized.x).toBeCloseTo(moved.x, 3)

    // ONE save per burst of key presses.
    await expect.poll(async () => JSON.parse((await stored(page))!).postits[0].x).toBeCloseTo(moved.x, 2)
    await page.reload()
    await expect(postit(page)).toHaveCount(1)
    await expect(text(page)).toHaveValue('Llamar al dentista')
    const after = await relative(page)
    for (const key of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(after[key] - resized[key]), key).toBeLessThan(TOLERANCE * 5)
  })

  test('arrows then an immediate Ctrl+Z as the first action of the month restores the position', async ({ page }) => {
    // A seeded post-it, so nothing was done in this month before: the undo history starts empty.
    await seedOnce(page, {
      [NOTES_KEY(NOV)]: JSON.stringify({ version: 1, strokes: [], postits: [{ id: 'p1', x: 0.3, y: 0.3, w: 0.2, h: 0.2, text: 'fijo', color: 'amber' }] }),
    })
    await page.reload()
    await expect(postit(page)).toHaveCount(1) // the app is mounted: a key pressed earlier would be lost
    await page.keyboard.press('a')
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
    await frame(page).focus()
    const start = await relative(page)
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Control+z') // inside the 300 ms: the burst must already be one history step
    await expect.poll(async () => (await relative(page)).x).toBeCloseTo(start.x, 3)
    await page.waitForTimeout(500)
    expect((await relative(page)).x).toBeCloseTo(start.x, 3)
  })

  test('] and [ resize from the frame, Backspace deletes it', async ({ page }) => {
    await addPostIt(page)
    await frame(page).focus()
    const start = await relative(page)
    await page.keyboard.press(']')
    await page.keyboard.press('Shift+]')
    const grown = await relative(page)
    expect(grown.w - start.w).toBeGreaterThan(0.05)
    await page.keyboard.press('[')
    expect((await relative(page)).w).toBeLessThan(grown.w)
    await page.keyboard.press('Backspace')
    await expect(postit(page)).toHaveCount(0)
  })

  test('arrow keys inside the text keep editing the text and never move the note', async ({ page }) => {
    await addPostIt(page)
    await page.keyboard.type('abc')
    const before = await relative(page)
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Shift+ArrowLeft')
    await page.keyboard.press('Delete') // deletes text (nothing to the right of the caret), never the note
    await expect(postit(page)).toHaveCount(1)
    const after = await relative(page)
    expect(after).toEqual(before)
  })

  test('Delete on the frame removes the post-it for good and focus stays in the app', async ({ page }) => {
    await addPostIt(page)
    await page.keyboard.type('borrar')
    await frame(page).focus()
    await page.keyboard.press('Delete')
    await expect(postit(page)).toHaveCount(0)
    await expect(addButton(page)).toBeFocused()
    await page.reload()
    await expect(postit(page)).toHaveCount(0)
  })

  test('Tab walks the toolbar tools and the animation switch, then every post-it (frame, text, colours, delete) in order', async ({ page }) => {
    await addPostIt(page)
    await addPostIt(page)
    await page.getByRole('button', { name: 'Salir' }).focus()
    const names: string[] = []
    for (let i = 0; i < 13; i++) {
      await page.keyboard.press('Tab')
      names.push(await activeName(page))
    }
    expect(names).toEqual([
      'Animaciones: sistema', 'Post-it 1 de 2', 'Texto del post-it 1 de 2', 'Color ámbar', 'Color musgo', 'Color arcilla', 'Borrar post-it',
      'Post-it 2 de 2', 'Texto del post-it 2 de 2', 'Color ámbar', 'Color musgo', 'Color arcilla', 'Borrar post-it',
    ])
    // ... and back to the switch, then the tools.
    await frame(page, 1).focus()
    await page.keyboard.press('Shift+Tab')
    await expect(page.getByRole('button', { name: /^Animaciones:/ })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(page.getByRole('button', { name: 'Salir' })).toBeFocused()
  })

  test('Esc leaves annotate mode from the frame, the toolbar and the text area', async ({ page }) => {
    await addPostIt(page)
    for (const where of [frame(page), page.getByRole('button', { name: 'Goma' }), text(page)]) {
      if ((await toggle(page).getAttribute('aria-pressed')) !== 'true') await page.keyboard.press('a')
      await where.focus()
      await page.keyboard.press('Escape')
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
    }
  })

  test('keyboard-only journey: A, add a post-it from the toolbar, type, Esc', async ({ page }) => {
    await page.keyboard.press('a')
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
    for (let i = 0; i < MAX_TABS && (await activeName(page)) !== 'Nuevo post-it'; i++) await page.keyboard.press('Tab')
    await expect(addButton(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(text(page)).toBeFocused()
    await page.keyboard.type('solo teclado')
    await page.keyboard.press('Escape')
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
    await page.reload()
    await expect(text(page)).toHaveValue('solo teclado')
  })
})

test.describe('storage warnings for the annotations', () => {
  test('a corrupt month shows the banner, blocks persisting, and "Empezar de cero" recovers only that month', async ({ page }) => {
    await seedOnce(page, { [NOTES_KEY(NOV)]: CORRUPT, [NOTES_KEY(DEC)]: CORRUPT })
    await open(page, TASK)
    const banner = page.locator('.storage-banner[data-subject="anotaciones"]')
    await expect(banner).toContainText('Las anotaciones de este mes están dañadas')
    await expect(page.locator('.storage-banner[data-subject="tareas"]')).toHaveCount(0)
    expect(await stored(page)).toBe(CORRUPT)
    await expect.poll(() => stored(page, NOV + BACKUP_SUFFIX)).toBe(CORRUPT)

    // Draw and add a post-it: it shows, but nothing reaches the stored value.
    await page.keyboard.press('a')
    const box = (await page.getByRole('grid').boundingBox())!
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.25, { steps: MOVE_STEPS })
    await page.mouse.up()
    await expect(page.locator('.annotation-layer path')).toHaveCount(1)
    await addButton(page).click()
    await page.keyboard.type('no se guarda')
    await page.keyboard.press('Escape')
    await expect(banner).toBeVisible() // visible outside annotate mode too
    await page.waitForTimeout(800)
    expect(await stored(page)).toBe(CORRUPT)

    // Start from scratch: only this month, and the in-memory work is saved from now on.
    await banner.getByRole('button', { name: 'Empezar de cero' }).click()
    await expect(banner).toHaveCount(0)
    await expect.poll(async () => JSON.parse((await stored(page))!).strokes.length).toBe(1)
    expect(await stored(page, NOV + BACKUP_SUFFIX)).toBe(CORRUPT)
    expect(await stored(page, DEC)).toBe(CORRUPT)
    await page.getByRole('button', { name: 'Mes siguiente' }).click()
    await expect(banner).toContainText('dañadas') // December is still corrupt and still protected
    expect(await stored(page, DEC)).toBe(CORRUPT)
  })

  test('both banners stack above the calendar without overlapping it or shifting the grid out of view', async ({ page }) => {
    await seedOnce(page, { [NOTES_KEY(NOV)]: CORRUPT, [STORAGE_KEY]: '{not json' })
    await open(page, TASK)
    for (const size of [{ width: 1440, height: 900 }, { width: 800, height: 600 }]) {
      await page.setViewportSize(size)
      await page.reload()
      const banners = page.locator('.storage-banner')
      await expect(banners).toHaveCount(2)
      await expect(page.locator('[role="gridcell"]')).toHaveCount(GRID_CELLS)
      const rects = await page.evaluate(() => {
        const r = (el: Element | null) => (el ? el.getBoundingClientRect().toJSON() : null)
        const bs = [...document.querySelectorAll('.storage-banner')].map(r)
        return { bs, bar: r(document.querySelector('.topbar')), grid: r(document.querySelector('[role="grid"]')), height: innerHeight }
      })
      const [first, second] = rects.bs as { top: number; bottom: number }[]
      expect(first.bottom).toBeLessThanOrEqual(second.top + 0.5)
      expect(second.bottom).toBeLessThanOrEqual(rects.bar!.top + 0.5)
      expect(rects.bar!.bottom).toBeLessThanOrEqual(rects.grid!.top + 0.5)
      expect(rects.grid!.bottom).toBeLessThanOrEqual(rects.height + 0.5)
    }
  })
})

test.describe('post-it layout and contrast', () => {
  test.beforeEach(async ({ page }) => open(page, TASK))

  for (const size of [{ width: 800, height: 600 }, { width: 360, height: 640 }]) {
    test(`a note shrunk to the minimum and pushed into the bottom-right corner keeps every control inside the layer (${size.width}x${size.height})`, async ({ page }) => {
      await page.setViewportSize(size)
      await addPostIt(page)
      await dragBy(page, page.locator('.postit-resize'), -2000, -2000)
      await dragBy(page, page.locator('.postit-handle'), 4000, 4000)
      await frame(page).focus()
      for (let i = 0; i < 25; i++) await page.keyboard.press('Shift+ArrowRight')
      for (let i = 0; i < 25; i++) await page.keyboard.press('Shift+ArrowDown')
      const layer = (await page.locator('.postit-layer').boundingBox())!
      const parts: Array<[string, Locator]> = [
        ['frame', postit(page)], ['handle', page.locator('.postit-handle')], ['grip', page.locator('.postit-resize')],
        ['text', text(page)], ['delete', page.getByRole('button', { name: 'Borrar post-it' })],
        ...['ámbar', 'musgo', 'arcilla'].map((c): [string, Locator] => [c, page.getByRole('button', { name: `Color ${c}` })]),
      ]
      for (const [name, locator] of parts) {
        const b = (await locator.boundingBox())!
        expect(b.x, name).toBeGreaterThanOrEqual(layer.x - 1)
        expect(b.y, name).toBeGreaterThanOrEqual(layer.y - 1)
        expect(b.x + b.width, name).toBeLessThanOrEqual(layer.x + layer.width + 1)
        expect(b.y + b.height, name).toBeLessThanOrEqual(layer.y + layer.height + 1)
      }
    })
  }

  test('the ink on each of the three post-it colours passes AA (computed styles, real tokens)', async ({ page }) => {
    await addPostIt(page)
    const ratios = await page.evaluate(() => {
      const luminance = (css: string) => {
        const [r, g, b] = (css.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => {
          const c = Number(v) / 255
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const note = document.querySelector<HTMLElement>('.postit')!
      const area = note.querySelector<HTMLElement>('.postit-text')!
      return ['amber', 'moss', 'clay'].map((color) => {
        note.dataset.color = color
        const fg = luminance(getComputedStyle(area).color)
        const bg = luminance(getComputedStyle(note).backgroundColor)
        const [hi, lo] = fg > bg ? [fg, bg] : [bg, fg]
        return { color, ratio: (hi + 0.05) / (lo + 0.05) }
      })
    })
    for (const { color, ratio } of ratios) expect(ratio, color).toBeGreaterThanOrEqual(AA_TEXT)
  })
})
