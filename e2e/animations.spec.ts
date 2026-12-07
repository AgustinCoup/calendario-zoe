import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { cell, open, settled } from './helpers'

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

/*
 * Spec tanda 3 §9.4-9.6: the view switch plays a script animation on the new calendar area and the theme change
 * cross-fades colours with CSS transitions; both are applied at once (no input is ever lost); the layers leave with
 * an exit. A recorder samples every frame, so a 200 ms animation is never missed.
 */
const VIEW_SWITCH_MS = 220
const watchMotion = (page: Page) =>
  page.evaluate((viewMs) => {
    const w = window as unknown as { __rec: { viewFade: boolean; colours: string[]; layout: string[] } }
    w.__rec = { viewFade: false, colours: [], layout: [] }
    const tick = () => {
      for (const a of document.getAnimations()) {
        if (a instanceof CSSTransition) {
          const list = /color|shadow|fill|stroke/.test(a.transitionProperty) ? w.__rec.colours : w.__rec.layout
          if (!list.includes(a.transitionProperty)) list.push(a.transitionProperty)
          continue
        }
        const target = (a.effect as KeyframeEffect | null)?.target
        if (target instanceof Element && target.matches('.month-pager, .weeks-wrap') && a.effect?.getComputedTiming().duration === viewMs) w.__rec.viewFade = true
      }
      requestAnimationFrame(tick)
    }
    tick()
  }, VIEW_SWITCH_MS)
const recorded = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rec: { viewFade: boolean; colours: string[]; layout: string[] } }).__rec)
const gridCells = (page: Page) => page.locator('[role="gridcell"]')

async function chooseDark(page: Page) {
  await page.getByRole('button', { name: 'Apariencia' }).click()
  await page.getByRole('radio', { name: 'Oscuro' }).check()
}

/** A click at the middle of an element's box, right now (no waiting for it to stop moving). */
async function clickNow(page: Page, target: Locator) {
  const box = (await target.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

test.describe('view, theme and closing animations, motion allowed', () => {
  test.beforeEach(({ page }) => start(page, 'no-preference'))

  test('a view switch fades the new calendar area in and ends in the new view', async ({ page }) => {
    await watchMotion(page)
    await page.keyboard.press('3')
    await expect.poll(async () => (await recorded(page)).viewFade).toBe(true)
    await settled(page)
    await expect(gridCells(page)).toHaveCount(14)
    await expect(page.getByRole('button', { name: '2 sem' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('a theme change cross-fades colours only and ends in the new theme', async ({ page }) => {
    await watchMotion(page)
    await chooseDark(page)
    await expect.poll(async () => (await recorded(page)).colours).toContain('background-color')
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-theme-switching'))
    await settled(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const { layout } = await recorded(page)
    expect(layout.filter((p) => /width|height|top|left|margin|padding|grid/.test(p))).toEqual([])
  })

  test('two quick view switches end in the last one', async ({ page }) => {
    await page.keyboard.press('3')
    await page.keyboard.press('4')
    await settled(page)
    await expect(gridCells(page)).toHaveCount(21)
  })

  test('input right after a view switch is not lost: a click opens the day, a wheel steps the weeks', async ({ page }) => {
    await page.keyboard.press('3')
    await expect(gridCells(page)).toHaveCount(14)
    await clickNow(page, cell(page, TODAY))
    await expect(page.locator('.day-panel')).toBeVisible()
    await page.keyboard.press('Escape')
    await settled(page)
    await page.keyboard.press('1')
    await expect(gridCells(page)).toHaveCount(42)
    await page.keyboard.press('2')
    await expect(gridCells(page)).toHaveCount(7)
    const box = (await page.locator('.weeks-wrap').boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    const first = await gridCells(page).first().getAttribute('data-date')
    await page.mouse.wheel(0, 100)
    await expect.poll(() => gridCells(page).first().getAttribute('data-date')).not.toBe(first)
  })

  test('input right after a theme change is not lost', async ({ page }) => {
    await chooseDark(page)
    await page.keyboard.press('Escape')
    await clickNow(page, cell(page, TODAY).locator('[data-item-id="t1"]'))
    await expect(page.locator('.popover')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })

  test('the popover leaves with pop-out, inert, with focus already back on its task', async ({ page }) => {
    const task = cell(page, TODAY).locator('[data-item-id="t1"]')
    await task.click()
    await expect(page.locator('.popover')).toBeVisible()
    await page.keyboard.press('Escape')
    const leaving = page.locator('.popover[data-closing="true"]')
    await expect(leaving).toHaveAttribute('inert', '')
    await expect(leaving).toHaveAttribute('aria-hidden', 'true')
    expect(await running(page)).toContain('pop-out')
    await expect(task).toBeFocused()
    await expect(page.locator('.popover')).toHaveCount(0)
  })

  test('the day panel shrinks back with a clip-path, focus already on its cell', async ({ page }) => {
    await cell(page, TODAY).click({ position: { x: 5, y: 5 } })
    await expect(page.locator('.day-panel')).toBeVisible()
    await settled(page)
    await page.keyboard.press('Escape')
    await expect(page.locator('.day-backdrop[data-closing="true"]')).toHaveAttribute('inert', '')
    await expect(cell(page, TODAY)).toBeFocused()
    await expect.poll(() => page.locator('.day-panel').evaluate((el) => getComputedStyle(el).clipPath)).toMatch(/^inset\(/)
    await expect(page.locator('.day-panel')).toHaveCount(0)
  })

  test('the form leaves with an animation and the task list is right afterwards', async ({ page }) => {
    await page.keyboard.press('n')
    await page.getByRole('dialog').getByLabel('Título').fill('Nueva')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    const leaving = page.locator('.form-backdrop[data-closing="true"]')
    await expect(leaving).toHaveAttribute('inert', '')
    expect(await running(page)).toContain('pop-out')
    await expect(page.locator('.form-backdrop')).toHaveCount(0)
    await expect(page.getByText('Nueva').first()).toBeVisible()
  })
})

test.describe('view, theme and closing animations, motion off', () => {
  test.beforeEach(({ page }) => start(page, 'reduce'))

  test('a view switch and a theme change are instant: nothing animates, no exit', async ({ page }) => {
    await watchMotion(page)
    await page.keyboard.press('3')
    await expect(gridCells(page)).toHaveCount(14)
    await chooseDark(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('html')).not.toHaveAttribute('data-theme-switching', /.*/)
    await page.keyboard.press('Escape')
    await cell(page, TODAY).locator('[data-item-id="t1"]').click()
    await page.keyboard.press('Escape')
    await expect(page.locator('.popover')).toHaveCount(0)
    const rec = await recorded(page)
    expect(rec.viewFade).toBe(false)
    expect(rec.colours).toEqual([])
  })
})
