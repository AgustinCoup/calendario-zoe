import { expect, test } from '@playwright/test'
import { cell, open, settled } from './helpers'

// Fixed clock: 2026-11-24. December's grid shows all the dates in the current month of view.
const NEAR = '2026-12-01' // 7 days
const MID = '2026-12-12' // 18 days
const FAR = '2026-12-28' // 34 days: no proximity
const SPARSE = '2026-12-14' // one green task, 20 days
const LOADED = '2026-12-15' // four green tasks, 21 days (no proximity at all)
const PARCHMENT = [0xe2, 0xd4, 0xad]
const GREEN = { id: 'verde', name: 'Verde', color: '#4d6e3a', createdAt: 1 }

const task = (id: string, date: string, folderId = 'verde') => ({ id, title: `Tarea ${id}`, date, folderId })
const SEEDS = [NEAR, MID, FAR].flatMap((date, i) => [1, 2, 3].map((n) => task(`p${i}${n}`, date)))
const LOAD_SEEDS = [task('s1', SPARSE), ...['a', 'b', 'c', 'd'].map((id) => task(id, LOADED))]

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const awayFromParchment = (hex: string) => Math.hypot(...rgb(hex).map((v, k) => v - PARCHMENT[k]))
const saturation = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex))
const background = (page: Parameters<typeof cell>[0], date: string) =>
  cell(page, date).evaluate((el) => (el as HTMLElement).style.getPropertyValue('--bgc'))

test('green days get sharper as their date gets closer, and say so in words', async ({ page }) => {
  await open(page, SEEDS, [GREEN])
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await settled(page)

  const [near, mid, far] = await Promise.all([NEAR, MID, FAR].map((d) => background(page, d)))
  expect(new Set([near, mid, far]).size).toBe(3)
  expect(saturation(far)).toBeLessThan(saturation(mid))
  expect(saturation(mid)).toBeLessThan(saturation(near))

  await expect(cell(page, NEAR)).toHaveAttribute('aria-label', /3 tareas pendientes, vence en 7 días$/)
  await expect(cell(page, MID)).toHaveAttribute('aria-label', /3 tareas pendientes, vence en 18 días$/)
  await expect(cell(page, FAR)).toHaveAttribute('aria-label', /3 tareas pendientes$/)
})

test('four green tasks give the day more body than one, and each is named', async ({ page }) => {
  await open(page, LOAD_SEEDS, [GREEN])
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await settled(page)

  const [one, four] = await Promise.all([SPARSE, LOADED].map((d) => background(page, d)))
  expect(awayFromParchment(four)).toBeGreaterThan(awayFromParchment(one))
  await expect(cell(page, SPARSE)).toHaveAttribute('aria-label', /1 tarea pendiente/)
  await expect(cell(page, LOADED)).toHaveAttribute('aria-label', /4 tareas pendientes/)
})

test('a day with only finished tasks stays parchment', async ({ page }) => {
  await open(page, [{ ...task('d1', FAR), done: true }], [GREEN])
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await settled(page)
  expect(await background(page, FAR)).toBe('#e2d4ad')
})
