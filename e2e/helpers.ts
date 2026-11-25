import type { Locator, Page } from '@playwright/test'

export const STORAGE_KEY = 'calendario-zoe:items:v1'
export const NOW = new Date('2026-11-24T10:00:00')

export interface Seed {
  id: string
  title: string
  date: string | null
  priority?: 'high' | 'medium' | 'low'
  note?: string
}

const toItem = (s: Seed, i: number) => ({ priority: 'medium', done: false, createdAt: i + 1, ...s })

export async function open(page: Page, seeds: Seed[]) {
  await page.clock.setFixedTime(NOW)
  const doc = JSON.stringify({ version: 1, items: seeds.map(toItem) })
  // Seed once: a reload must keep what the drag saved.
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value)
    },
    [STORAGE_KEY, doc],
  )
  await page.goto('/')
  await settled(page)
}

/** Waits until the grid's weight transition (0.5 s) is over, so cells are not measured or hit while moving. */
export const settled = (page: Page) =>
  page.waitForFunction(() => !document.getAnimations().some((a) => a instanceof CSSTransition))

export const cell = (page: Page, date: string) => page.locator(`[role="gridcell"][data-date="${date}"]`)

/** Presses Tab until `target` has focus, like a keyboard-only user (never a programmatic focus). */
export async function tabTo(page: Page, target: Locator, maxTabs = 30) {
  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return
  }
  throw new Error(`Tab never reached ${target}`)
}
