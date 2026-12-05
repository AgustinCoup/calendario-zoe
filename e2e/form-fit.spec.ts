import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { open } from './helpers'

const NOTE_LIMIT = 1000
const SIZES = [
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1024x600 (an intermediate viewport)', width: 1024, height: 600 },
  { name: '320x480 (the small viewport)', width: 320, height: 480 },
]
/** Atkinson Hyperlegible is the widest of the three: the tightest form is small viewport + every error + this font. */
const FONTS = [
  { name: 'lora', family: 'Lora' },
  { name: 'literata', family: 'Literata' },
  { name: 'atkinson', family: 'Atkinson Hyperlegible' },
] as const
const PREFS_KEY = 'calendario-zoe:prefs:v1'

/** What overflows: the form and every row of controls must fit their own box, and sit inside the viewport. */
async function overflows(page: Page) {
  return page.evaluate(() => {
    const form = document.querySelector('.item-form') as HTMLElement
    const rows = [form, ...Array.from(form.querySelectorAll('.form-row, .form-row > div, .folder-pick'))] as HTMLElement[]
    const problems: string[] = []
    for (const el of rows) {
      const name = el.className || el.tagName
      if (el.scrollHeight > el.clientHeight) problems.push(`${name} scrollHeight ${el.scrollHeight} > ${el.clientHeight}`)
      if (el.scrollWidth > el.clientWidth) problems.push(`${name} scrollWidth ${el.scrollWidth} > ${el.clientWidth}`)
    }
    for (const el of Array.from(form.querySelectorAll('*')) as HTMLElement[]) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) continue
      const outside = box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight
      if (outside) problems.push(`${el.tagName}.${el.className} outside the viewport`)
    }
    return problems
  })
}

for (const font of FONTS) for (const size of SIZES) {
  test.describe(`${font.name} at ${size.name}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height })
      await page.addInitScript(([key, name]) => localStorage.setItem(key, JSON.stringify({ version: 1, font: name })), [PREFS_KEY, font.name])
      await open(page, [])
      // The face must really be loaded and in use, or the check below would measure the fallback font.
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate((family) => document.fonts.check(`16px "${family}"`, 'aáñ'), font.family)).toBe(true)
      expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain(font.family)
      await page.keyboard.press('n')
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.getByRole('textbox', { name: 'Nota' }).fill('x'.repeat(NOTE_LIMIT))
    })

    test('with every error visible (no title, bad date, end without start) the form needs no scroll', async ({ page }) => {
      await page.getByRole('dialog').getByLabel('Fecha').fill('1800-01-01')
      await page.getByLabel('Hora de fin').fill('10:00')
      await page.getByRole('button', { name: 'Guardar' }).click()
      await expect(page.getByRole('alert')).toHaveCount(3)
      expect(await overflows(page)).toEqual([])
      await expect(page.getByText('00:00 = medianoche')).toBeVisible()
    })

    test('with the end error visible the form needs no scroll', async ({ page }) => {
      await page.getByLabel('Título').fill('Tarea')
      await page.getByLabel('Hora de inicio').fill('23:58')
      await page.getByLabel('Hora de fin').fill('00:00')
      await page.getByRole('button', { name: 'Guardar' }).click()
      await expect(page.getByRole('alert')).toHaveText('La tarea dura al menos 5 minutos.')
      expect(await overflows(page)).toEqual([])
      await expect(page.getByText('00:00 = medianoche')).toBeVisible()
    })
  })
}
