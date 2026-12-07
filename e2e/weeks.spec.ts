import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { cell, open, settled } from './helpers'
import type { Seed } from './helpers'

// The band-to-row map ignores the day-name row and the gaps: a note may sit a few pixels off its row.
const NOTE_SLACK_PX = 12

// helpers.NOW is Tuesday 2026-11-24: its week is Mon 23 - Sun 29.
const SEEDS: Seed[] = [
  { id: 'meet', title: 'Reunión', date: '2026-11-24', start: '10:00', durationMin: 120 },
  { id: 'call', title: 'Llamada', date: '2026-11-24', start: '10:30', durationMin: 60 },
  { id: 'late', title: 'Cena', date: '2026-11-24', start: '23:00', durationMin: 60 },
  { id: 'free', title: 'Todo el día', date: '2026-11-24' },
  { id: 'next', title: 'Semana siguiente', date: '2026-12-01', start: '09:00' },
]

const switcher = (page: Page, name: string) => page.getByRole('group', { name: 'Vista' }).getByRole('button', { name, exact: true })
const weekBlock = (page: Page, title: string) => page.getByTestId('day-timeline').getByRole('button', { name: new RegExp(title) })

test.beforeEach(async ({ page }) => {
  await open(page, SEEDS)
})

test('the switcher shows the first row as the week of today and remembers the view after a reload', async ({ page }) => {
  await switcher(page, '2 sem').click()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(14)
  await expect(page.locator('[role="gridcell"]').first()).toHaveAttribute('data-date', '2026-11-23')
  await expect(switcher(page, '2 sem')).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(14)
})

test('hotkeys 1-4 change the view and are ignored in a text field', async ({ page }) => {
  await page.keyboard.press('4')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(21)
  await page.keyboard.press('2')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(7)
  await page.keyboard.press('1')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  await page.keyboard.press('n')
  await page.getByLabel('Título').fill('3')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
})

test('rows and columns follow their load, blocks follow their time (elastic hours) and overlapping ones sit side by side', async ({ page }) => {
  await page.keyboard.press('4')
  await settled(page)
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[role="gridcell"]')].map((c) => {
      const { height, width } = c.getBoundingClientRect()
      return { date: c.dataset.date, height: Math.round(height), width: Math.round(width) }
    }),
  )
  // Spec §6.2: the seven days of a row share one height; the busy week (23 Nov) is taller than the one with a
  // single task (30 Nov), itself taller than the empty one (7 Dec).
  const rows = [0, 1, 2].map((r) => boxes.slice(r * 7, r * 7 + 7))
  for (const row of rows) expect(new Set(row.map((b) => b.height)).size).toBe(1)
  expect(rows[0][0].height).toBeGreaterThan(rows[1][0].height)
  expect(rows[1][0].height).toBeGreaterThan(rows[2][0].height)
  // Spec §6.3: Tuesday (two side-by-side blocks) is wider than the empty Monday; equal loads, equal widths.
  expect(rows[0][1].width).toBeGreaterThan(rows[0][0].width)
  expect(rows[0][0].width).toBe(rows[0][6].width)
  const meet = await weekBlock(page, 'Reunión').boundingBox()
  const call = await weekBlock(page, 'Llamada').boundingBox()
  expect(meet && call && Math.abs(meet.y - call.y) > 0).toBe(true)
  expect(meet && call && (meet.x + meet.width <= call.x + 1 || call.x + call.width <= meet.x + 1)).toBe(true)
  // Elastic hours (spec §6.4): order is kept and the longer block of a row is the taller one, never a linear ratio.
  const late = await weekBlock(page, 'Cena').boundingBox()
  expect(meet && call && late && meet.y < call.y && call.y < late.y).toBe(true)
  expect(meet && call && meet.height > call.height).toBe(true)
  for (const box of [meet, call, late]) expect(box?.height).toBeGreaterThanOrEqual(15)
})

test('the all-day strip holds the untimed task and the whole day fits the cell without growing or scrolling', async ({ page }) => {
  await page.keyboard.press('4')
  await expect(cell(page, '2026-11-24').getByTestId('allday-strip')).toContainText('Todo el día')
  const day = (await cell(page, '2026-11-24').boundingBox())!
  const timeline = (await cell(page, '2026-11-24').locator('.day-timeline').boundingBox())!
  expect(timeline.y + timeline.height).toBeLessThanOrEqual(day.y + day.height + 0.5)
  expect(await cell(page, '2026-11-24').evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
  await expect(cell(page, '2026-11-24').getByTestId('task-block')).toHaveCount(4)
  await expect(page.locator('body')).not.toContainText('más')
})

test('the 00–24 preset reaches 00:00, 08–20 shortens the day, and the choice is remembered', async ({ page }) => {
  await page.keyboard.press('2')
  // The timeline always fills the cell (no scroll): the preset changes which hours it holds, not its height.
  const timeline = cell(page, '2026-11-24').locator('.day-timeline')
  const firstLine = () => timeline.locator('.hour-line').first().getAttribute('data-minute')
  await expect(timeline).toHaveAttribute('data-hours', '18')
  await page.getByRole('button', { name: '00–24' }).click()
  await expect(timeline).toHaveAttribute('data-hours', '24')
  expect(await firstLine()).toBe('0')
  await page.getByRole('button', { name: '08–20' }).click()
  await expect(timeline).toHaveAttribute('data-hours', '12')
  expect(await firstLine()).toBe('480')
  await page.getByRole('button', { name: '00–24' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: '00–24' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Ajustar a tareas' })).toHaveAttribute('aria-pressed', 'false')
})

test('a block opens the popover, Enter on the cell opens the day, and deleting removes the block', async ({ page }) => {
  await page.keyboard.press('3')
  await weekBlock(page, 'Cena').click()
  await expect(page.getByRole('dialog', { name: 'Cena' })).toBeVisible()
  await page.getByRole('button', { name: 'Borrar' }).click()
  await page.getByRole('button', { name: 'Sí, borrar' }).click()
  await expect(weekBlock(page, 'Cena')).toHaveCount(0)
  await cell(page, '2026-11-24').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.day-panel')).toBeVisible()
})

test('arrows stop at the visible edges (the wheel and the page keys step: see week-scroll.spec.ts)', async ({ page }) => {
  await page.keyboard.press('3')
  await cell(page, '2026-11-24').focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(cell(page, '2026-12-01')).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await expect(cell(page, '2026-12-06')).toBeFocused()
  expect(await page.locator('[role="gridcell"]').first().getAttribute('data-date')).toBe('2026-11-23')
})

test('annotating is unavailable in the week views, with an explanation', async ({ page }) => {
  await page.keyboard.press('2')
  const annotate = page.getByRole('button', { name: 'Modo anotar' })
  await expect(annotate).toBeDisabled()
  await expect(annotate).toHaveAttribute('title', /vista Mes/)
  await page.keyboard.press('a')
  await expect(page.getByRole('toolbar')).toHaveCount(0)
})

test('back to the month, the view is anchored on the month of the first row', async ({ page }) => {
  await page.keyboard.press('3')
  await page.keyboard.press('1')
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  await expect(page.locator('h1')).toContainText('Noviembre')
})

test('a 320x480 phone does not overflow in a week view and every switcher button is 24px or more', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await page.keyboard.press('3')
  const overflow = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    bar: [...document.querySelectorAll('.topbar > *')].map((el) => Math.round(el.getBoundingClientRect().right)),
  }))
  expect(overflow.page).toBeLessThanOrEqual(0)
  expect(Math.max(...overflow.bar)).toBeLessThanOrEqual(320)
  // Hidden visually, not from assistive tech: still the page heading, but a 1px clipped box.
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  expect((await page.locator('h1').boundingBox())?.width).toBeLessThanOrEqual(1)
  for (const button of await page.getByRole('group', { name: 'Vista' }).getByRole('button').all()) {
    const box = await button.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(24)
    expect(box?.height).toBeGreaterThanOrEqual(24)
  }
})

test('the grid is one Tab stop: after the focused day only its own tasks are reached, never a scroller', async ({ page }) => {
  await page.keyboard.press('4')
  await cell(page, '2026-11-24').focus()
  const inGrid = () => page.evaluate(() => document.activeElement?.closest('[role="grid"]') !== null)
  const own = await cell(page, '2026-11-24').getByTestId('task-block').count()
  expect(own).toBe(4)
  for (let i = 0; i < own; i++) {
    await page.keyboard.press('Tab')
    expect(await inGrid()).toBe(true)
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('task-block')
  }
  await page.keyboard.press('Tab')
  expect(await inGrid()).toBe(false)
})

test('a month note is drawn only over the week row of its own band, under the day colours', async ({ page }) => {
  await page.evaluate(() =>
    localStorage.setItem(
      'calendario-zoe:notes:v1:2026-11',
      JSON.stringify({ version: 1, strokes: [], postits: [{ id: 'p', x: 0.1, y: 0.7, w: 0.2, h: 0.04, text: 'Nota', color: 'amber' }] }),
    ),
  )
  await page.reload()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  await page.keyboard.press('4') // weeks of 23 Nov, 30 Nov and 7 Dec
  const note = page.locator('.week-annotations [data-postit-id="p"]')
  await expect(note).toHaveCount(1)
  const box = await note.boundingBox()
  const row = await cell(page, '2026-11-23').boundingBox()
  const other = await cell(page, '2026-12-07').boundingBox()
  expect(box && row && box.y >= row.y - NOTE_SLACK_PX && box.y + box.height <= row.y + row.height + NOTE_SLACK_PX).toBe(true)
  expect(box && other && box.y + box.height <= other.y).toBe(true)
  await page.keyboard.press('2') // one week: the week of the 24th, same band
  await expect(page.locator('.week-annotations [data-postit-id="p"]')).toHaveCount(1)
})

test('notes are painted under the blocks: a full-size post-it never covers a block', async ({ page }) => {
  await page.evaluate(() =>
    localStorage.setItem(
      'calendario-zoe:notes:v1:2026-11',
      JSON.stringify({ version: 1, strokes: [], postits: [{ id: 'big', x: 0, y: 0, w: 1, h: 1, text: 'Cubre todo', color: 'amber' }] }),
    ),
  )
  await page.reload()
  await expect(page.locator('[role="gridcell"]')).toHaveCount(42)
  await page.keyboard.press('2')
  await settled(page)
  await expect(page.locator('.week-annotations [data-postit-id="big"]')).toHaveCount(1)
  // The note layer ignores the pointer (none + inert); let it take hits so the paint order shows.
  await page.addStyleTag({ content: '.week-annotations, .week-annotations * { pointer-events: auto !important }' })
  await page.evaluate(() => document.querySelector('.week-annotations')?.removeAttribute('inert')) // inert also hides it from hit testing
  const block = weekBlock(page, 'Reunión')
  const box = await block.boundingBox()
  expect(box).not.toBeNull()
  const top = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-testid="task-block"]')?.textContent ?? '', {
    x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
    y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
  })
  expect(top).toContain('Reunión')
  const noteBox = await page.locator('.week-annotations [data-postit-id="big"]').boundingBox()
  expect(noteBox && box && noteBox.y < box.y + box.height && noteBox.y + noteBox.height > box.y).toBe(true) // it does overlap
})
