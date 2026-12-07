import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { cell, open, settled, weeksSettled } from './helpers'
import type { Seed } from './helpers'
import { DRAG_STEPS, block, storedItem, yAt } from './weekDrag'

// The layout animations (spec tanda 3 §9.2-9.3); the opening ones, embers and the switch are in animations.spec.ts.
const TODAY = '2026-11-24'
const switchButton = (page: Page) => page.getByRole('button', { name: /^Animaciones:/ })

async function addTaskOn(page: Page, date: string) {
  await page.keyboard.press('n')
  const form = page.getByRole('dialog')
  await form.getByLabel('Título').fill('Nueva')
  await form.getByLabel('Fecha').fill(date)
  await form.getByRole('button', { name: 'Guardar' }).click()
}

/*
 * Spec tanda 3 §9.2-9.3: layout changes and drops. Deterministic: every script slide (Element.animate) and every
 * CSS transition that starts (transitionrun) is recorded as it starts, with the element's place at that moment;
 * the end state is read once no animation runs on the element any more.
 */
interface Slide {
  id: string | null
  from: string
  /** The element's layout box when the slide began (the slide's end point). */
  x: number
  y: number
}
interface Run {
  prop: string
  cls: string
  /** The carousel's state when the transition began, for what runs inside it (null outside it). */
  stepping: string | null
}

const recordSlides = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __slides: Slide[] }
    w.__slides = []
    const animate = Element.prototype.animate
    Element.prototype.animate = function (this: Element, keyframes, options) {
      const first = Array.isArray(keyframes) ? keyframes[0] : undefined
      const box = this.getBoundingClientRect()
      w.__slides.push({ id: this.getAttribute('data-item-id'), from: String(first?.transform ?? ''), x: box.left, y: box.top })
      return animate.call(this, keyframes, options)
    }
  })
const slides = async (page: Page): Promise<Slide[]> =>
  (await page.evaluate(() => (window as unknown as { __slides: Slide[] }).__slides)).filter((s) => s.id !== null)

const recordTransitions = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __runs: Run[] }
    w.__runs = []
    document.addEventListener(
      'transitionrun',
      (e) => {
        const track = (e.target as Element).closest('.pager-track')
        const stepping = track?.getAttribute('data-stepping') ?? null
        w.__runs.push({ prop: e.propertyName, cls: (e.target as Element).getAttribute('class') ?? '', stepping })
      },
      true,
    )
  })
const runs = (page: Page) => page.evaluate(() => (window as unknown as { __runs: Run[] }).__runs)

/** A real pointer drag: press, travel in steps, note where the preview is, release. Returns the preview's box. */
async function dropAt(page: Page, source: Locator, x: number, y: number) {
  await source.hover()
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: DRAG_STEPS })
  const preview = (await page.getByTestId('drag-preview').boundingBox())!
  await page.mouse.up()
  return preview
}

/** The shift a slide starts from, `translate(Xpx, Ypx)`. */
const shiftOf = (slide: Slide) => {
  const [, x, y] = /translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\)/.exec(slide.from) ?? []
  return { x: Number(x), y: Number(y) }
}
const stillAt = (target: Locator) => target.evaluate((el) => el.getAnimations().length === 0 && getComputedStyle(el).transform === 'none')

const MONTH_SEEDS: Seed[] = [
  { id: 'm1', title: 'Mover', date: TODAY },
  { id: 'm2', title: 'Vecina', date: TODAY },
  { id: 'm3', title: 'Allí', date: '2026-11-26' },
]
const WEEK_SEEDS: Seed[] = [
  { id: 'w1', title: 'Mover', date: '2026-11-24', start: '10:00', durationMin: 60 },
  { id: 'w2', title: 'Quieta', date: '2026-11-24', start: '16:00', durationMin: 60 },
]

test.describe('layout changes and drops, with motion allowed (spec §9.2-9.3)', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await recordSlides(page)
  })

  test('a task dropped on another day slides from the drop point to its place, and the neighbour it leaves slides up', async ({ page }) => {
    await open(page, MONTH_SEEDS)
    const target = (await cell(page, '2026-11-26').boundingBox())!
    const preview = await dropAt(page, cell(page, TODAY).locator('[data-item-id="m1"]'), target.x + target.width / 2, target.y + target.height * 0.7)
    const moved = cell(page, '2026-11-26').locator('[data-item-id="m1"]')
    await expect(moved).toBeVisible()

    const dropped = (await slides(page)).find((s) => s.id === 'm1')!
    expect(dropped).toBeDefined()
    // It started exactly where the preview was let go.
    expect(dropped.x + shiftOf(dropped).x).toBeCloseTo(preview.x, 0)
    expect(dropped.y + shiftOf(dropped).y).toBeCloseTo(preview.y, 0)
    // The neighbour that took its place slides up; one slide each.
    const neighbour = (await slides(page)).filter((s) => s.id === 'm2')
    expect(neighbour).toHaveLength(1)
    expect(shiftOf(neighbour[0]).y).toBeGreaterThan(0)

    // Final state: no motion left, the task in its new day, inside the cell, and saved there.
    await expect.poll(() => stillAt(moved)).toBe(true)
    await settled(page)
    const [box, day] = [(await moved.boundingBox())!, (await cell(page, '2026-11-26').boundingBox())!]
    expect(box.y).toBeGreaterThanOrEqual(day.y)
    expect(box.y + box.height).toBeLessThanOrEqual(day.y + day.height)
    await expect.poll(async () => (await storedItem(page, 'm1')).date).toBe('2026-11-26')
  })

  test('in the weeks, a block dropped on another day slides from the drop point and ends on its hour', async ({ page }) => {
    await open(page, WEEK_SEEDS)
    await page.keyboard.press('2')
    await settled(page)
    const source = block(page, '2026-11-24', 'w1')
    const height = (await source.boundingBox())!.height
    const day = (await cell(page, '2026-11-26').boundingBox())!
    const preview = await dropAt(page, source, day.x + day.width / 2, (await yAt(page, '2026-11-26', 14 * 60)) + height / 2)
    const moved = block(page, '2026-11-26', 'w1')
    await expect(moved).toBeVisible()

    const dropped = (await slides(page)).find((s) => s.id === 'w1')!
    expect(dropped).toBeDefined()
    expect(dropped.x + shiftOf(dropped).x).toBeCloseTo(preview.x, 0)
    expect(dropped.y + shiftOf(dropped).y).toBeCloseTo(preview.y, 0)

    await expect.poll(() => stillAt(moved)).toBe(true)
    await settled(page)
    await expect.poll(async () => (await storedItem(page, 'w1')).start).toBe('14:00')
    expect((await moved.boundingBox())!.y).toBeCloseTo(await yAt(page, '2026-11-26', 14 * 60), 0)
  })

  test('adding a task animates the week rows and the elastic hours, and they end where the load puts them', async ({ page }) => {
    await open(page, WEEK_SEEDS)
    await page.keyboard.press('4')
    await settled(page)
    await recordTransitions(page)
    await addTaskOn(page, '2026-12-02')
    await expect(cell(page, '2026-12-02').getByText('Nueva')).toBeVisible()
    await expect.poll(async () => (await runs(page)).map((r) => `${r.cls.split(' ').at(-1)}:${r.prop}`)).toEqual(
      expect.arrayContaining(['weeks-grid:grid-template-rows']),
    )
    await settled(page)
    // The rows ended on the new load: the row with the new strip task is now taller than the empty third one.
    const [busy, empty] = [(await cell(page, '2026-12-02').boundingBox())!, (await cell(page, '2026-12-09').boundingBox())!]
    expect(busy.height).toBeGreaterThan(empty.height)
  })

  test('another range glides the hour lines and the blocks to their new heights', async ({ page }) => {
    await open(page, WEEK_SEEDS)
    await page.keyboard.press('2')
    await settled(page)
    await recordTransitions(page)
    await page.getByRole('button', { name: '00–24' }).click()
    await expect.poll(async () => (await runs(page)).filter((r) => r.prop === 'top').map((r) => r.cls.split(' ')[0])).toEqual(
      expect.arrayContaining(['hour-line', 'hour-tick', 'task']),
    )
    await settled(page)
    // Final state: the block sits on its 10:00 line of the new range.
    expect((await block(page, '2026-11-24', 'w1').boundingBox())!.y).toBeCloseTo(await yAt(page, '2026-11-24', 10 * 60), 0)
  })

  test('opening the weeks places rows, hour lines and blocks at once: nothing glides in from an unmeasured layout', async ({ page }) => {
    await open(page, WEEK_SEEDS)
    await recordTransitions(page)
    await page.keyboard.press('2')
    await expect(block(page, '2026-11-24', 'w1')).toBeVisible()
    // Two frames after the rows are measured, nothing has started to move inside the week grid.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))))
    expect((await runs(page)).filter((r) => ['top', 'height', 'grid-template-rows', 'grid-template-columns'].includes(r.prop))).toEqual([])
  })

  test('a week step never morphs the rows while it slides; the Fit hours that settle with it glide afterwards', async ({ page }) => {
    // Fit: the week of 23 Nov needs 10:00-17:00, the week of 30 Nov an early 03:00 task.
    await open(page, [...WEEK_SEEDS, { id: 'e', title: 'Temprano', date: '2026-12-02', start: '03:00', durationMin: 60 }])
    await page.keyboard.press('2')
    await page.getByRole('button', { name: 'Ajustar a tareas' }).click()
    await settled(page)
    await recordTransitions(page)
    // Each pane keeps the viewport's height while the two slide (the track holds both, it never squeezes them).
    await page.evaluate(() => {
      const w = window as unknown as { __panes: number[][] }
      w.__panes = []
      const track = document.querySelector('.weeks-wrap .pager-track')!
      new MutationObserver(() => w.__panes.push([...track.querySelectorAll(':scope > .pager-pane')].map((p) => Math.round(p.getBoundingClientRect().height)))).observe(track, { childList: true })
    })
    const viewport = Math.round((await page.locator('.weeks-wrap').boundingBox())!.height)
    await page.getByRole('button', { name: 'Semana siguiente' }).click()
    await weeksSettled(page)
    const panes = await page.evaluate(() => (window as unknown as { __panes: number[][] }).__panes)
    expect(panes[0]).toEqual([viewport, viewport])
    // The new hours: the early block (drawn pinned at the old range's top edge during the slide) glides to 03:00.
    await expect.poll(async () => (await runs(page)).some((r) => r.cls.startsWith('task') && r.prop === 'top')).toBe(true)
    expect((await runs(page)).filter((r) => r.stepping === 'true')).toEqual([])
    await settled(page)
    expect((await block(page, '2026-12-02', 'e').boundingBox())!.y).toBeCloseTo(await yAt(page, '2026-12-02', 3 * 60), 0)
  })
})

test.describe('layout changes and drops with the animation switch off', () => {
  test('a drop and a new task change the layout at once: no slide, no transition', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await recordSlides(page)
    await open(page, MONTH_SEEDS)
    await switchButton(page).click() // activadas
    await switchButton(page).click() // desactivadas
    await recordTransitions(page)
    const target = (await cell(page, '2026-11-26').boundingBox())!
    await dropAt(page, cell(page, TODAY).locator('[data-item-id="m1"]'), target.x + target.width / 2, target.y + target.height * 0.7)
    await expect(cell(page, '2026-11-26').locator('[data-item-id="m1"]')).toBeVisible()
    await page.keyboard.press('4')
    await expect(page.locator('[role="gridcell"]')).toHaveCount(21)
    await addTaskOn(page, '2026-12-02')
    await expect(cell(page, '2026-12-02').getByText('Nueva')).toBeVisible()
    expect(await slides(page)).toEqual([])
    expect(await runs(page)).toEqual([])
  })
})

