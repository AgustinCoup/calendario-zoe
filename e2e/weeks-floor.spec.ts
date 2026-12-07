import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, open, settled } from './helpers'
import type { Seed } from './helpers'

// A light week row keeps a floor (weekLayout `rowFloorsPx`): on a phone, in three weeks, a row with only all-day
// tasks next to two rows at the maximum weight still shows its day numbers, its whole strip and some timeline.
// helpers.NOW is Tuesday 2026-11-24: the rows are the weeks of Mon 23 Nov, 30 Nov and 7 Dec.

const pad = (n: number) => String(n).padStart(2, '0')
/** 25 back-to-back 5-minute tasks: a demand of 25 title lines, past what the maximum row weight asks for. */
const heavyDay = (date: string, prefix: string): Seed[] =>
  Array.from({ length: 25 }, (_, i) => ({ id: `${prefix}${i}`, title: `Tarea ${i}`, date, start: `${pad(8 + Math.floor((i * 5) / 60))}:${pad((i * 5) % 60)}`, durationMin: 5 }))
/** Three untimed tasks on one day: a strip of three lines (the most a strip draws) and no timed task in the row. */
const STRIP_ONLY: Seed[] = Array.from({ length: 3 }, (_, i) => ({ id: `s${i}`, title: `Sin hora ${i}`, date: '2026-12-09', order: i }))
const SEEDS = [...heavyDay('2026-11-25', 'a'), ...heavyDay('2026-12-02', 'b'), ...STRIP_ONLY]

/** Elements of the week grid that scroll or could, or whose content runs past their own box. */
const scrollersAndOverflow = (page: Page) =>
  page.evaluate(() => {
    const canScroll = (overflow: string) => overflow === 'auto' || overflow === 'scroll'
    const grid = document.querySelector<HTMLElement>('.weeks-grid')!
    const found = [...document.querySelectorAll<HTMLElement>('.weeks-grid, .weeks-grid *')]
      .filter((el) => {
        const style = getComputedStyle(el)
        return canScroll(style.overflowY) || canScroll(style.overflowX)
      })
      .map((el) => `scrolls: ${el.className}`)
    if (grid.scrollHeight > grid.clientHeight + 0.5) found.push(`grid overflows by ${grid.scrollHeight - grid.clientHeight}px`)
    const bottom = grid.getBoundingClientRect().bottom
    for (const day of document.querySelectorAll<HTMLElement>('.week-cell')) {
      const box = day.getBoundingClientRect()
      if (box.bottom > bottom + 0.5) found.push(`${day.dataset.date} past the grid`)
      for (const part of day.querySelectorAll('.allday-strip, .day-timeline')) {
        if (part.getBoundingClientRect().bottom > box.bottom + 0.5) found.push(`${day.dataset.date} ${part.className} past its cell`)
      }
    }
    return found
  })

test('on a phone, a strip-only row next to two heavy rows shows its whole strip and some timeline, nothing scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await open(page, SEEDS)
  await page.keyboard.press('4')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(21)
  await settled(page)

  const light = cell(page, '2026-12-09')
  const lightBox = (await light.boundingBox())!
  const chips = light.getByTestId('allday-strip').getByTestId('task-block')
  await expect(chips).toHaveCount(3)
  for (const chip of await chips.all()) {
    const box = (await chip.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(lightBox.y - 0.5)
    expect(box.y + box.height).toBeLessThanOrEqual(lightBox.y + lightBox.height + 0.5)
  }
  const strip = (await light.getByTestId('allday-strip').boundingBox())!
  const stripChips = await chips.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().bottom))
  for (const chipBottom of stripChips) expect(chipBottom).toBeLessThanOrEqual(strip.y + strip.height + 0.5)
  expect((await light.locator('.day-timeline').boundingBox())!.height).toBeGreaterThan(0)
  await expect(light.locator('.day-num')).toBeVisible()

  expect(await scrollersAndOverflow(page)).toEqual([])
  // The heavy rows still take more of the height than the light one.
  for (const heavy of ['2026-11-25', '2026-12-02']) {
    expect((await cell(page, heavy).boundingBox())!.height).toBeGreaterThan(lightBox.height)
  }
})
