import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, open, settled, tabTo, weeksSettled } from './helpers'
import type { Seed } from './helpers'
import { DRAG_STEPS, announcement, block, dragBlockTo, openWeek, storedItem, yAt } from './weekDrag'

// Spec tanda 3 §6.1, §6.4, §6.7: week cells never scroll, hours are elastic per row, the all-day strip has a "+N más".
// helpers.NOW is Tuesday 2026-11-24: the first row is Mon 23 Nov.

const pad = (n: number) => String(n).padStart(2, '0')
const LONG = 'una tarea con un título bastante largo que no cabe'
/** Review Focus 3: 30 overlapping tasks in one hour of one day, plus 8 all-day tasks. */
const CROWD: Seed[] = [
  ...Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, title: `${i} ${LONG}`, date: '2026-11-25', start: `09:${pad((i * 2) % 56)}`, durationMin: 5 })),
  ...Array.from({ length: 8 }, (_, i) => ({ id: `d${i}`, title: `Sin hora ${i} ${LONG}`, date: '2026-11-25', order: i })),
]

/** Elements in week cells that scroll or could: scrollable overflow, or content past their box behind it. */
const scrollers = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.week-cell, .week-cell *')]
      .filter((el) => {
        const style = getComputedStyle(el)
        const canScroll = (overflow: string) => overflow === 'auto' || overflow === 'scroll'
        return (
          (canScroll(style.overflowY) && el.scrollHeight > el.clientHeight) ||
          (canScroll(style.overflowX) && el.scrollWidth > el.clientWidth) ||
          canScroll(style.overflowY) ||
          canScroll(style.overflowX)
        )
      })
      .map((el) => el.className),
  )

/** Parts of a cell (its strip and timeline) that end below the cell's own bottom edge. */
const overflowing = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.week-cell')].flatMap((day) => {
      const bottom = day.getBoundingClientRect().bottom
      return [...day.querySelectorAll('.allday-strip, .day-timeline')]
        .filter((part) => part.getBoundingClientRect().bottom > bottom + 0.5)
        .map((part) => `${day.dataset.date} ${part.className}`)
    }),
  )

test('a crowded week on a small viewport: no scroll in 1, 2 and 3 weeks, nothing past the cell, titles cut', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await open(page, CROWD)
  for (const key of ['2', '3', '4']) {
    await page.keyboard.press(key)
    await expect(page.locator('[role="gridcell"]')).toHaveCount(7 * (Number(key) - 1))
    await settled(page)
    expect(await scrollers(page), `view ${key}`).toEqual([])
    expect(await overflowing(page), `view ${key}`).toEqual([])
    // Every task of the crowded hour is drawn inside the timeline.
    const timeline = (await cell(page, '2026-11-25').locator('.day-timeline').boundingBox())!
    const blocks = await cell(page, '2026-11-25').locator('.day-timeline [data-testid="task-block"]').evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
    )
    expect(blocks).toHaveLength(30)
    for (const box of blocks) {
      expect(box.top).toBeGreaterThanOrEqual(timeline.y - 0.5)
      expect(box.bottom).toBeLessThanOrEqual(timeline.y + timeline.height + 0.5)
    }
    // Long titles are cut with an ellipsis, never wrapped out of the block; the name keeps the whole title.
    const title = cell(page, '2026-11-25').locator('[data-item-id="c0"] .task-title')
    expect(await title.evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis')
    expect(await title.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
    await expect(block(page, '2026-11-25', 'c0')).toHaveAccessibleName(new RegExp(LONG))
    // The all-day strip: two chips and "+6 más".
    await expect(cell(page, '2026-11-25').getByTestId('allday-strip').getByTestId('task-block')).toHaveCount(2)
    await expect(cell(page, '2026-11-25').getByRole('button', { name: '+6 más' })).toBeVisible()
    // Spec §6.2-6.3: the crowded row clearly grows (at least twice an empty row) and its weekday is the widest.
    const crowded = (await cell(page, '2026-11-25').boundingBox())!
    const thursday = (await cell(page, '2026-11-26').boundingBox())!
    expect(crowded.width).toBeGreaterThanOrEqual(1.5 * thursday.width)
    for (const other of ['2026-12-02', '2026-12-09'].slice(0, Number(key) - 2)) {
      expect(crowded.height, `view ${key}`).toBeGreaterThanOrEqual(2 * (await cell(page, other).boundingBox())!.height)
    }
  }
})

test('the folder filter resizes the rows: only the visible tasks count', async ({ page }) => {
  const work = Array.from({ length: 12 }, (_, i) => ({ id: `w${i}`, title: 'Trabajo', date: '2026-12-02', start: `08:${pad(i * 5)}`, durationMin: 5, folderId: 'work' }))
  await open(page, [...work, { id: 'g', title: 'General', date: '2026-11-24', start: '10:00' }], [{ id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }])
  await page.keyboard.press('3')
  await settled(page)
  const heights = async () => [(await cell(page, '2026-11-24').boundingBox())!.height, (await cell(page, '2026-12-02').boundingBox())!.height]
  const [general, crowded] = await heights()
  expect(crowded).toBeGreaterThan(general)
  await page.locator('[data-folder-tab="general"]').click()
  await expect(cell(page, '2026-12-02').getByTestId('task-block')).toHaveCount(0)
  await settled(page)
  const [shown, emptied] = await heights()
  expect(emptied).toBeLessThan(shown)
})

test.describe('on the clock-change Sunday', () => {
  test.use({ timezoneId: 'Europe/Madrid' })

  test('the 25-hour Sunday (25 Oct 2026) draws its hours like any other day of the row', async ({ page }) => {
    const twin = (date: string, id: string): Seed[] => [
      { id: `${id}1`, title: 'Madrugada', date, start: '02:00', durationMin: 60 },
      { id: `${id}2`, title: 'Corta', date, start: '03:00', durationMin: 15 },
    ]
    await openWeek(page, [...twin('2026-10-24', 's'), ...twin('2026-10-25', 'd')], '2')
    await page.getByRole('button', { name: '00–24' }).click()
    for (let i = 0; i < 5; i++) {
      await page.getByRole('button', { name: 'Semana anterior' }).click()
      await weeksSettled(page)
    }
    await expect(cell(page, '2026-10-25')).toBeVisible()
    const lines = (date: string) =>
      cell(page, date).locator('.hour-line').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top * 10) / 10))
    // 24 hours, 25 lines, at the same heights as on Saturday: no 23- or 25-hour artefact.
    expect(await lines('2026-10-25')).toHaveLength(25)
    expect(await lines('2026-10-25')).toEqual(await lines('2026-10-24'))
    for (const [sat, sun] of [['s1', 'd1'], ['s2', 'd2']]) {
      const a = (await block(page, '2026-10-24', sat).boundingBox())!
      const b = (await block(page, '2026-10-25', sun).boundingBox())!
      expect([b.y, b.height]).toEqual([a.y, a.height])
    }
  })
})

test('one hour sits at one height across the seven days of a row', async ({ page }) => {
  await openWeek(page, [
    { id: 'a', title: 'Corta', date: '2026-11-24', start: '10:00', durationMin: 5 },
    { id: 'b', title: 'Otra', date: '2026-11-27', start: '10:05', durationMin: 5 },
    { id: 'c', title: 'Tarde', date: '2026-11-29', start: '18:00', durationMin: 120 },
  ])
  const days = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']
  for (const minute of [7 * 60, 11 * 60, 19 * 60]) {
    const tops = await Promise.all(days.map((d) => yAt(page, d, minute)))
    expect(new Set(tops).size, `${minute}`).toBe(1)
  }
  // The 5-minute blocks get a title line (16 px).
  expect((await block(page, '2026-11-24', 'a').boundingBox())!.height).toBeGreaterThanOrEqual(15.5)
})

test('a pointer drop on the drawn 14:00 line of an elastic row lands at 14:00 (two weeks: 15-minute step)', async ({ page }) => {
  // A crowded morning stretches 08:00-10:00 in the first row: 14:00 is not where linear hours would put it.
  const morning: Seed[] = Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, title: `M${i}`, date: '2026-11-23', start: `${pad(8 + Math.floor(i / 4))}:${pad((i % 4) * 15)}`, durationMin: 5 }))
  await openWeek(page, [...morning, { id: 't1', title: 'Mover', date: '2026-11-24', start: '18:00', durationMin: 60 }], '3')
  const timeline = (await cell(page, '2026-11-26').locator('.day-timeline').boundingBox())!
  const linear = timeline.y + ((14 * 60 - 360) / 1080) * timeline.height
  const line = await yAt(page, '2026-11-26', 14 * 60)
  expect(Math.abs(line - linear)).toBeGreaterThan(5)
  await dragBlockTo(page, block(page, '2026-11-24', 't1'), cell(page, '2026-11-26'), line)
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-26')
  expect((await storedItem(page, 't1')).start).toBe('14:00')
})

test('a keyboard drag moves its preview on every step of an elastic row', async ({ page }) => {
  const morning: Seed[] = Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, title: `M${i}`, date: '2026-11-25', start: `10:${pad(i * 5)}`, durationMin: 5 }))
  await openWeek(page, [...morning, { id: 't1', title: 'Mover', date: '2026-11-24', start: '10:00', durationMin: 30 }])
  await tabTo(page, block(page, '2026-11-24', 't1'))
  await page.keyboard.press('m')
  await expect(announcement(page)).toContainText('sobre')
  await page.evaluate(() => new Promise<void>((done) => setTimeout(done, 0)))
  const preview = page.getByTestId('drag-preview')
  let before = (await preview.boundingBox())!.y
  for (const expected of ['10:05', '10:10', '10:15', '10:20']) {
    await page.keyboard.press('ArrowDown')
    await expect(announcement(page)).toContainText(`martes 24 de noviembre, ${expected}`)
    await expect.poll(async () => (await preview.boundingBox())!.y).toBeGreaterThan(before)
    before = (await preview.boundingBox())!.y
  }
  await page.keyboard.press('Escape')
})

test('"+N más" in an all-day strip opens the day panel, as in the month', async ({ page }) => {
  await openWeek(page, Array.from({ length: 4 }, (_, i) => ({ id: `u${i}`, title: `Sin hora ${i}`, date: '2026-11-24', order: i })))
  const strip = cell(page, '2026-11-24').getByTestId('allday-strip')
  await expect(strip.getByTestId('task-block')).toHaveCount(2)
  await strip.getByRole('button', { name: '+2 más' }).click()
  await expect(page.locator('.day-panel')).toBeVisible()
  await expect(page.locator('.day-panel')).toContainText('Sin hora 3')
  await page.keyboard.press('Escape')
  await expect(page.locator('.day-panel')).toHaveCount(0)
  await expect(strip.getByRole('button', { name: '+2 más' })).toBeFocused()
})

test('an over-demanded row keeps every hour: lines strictly in order, a drop at the bottom is 23:00, one on a free line lands there', async ({ page }) => {
  // Tall rows (3 weeks at 1400 px) so a free hour is a few px; two crowded hours in the first row still over-demand it.
  await page.setViewportSize({ width: 1280, height: 1400 })
  const second: Seed[] = CROWD.slice(0, 30).map((s, i) => ({ ...s, id: `e${i}`, date: '2026-11-27', start: `15:${s.start!.slice(3)}` }))
  const movers: Seed[] = ['t1', 't2'].map((id, i) => ({ id, title: 'Mover', date: '2026-11-24', start: `${10 + 2 * i}:00`, durationMin: 60 }))
  await open(page, [...CROWD, ...second, ...movers])
  await page.keyboard.press('4')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(21)
  await settled(page)
  const timeline = (await cell(page, '2026-11-26').locator('.day-timeline').boundingBox())!
  const tops = await cell(page, '2026-11-26').locator('.hour-line').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
  for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1])
  // Over-demanded: a free hour is shorter than a linear one, yet not gone.
  const freeHour = (await yAt(page, '2026-11-26', 19 * 60)) - (await yAt(page, '2026-11-26', 18 * 60))
  expect(freeHour).toBeLessThan(timeline.height / 18)
  expect(freeHour).toBeGreaterThan(1)
  // Blocks are thin in this row (their bottom 6 px is the resize handle): grab them by their top edge.
  const dragByTop = async (id: string, date: string, topY: number) => {
    const source = block(page, '2026-11-24', id)
    const box = (await source.boundingBox())!
    const to = (await cell(page, date).locator('.day-timeline').boundingBox())!
    await source.hover({ position: { x: box.width / 2, y: 1 } })
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, topY + 1, { steps: DRAG_STEPS })
    await page.mouse.up()
  }
  // Released with its top just above the timeline's bottom: the last hour.
  await dragByTop('t1', '2026-11-26', timeline.y + timeline.height - 2)
  await expect.poll(async () => (await storedItem(page, 't1')).date).toBe('2026-11-26')
  expect((await storedItem(page, 't1')).start).toBe('23:00')
  // The drop changed the rows' load: their hours glide to the new scale (spec §9.2). Aim once they are there.
  await settled(page)
  await dragByTop('t2', '2026-11-28', await yAt(page, '2026-11-28', 18 * 60))
  await expect.poll(async () => (await storedItem(page, 't2')).date).toBe('2026-11-28')
  expect((await storedItem(page, 't2')).start).toBe('18:00')
})
