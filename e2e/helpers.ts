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

/**
 * Waits until nothing moves: no transition (grid weights, elastic hours, notes), no task sliding to its place, and no
 * carousel step (inside a step nothing transitions, so a step alone must be waited for), and no view/theme transition, so cells are not measured or
 * hit while moving.
 */
export const settled = (page: Page) =>
  page.waitForFunction(
    () =>
      !document.getAnimations().some((a) => a instanceof CSSTransition || a.playState === 'running') &&
      document.querySelector('.pager-track[data-stepping="true"]') === null &&
      // A view or theme switch is a View Transition: the page is a picture until it ends (nothing can be hit).
      !document.documentElement.hasAttribute('data-vt'),
  )

/** Waits until a month step (the 360 ms page turn) and any view switch are over: one month mounted, annotation layer back. */
export const monthSettled = (page: Page) =>
  page.waitForFunction(
    () => document.querySelector('.pager-track[data-stepping="true"]') === null && !document.documentElement.hasAttribute('data-vt'),
  )

/** Waits until the week carousel is still: no gesture followed, no step sliding, one pane of rows mounted. */
export const weeksSettled = (page: Page) =>
  page.waitForFunction(() => {
    const track = document.querySelector('.weeks-wrap .pager-track')
    return track !== null && track.getAttribute('data-stepping') === 'false' && track.getAnimations().length === 0 && !document.documentElement.hasAttribute('data-vt')
  })

/**
 * Starts recording whether the track in `viewport` follows a gesture: two panes mounted (the page and the neighbour
 * it reveals) and moved by an inline transform. Read it with `followed` once the gesture is over (timing-proof).
 */
export const watchFollow = (page: Page, viewport: string) =>
  page.evaluate((selector) => {
    const track = document.querySelector(`${selector} .pager-track`)!
    const w = window as unknown as { __followed: boolean }
    w.__followed = false
    new MutationObserver(() => {
      const isFollowing = track.querySelectorAll(':scope > .pager-pane').length === 2 && (track as HTMLElement).style.transform.includes('px')
      w.__followed ||= isFollowing
    }).observe(track, { attributes: true, attributeFilter: ['style'] })
  }, viewport)

export const followed = (page: Page) => page.evaluate(() => (window as unknown as { __followed: boolean }).__followed)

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
