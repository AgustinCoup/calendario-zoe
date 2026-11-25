import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, open } from './helpers'

const TODAY = '2026-11-24'
const EMBER_COUNT = 14
const SEEDS = [
  { id: 't1', title: 'Llamar', date: TODAY },
  { id: 't2', title: 'Otra', date: '2026-11-10' },
]

type Motion = 'no-preference' | 'reduce'

/** Names of every running CSS animation and CSS transition property in the document. */
const running = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().map((a) => (a instanceof CSSAnimation ? a.animationName : a instanceof CSSTransition ? a.transitionProperty : 'script')),
  )

async function addTaskOn(page: Page, date: string) {
  await page.keyboard.press('n')
  const form = page.getByRole('dialog')
  await form.getByLabel('Título').fill('Nueva')
  await form.getByLabel('Fecha').fill(date)
  await form.getByRole('button', { name: 'Guardar' }).click()
}

async function start(page: Page, motion: Motion) {
  await page.emulateMedia({ reducedMotion: motion })
  await open(page, SEEDS)
}

test.describe('with motion allowed', () => {
  test.beforeEach(({ page }) => start(page, 'no-preference'))

  test('the day panel grows from its cell with a clip-path reveal', async ({ page }) => {
    await cell(page, TODAY).click({ position: { x: 5, y: 5 } })
    await expect(page.locator('.day-panel')).toBeVisible()
    // Sampled until the reveal has begun: a clip is in place while it runs, and it is gone at the end.
    await expect.poll(() => page.locator('.day-panel').evaluate((el) => getComputedStyle(el).clipPath)).toMatch(/^inset\(/)
    await expect.poll(() => page.locator('.day-panel').evaluate((el) => getComputedStyle(el).clipPath)).toBe('none')
  })

  test('the popover enters with pop-in', async ({ page }) => {
    await cell(page, TODAY).locator('[data-item-id="t1"]').click()
    await expect(page.locator('.popover')).toHaveCSS('animation-name', 'pop-in')
    expect(await running(page)).toContain('pop-in')
  })

  test('finishing a task releases 14 embers that run ember-up', async ({ page }) => {
    await cell(page, TODAY).locator('[data-item-id="t1"]').click()
    await page.getByRole('button', { name: 'Dar por cumplida' }).click()
    await expect(page.locator('.ember')).toHaveCount(EMBER_COUNT)
    expect((await running(page)).filter((n) => n === 'ember-up')).toHaveLength(EMBER_COUNT)
  })

  test('adding a task animates the grid weights', async ({ page }) => {
    await addTaskOn(page, '2026-11-17')
    await page.waitForFunction(() =>
      document.getAnimations().some((a) => a instanceof CSSTransition && a.transitionProperty === 'grid-template-rows'),
    )
  })

  test('tasks and cells have hover transitions', async ({ page }) => {
    await expect(cell(page, TODAY).locator('.task')).toHaveCSS('transition-property', 'filter, transform')
    await expect(page.locator('.grid')).toHaveCSS('transition-property', 'grid-template-rows, grid-template-columns')
  })
})

test.describe('with prefers-reduced-motion: reduce (e.g. Windows "Mostrar animaciones" off)', () => {
  test.beforeEach(({ page }) => start(page, 'reduce'))

  test('no CSS transition, popover animation or embers; the day panel only fades', async ({ page }) => {
    await expect(page.locator('.grid')).toHaveCSS('transition-property', 'none')
    await expect(cell(page, TODAY).locator('.task')).toHaveCSS('transition-property', 'none')

    await cell(page, TODAY).locator('[data-item-id="t1"]').click()
    await expect(page.locator('.popover')).toHaveCSS('animation-name', 'none')
    await page.getByRole('button', { name: 'Dar por cumplida' }).click()
    await expect(cell(page, TODAY).locator('[data-item-id="t1"]')).toHaveClass(/done/)
    await expect(page.locator('.ember')).toHaveCount(0)

    await cell(page, TODAY).click({ position: { x: 5, y: 5 } })
    await expect(page.locator('.day-panel')).toBeVisible()
    expect(await page.locator('.day-panel').evaluate((el) => getComputedStyle(el).clipPath)).toBe('none')
  })

  test('adding a task changes the grid weights instantly', async ({ page }) => {
    await addTaskOn(page, '2026-11-17')
    await expect(cell(page, '2026-11-17').getByText('Nueva')).toBeVisible()
    expect((await running(page)).filter((n) => n === 'grid-template-rows')).toEqual([])
  })
})

const switchButton = (page: Page) => page.getByRole('button', { name: /^Animaciones:/ })

test.describe('the animation switch in the top bar', () => {
  test('"Activadas" runs the animations although the system asks to reduce them', async ({ page }) => {
    await start(page, 'reduce')
    await expect(page.locator('.grid')).toHaveCSS('transition-property', 'none')

    await switchButton(page).click() // sistema -> activadas
    await expect(switchButton(page)).toHaveAccessibleName('Animaciones: activadas')
    await expect(page.locator('.grid')).toHaveCSS('transition-property', 'grid-template-rows, grid-template-columns')
    await expect(cell(page, TODAY).locator('.task')).toHaveCSS('transition-property', 'filter, transform')

    await cell(page, TODAY).locator('[data-item-id="t1"]').click()
    await expect(page.locator('.popover')).toHaveCSS('animation-name', 'pop-in')
    await page.getByRole('button', { name: 'Dar por cumplida' }).click()
    await expect(page.locator('.ember')).toHaveCount(EMBER_COUNT)
    expect((await running(page)).filter((n) => n === 'ember-up')).toHaveLength(EMBER_COUNT)

    await page.keyboard.press('Escape')
    await cell(page, TODAY).click({ position: { x: 5, y: 5 } })
    await expect.poll(() => page.locator('.day-panel').evaluate((el) => getComputedStyle(el).clipPath)).toMatch(/^inset\(/)
  })

  test('"Desactivadas" stops them although the system allows motion, and the choice survives a reload', async ({ page }) => {
    await start(page, 'no-preference')
    await switchButton(page).click() // activadas
    await switchButton(page).click() // desactivadas
    await expect(switchButton(page)).toHaveAccessibleName('Animaciones: desactivadas')
    await expect(page.locator('.grid')).toHaveCSS('transition-property', 'none')

    await cell(page, TODAY).locator('[data-item-id="t1"]').click()
    await expect(page.locator('.popover')).toHaveCSS('animation-name', 'none')
    await page.getByRole('button', { name: 'Dar por cumplida' }).click()
    await expect(cell(page, TODAY).locator('[data-item-id="t1"]')).toHaveClass(/done/)
    await expect(page.locator('.ember')).toHaveCount(0)

    await page.reload()
    await expect(switchButton(page)).toHaveAccessibleName('Animaciones: desactivadas')
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off')
  })

  test('is still reachable in annotate mode, inside the 28px bar', async ({ page }) => {
    await start(page, 'no-preference')
    await page.keyboard.press('a')
    const box = await switchButton(page).boundingBox()
    const bar = await page.locator('.topbar').boundingBox()
    expect(box!.width).toBeGreaterThanOrEqual(24)
    expect(box!.height).toBeGreaterThanOrEqual(24)
    expect(box!.y).toBeGreaterThanOrEqual(bar!.y)
    expect(box!.y + box!.height).toBeLessThanOrEqual(bar!.y + bar!.height)
    expect(bar!.height).toBe(28)
    await switchButton(page).click()
    await expect(switchButton(page)).toHaveAccessibleName('Animaciones: activadas')
  })
})
