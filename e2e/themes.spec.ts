import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { open } from './helpers'
import type { Seed } from './helpers'

/** `--parch` of each theme in theme.css; src/theme/e2eTokens.test.ts keeps this table equal to the stylesheet. */
const THEMES = [
  { name: 'forest', radio: 'Bosque', parch: '#e2d4ad' },
  { name: 'dark', radio: 'Oscuro', parch: '#2e2a24' },
  { name: 'blue', radio: 'Azulado claro', parch: '#dbe3ea' },
] as const
const VIEWS = [
  { label: 'Mes', button: 'Mes' },
  { label: '2 semanas', button: '2 sem' },
] as const

const SEEDS: Seed[] = [
  { id: 'a', title: 'Reunión', date: '2026-11-24', start: '10:00', durationMin: 60 },
  { id: 'b', title: 'Comprar pan', date: '2026-11-24' },
  { id: 'c', title: 'Entrega', date: '2026-11-26' },
]

const parchOf = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--parch').trim())

async function chooseTheme(page: Page, radio: string) {
  await page.getByRole('button', { name: 'Apariencia' }).click()
  await page.getByRole('radio', { name: radio }).check()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Apariencia' })).toHaveCount(0)
}

for (const theme of THEMES) {
  for (const view of VIEWS) {
    test(`${theme.name} theme in ${view.label}: tokens follow the choice`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 1280, height: 720 })
      await open(page, SEEDS)
      await chooseTheme(page, theme.radio)
      await page.getByRole('button', { name: view.button, exact: true }).click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme.name)
      expect(await parchOf(page)).toBe(theme.parch)
      await testInfo.attach(`${theme.name}-${view.button}`, { body: await page.screenshot(), contentType: 'image/png' })
    })
  }
}

test('the chosen theme survives a reload with no flash of the forest theme', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      ;(window as unknown as { themeAtLoad: string }).themeAtLoad = document.documentElement.dataset.theme ?? ''
    })
  })
  await open(page, SEEDS)
  await chooseTheme(page, 'Oscuro')
  await page.reload()
  expect(await page.evaluate(() => (window as unknown as { themeAtLoad: string }).themeAtLoad)).toBe('dark')
  expect(await parchOf(page)).toBe('#2e2a24')
})

test('the arrows change the theme and Esc closes the panel, returning the focus to its button', async ({ page }) => {
  await open(page, SEEDS)
  const button = page.getByRole('button', { name: 'Apariencia' })
  await button.click()
  await expect(page.getByRole('dialog', { name: 'Apariencia' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Bosque' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.keyboard.press('Escape')
  await expect(button).toBeFocused()
})
