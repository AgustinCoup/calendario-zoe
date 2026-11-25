import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { STORAGE_KEY, cell, open } from './helpers'

const TODAY = '2026-11-24'
const SEEDS = [{ id: 't1', title: 'Llamar', date: TODAY }]
const GHOST_SPEC_MS = 1100

const ghost = (page: Page) => page.getByTestId('burn-ghost')
const storedIds = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').items.map((i: { id: string }) => i.id), STORAGE_KEY)

async function deleteLlamar(page: Page) {
  await cell(page, TODAY).locator('[data-item-id="t1"]').click()
  await page.getByRole('button', { name: 'Borrar' }).click()
  await page.getByRole('button', { name: 'Sí, borrar' }).click()
}

test.describe('with animations on', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await open(page, SEEDS)
  })

  test('the task is deleted at once while a ghost burns on its old spot, then disappears', async ({ page }) => {
    const before = (await cell(page, TODAY).locator('[data-item-id="t1"]').boundingBox())!
    await deleteLlamar(page)
    // The data and the grid do not wait for the animation.
    expect(await storedIds(page)).toEqual([])
    await expect(cell(page, TODAY).locator('[data-item-id="t1"]')).toHaveCount(0)

    await expect(ghost(page)).toHaveCount(1)
    await expect(ghost(page)).toHaveAttribute('aria-hidden', 'true')
    await expect(ghost(page)).toHaveCSS('pointer-events', 'none')
    const at = (await ghost(page).boundingBox())!
    expect(Math.abs(at.x - before.x)).toBeLessThan(2)
    expect(Math.abs(at.y - before.y)).toBeLessThan(2)
    await expect(page.getByRole('status', { name: 'Tareas eliminadas' })).toHaveText('Tarea eliminada')

    // Ash falls once the front has passed, and never more than 60 specks.
    await expect(page.locator('.ash').first()).toBeAttached()
    expect(await page.locator('.ash').count()).toBeLessThanOrEqual(60)

    await expect(ghost(page)).toHaveCount(0, { timeout: GHOST_SPEC_MS * 4 })
    await expect(page.locator('.ash')).toHaveCount(0)
  })

  test('the ghost lets the pointer through to the calendar', async ({ page }) => {
    await deleteLlamar(page)
    await expect(ghost(page)).toHaveCount(1)
    const hit = await ghost(page).evaluate((el) => {
      const r = el.getBoundingClientRect()
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('[data-testid="burn-ghost"]') !== null
    })
    expect(hit).toBe(false)
  })
})

test.describe('with the in-app switch off', () => {
  test('no ghost is ever mounted, but the deletion is still announced', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await open(page, SEEDS)
    const toggle = page.getByRole('button', { name: /^Animaciones:/ })
    await toggle.click()
    await toggle.click()
    await expect(toggle).toHaveAccessibleName('Animaciones: desactivadas')

    await page.evaluate(() => {
      const seen = { ghosts: 0 }
      new MutationObserver(() => (seen.ghosts += document.querySelectorAll('[data-testid="burn-ghost"]').length)).observe(document.body, {
        childList: true,
        subtree: true,
      })
      ;(window as unknown as { __burnSeen: typeof seen }).__burnSeen = seen
    })
    await deleteLlamar(page)
    expect(await storedIds(page)).toEqual([])
    await expect(page.getByRole('status', { name: 'Tareas eliminadas' })).toHaveText('Tarea eliminada')
    await page.waitForTimeout(GHOST_SPEC_MS / 2)
    expect(await page.evaluate(() => (window as unknown as { __burnSeen: { ghosts: number } }).__burnSeen.ghosts)).toBe(0)
  })
})
