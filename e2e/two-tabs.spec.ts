import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, open, STORAGE_KEY } from './helpers'

const TODAY = '2026-11-24'

async function addTask(page: Page, title: string) {
  await page.keyboard.press('n')
  await page.getByLabel('Título').fill(title)
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(cell(page, TODAY).getByText(title)).toBeVisible()
}

test('two tabs of the same browser see each other and never overwrite each other with a stale copy', async ({ context }) => {
  const a = await context.newPage()
  const b = await context.newPage()
  await open(a, [])
  await open(b, [])

  await addTask(a, 'Desde A')
  await expect(cell(b, TODAY).getByText('Desde A')).toBeVisible() // no reload

  await addTask(b, 'Desde B') // B edits on top of what it adopted from A
  await expect(cell(a, TODAY).getByText('Desde B')).toBeVisible()
  await expect(cell(a, TODAY).getByText('Desde A')).toBeVisible()

  await a.reload()
  await expect(cell(a, TODAY).getByText('Desde A')).toBeVisible()
  await expect(cell(a, TODAY).getByText('Desde B')).toBeVisible()
  const titles = await a.evaluate((k) => JSON.parse(localStorage.getItem(k)!).items.map((i: { title: string }) => i.title), STORAGE_KEY)
  expect(titles.sort()).toEqual(['Desde A', 'Desde B'])
})
