import { expect, test } from '@playwright/test'
import { cell, open, settled } from './helpers'

// Fixed clock: 2026-11-24. December's grid shows all three dates in the current month of view.
const NEAR = '2026-12-01' // 7 days
const MID = '2026-12-12' // 18 days
const FAR = '2026-12-28' // 34 days: no proximity
const PARCHMENT = [0xe2, 0xd4, 0xad]

const SEEDS = [NEAR, MID, FAR].map((date, i) => ({ id: `p${i}`, title: `Tarea ${i}`, date }))

const awayFromParchment = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i, k) => parseInt(hex.slice(i, i + 2), 16) - PARCHMENT[k])
  return Math.hypot(r, g, b)
}

test('days redden monotonically as their date gets closer, and say so in words', async ({ page }) => {
  await open(page, SEEDS)
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await settled(page)

  const background = (date: string) => cell(page, date).evaluate((el) => (el as HTMLElement).style.getPropertyValue('--bgc'))
  const [near, mid, far] = await Promise.all([NEAR, MID, FAR].map(background))

  expect(new Set([near, mid, far]).size).toBe(3)
  expect(awayFromParchment(far)).toBeLessThan(awayFromParchment(mid))
  expect(awayFromParchment(mid)).toBeLessThan(awayFromParchment(near))

  await expect(cell(page, NEAR)).toHaveAttribute('aria-label', /vence en 7 días$/)
  await expect(cell(page, MID)).toHaveAttribute('aria-label', /vence en 18 días$/)
  await expect(cell(page, FAR)).toHaveAttribute('aria-label', /1 tarea$/)
})
