import type { Locator, Page } from '@playwright/test'

export const STORAGE_KEY = 'calendario-zoe:items:v2'
export const STORAGE_KEY_V1 = 'calendario-zoe:items:v1'
export const MIGRATION_BACKUP_KEY = 'calendario-zoe:items:migration-backup-v1'
const GENERAL = { id: 'general', name: 'General', color: '#c2b28e', createdAt: 0 }
export const NOW = new Date('2026-11-24T10:00:00')

export interface Seed {
  id: string
  title: string
  date: string | null
  note?: string
  folderId?: string
  order?: number
  start?: string
  durationMin?: number
  done?: boolean
}

const toItem = (s: Seed, i: number) => ({ folderId: 'general', done: false, createdAt: i + 1, ...s })

export async function open(page: Page, seeds: Seed[], extraFolders: object[] = []) {
  await page.clock.setFixedTime(NOW)
  const doc = JSON.stringify({ version: 2, folders: [GENERAL, ...extraFolders], items: seeds.map(toItem) })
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

/** Waits until a month step (the 360 ms page turn) is over: one month mounted, annotation layer back. */
export const monthSettled = (page: Page) =>
  page.waitForFunction(() => document.querySelector('.pager-track[data-stepping="true"]') === null)

/** Waits until a week step (the short entry animation of the rows) is over. */
export const weeksSettled = (page: Page) =>
  page.waitForFunction(() => (document.querySelector('.weeks-wrap')?.getAnimations().length ?? 0) === 0)

/** The Monday in the first row of the week views. */
export const firstRowDate = (page: Page) => page.locator('[role="gridcell"]').first().getAttribute('data-date')

export const cell = (page: Page, date: string) => page.locator(`[role="gridcell"][data-date="${date}"]`)

/** Presses Tab until `target` has focus, like a keyboard-only user (never a programmatic focus). */
export async function tabTo(page: Page, target: Locator, maxTabs = 30) {
  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return
  }
  throw new Error(`Tab never reached ${target}`)
}
