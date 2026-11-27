import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, open } from './helpers'
import type { Seed } from './helpers'

const GRID_CELLS = 42
const OVERLAP_TOLERANCE_PX = 0.5
const MAX_TABS = 16 // the top bar has the view switcher's buttons before the grid
const NOTE = 'Una nota larga para que algunas celdas se extiendan sobre sus vecinas vacías de la fila.'

const DENSE: Seed[] = [
  ...[1, 2, 3, 4, 5].map((n) => ({ id: `a${n}`, title: `Tarea ${n} del día 24`, date: '2026-11-24' })),
  { id: 'b1', title: 'Con nota', date: '2026-11-10', note: NOTE },
  { id: 'b2', title: 'Con nota larga', date: '2026-11-17', note: NOTE },
  { id: 'c1', title: 'Otra', date: '2026-11-03' },
  { id: 'c2', title: 'Sin fecha', date: null },
]

/** Console errors, warnings and uncaught page errors, collected until read. */
function watchConsole(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`)
  })
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  return problems
}

async function expectSoundGrid(page: Page, problems: string[]) {
  // CSS locator: cells covered by a spanning cell are display:none and absent from the accessibility tree.
  await expect(page.locator('[role="gridcell"]')).toHaveCount(GRID_CELLS)
  const boxes = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[role="gridcell"]'))
      .map((el) => ({ date: (el as HTMLElement).dataset.date, ...el.getBoundingClientRect().toJSON() }))
      .filter((b) => b.width > 0 && b.height > 0),
  )
  expect(boxes.length).toBeGreaterThan(0)
  const overlaps: string[] = []
  boxes.forEach((a, i) =>
    boxes.slice(i + 1).forEach((b) => {
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      if (w > OVERLAP_TOLERANCE_PX && h > OVERLAP_TOLERANCE_PX) overlaps.push(`${a.date} x ${b.date}`)
    }),
  )
  expect(overlaps).toEqual([])
  expect(problems).toEqual([])
}

test('a 320x480 viewport keeps 42 non-overlapping cells and a clean console', async ({ page }) => {
  const problems = watchConsole(page)
  await page.setViewportSize({ width: 320, height: 480 })
  await open(page, DENSE)
  await expectSoundGrid(page, problems)
})

test('resizing from 1440x900 down to 600x400 keeps 42 non-overlapping cells and a clean console', async ({ page }) => {
  const problems = watchConsole(page)
  await page.emulateMedia({ reducedMotion: 'reduce' }) // grid weights then change instantly: no timers needed
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, DENSE)
  await expectSoundGrid(page, problems)
  await page.setViewportSize({ width: 600, height: 400 })
  // Let the resize observers and the re-measure render pass settle: two frames.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await expectSoundGrid(page, problems)
})

test('keyboard journey: Tab into the grid, arrows, Enter expands, Esc returns to the cell', async ({ page }) => {
  await open(page, [{ id: 't1', title: 'Una tarea', date: '2026-11-24' }])
  await expect(page.locator('[role="gridcell"]:not([tabindex="-1"])')).toHaveCount(1)

  for (let i = 0; i < MAX_TABS; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate(() => document.activeElement?.getAttribute('role') === 'gridcell')) break
  }
  await expect(cell(page, '2026-11-24')).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await expect(cell(page, '2026-11-25')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(cell(page, '2026-12-02')).toBeFocused()
  await expect(page.locator('[role="gridcell"]:not([tabindex="-1"])')).toHaveCount(1)

  await page.keyboard.press('Enter')
  await expect(page.locator('.day-panel')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.day-panel')).toHaveCount(0)
  await expect(cell(page, '2026-12-02')).toBeFocused()
})

test('a 320x480 viewport in annotate mode keeps the animation switch and every brush control inside the 28px bar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await open(page, DENSE)
  await page.keyboard.press('a')
  await expect(page.locator('.brush-toolbar')).toBeVisible()

  const bar = (await page.locator('.topbar').boundingBox())!
  expect(bar.height).toBe(28)
  const controls = page.locator('.topbar button:visible')
  const count = await controls.count()
  expect(count).toBeGreaterThan(10)
  for (let i = 0; i < count; i++) {
    const control = controls.nth(i)
    const name = (await control.getAttribute('aria-label')) ?? (await control.textContent()) ?? `#${i}`
    await control.scrollIntoViewIfNeeded()
    const box = (await control.boundingBox())!
    expect(box.x, name).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, name).toBeLessThanOrEqual(320)
    expect(box.y, name).toBeGreaterThanOrEqual(bar.y)
    expect(box.y + box.height, name).toBeLessThanOrEqual(bar.y + bar.height)
  }
  expect((await page.getByRole('button', { name: /^Animaciones:/ }).boundingBox())!.width).toBeGreaterThanOrEqual(24)
})
