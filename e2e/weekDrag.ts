import { expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { STORAGE_KEY, cell, open, settled } from './helpers'

/** Shared by the week drag specs (weeks-drag, weeks-precision). */
export const DRAG_STEPS = 12
export const MAX_ARROW_PRESSES = 12
/** Pixels a pointer press must travel before it stretches a block (a smaller move is a click). */
const PAST_CLICK_PX = 20

export const storedItem = (page: Page, id: string) =>
  page.evaluate(
    ([key, itemId]) => JSON.parse(localStorage.getItem(key) ?? '{}').items.find((i: { id: string }) => i.id === itemId),
    [STORAGE_KEY, id],
  )

export const block = (page: Page, date: string, id: string) => cell(page, date).locator(`[data-item-id="${id}"]`)

/** View keys: '2' one week (5-minute step), '3' two weeks (15), '4' three weeks (an hour). */
export async function openWeek(page: Page, seeds: Parameters<typeof open>[1], viewKey: '2' | '3' | '4' = '2') {
  await open(page, seeds)
  await page.keyboard.press(viewKey)
  await expect(page.locator('[role="gridcell"]')).toHaveCount(7 * (Number(viewKey) - 1))
  await settled(page)
}

/** How many hours a day's timeline shows (its `data-hours`). */
export const hoursShown = (page: Page, date: string) => cell(page, date).locator('.day-timeline').getAttribute('data-hours')

/**
 * Client y where a day's timeline draws `minutes` since midnight: its hour line, or between the two around it.
 * Hours are elastic (spec §6.4), so this is exact on a whole hour and inside an hour without tasks in its row
 * (spread evenly); the tests aim there.
 */
export async function yAt(page: Page, date: string, minutes: number) {
  return cell(page, date).locator('.day-timeline').evaluate((el, m) => {
    const lineY = (minute: number) => el.querySelector(`.hour-line[data-minute="${minute}"]`)?.getBoundingClientRect().top
    const hour = Math.floor(m / 60) * 60
    const [from, to] = [lineY(hour), lineY(hour + 60)]
    if (from === undefined) throw new Error(`no ${hour} line on the timeline`)
    return to === undefined ? from : from + ((to - from) * (m - hour)) / 60
  }, minutes)
}

/**
 * Presses a timed block's bottom handle and moves past the click threshold: the stretch is on. Returns how far
 * (px) the pointer sits from the block's drawn end, so `moveEndTo` can put that end on a given time.
 */
export async function pressHandle(page: Page, date: string, id: string) {
  const target = block(page, date, id)
  const handle = target.locator('.resize-handle')
  await handle.hover()
  const box = (await handle.boundingBox())!
  const bottom = (await target.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.down()
  await page.mouse.move(x, y + PAST_CLICK_PX, { steps: DRAG_STEPS })
  return { x, grab: y - (bottom.y + bottom.height) }
}

/** During a stretch: moves the pointer so the block's end is drawn at `minutes` on the timeline as it is NOW. */
export async function moveEndTo(page: Page, date: string, minutes: number, press: { x: number; grab: number }) {
  await page.mouse.move(press.x, (await yAt(page, date, minutes)) + press.grab, { steps: DRAG_STEPS })
}

/** A real pointer drag that grabs the block at its centre and releases with the BLOCK's top at `topY`. */
export async function dragBlockTo(page: Page, source: Locator, target: Locator, topY: number) {
  await source.hover()
  const box = (await source.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, topY + box.height / 2, { steps: DRAG_STEPS })
  await page.mouse.up()
}

export const announcement = (page: Page) => page.locator('[role="status"]').last()

/** Same as drag.spec's helper: waits for each announcement so no key is lost before dnd-kit listens. */
export async function arrowUntil(page: Page, key: string, text: RegExp) {
  await expect(announcement(page)).toContainText('sobre')
  await page.evaluate(() => new Promise<void>((done) => setTimeout(done, 0)))
  for (let i = 0; i < MAX_ARROW_PRESSES; i++) {
    const before = (await announcement(page).textContent()) ?? ''
    const boxBefore = JSON.stringify(await page.getByTestId('drag-preview').boundingBox())
    await page.keyboard.press(key)
    // A press always moves the preview; the announcement changes only when the target does. A lifted chip that
    // overlaps its own folder tab is "over" that tab already, and its first jump lands on the tab's centre.
    await expect
      .poll(async () => ((await announcement(page).textContent()) ?? '') !== before || JSON.stringify(await page.getByTestId('drag-preview').boundingBox()) !== boxBefore)
      .toBe(true)
    // The live region may trail the move by a frame: give it a moment before judging, or the next press would overshoot.
    await expect(announcement(page)).not.toHaveText(before, { timeout: 500 }).catch(() => undefined)
    if (text.test((await announcement(page).textContent()) ?? '')) return
  }
  throw new Error(`never announced ${text} after ${MAX_ARROW_PRESSES} presses of ${key}`)
}
