import type { Item } from '../../domain/types'

/** The fire front climbs the block, then the ash falls: about 1.1 s in all (spec 12b). */
export const BURN_MS = 600
export const ASH_MS = 500
/** More tasks than this vanish without a ghost. */
export const MAX_BURN_GHOSTS = 6
/** Ash particles alive at once, across all ghosts. */
export const MAX_PARTICLES = 60

export interface BurnSnapshot {
  title: string
  color: string
  textColor: string
}

export interface BurnTarget {
  rect: DOMRect
  snapshot: BurnSnapshot
}

const TASK_SELECTOR = '[data-item-id], [data-tray-id]'
const idOf = (el: HTMLElement): string | undefined => el.dataset.itemId ?? el.dataset.trayId

/** What the user sees right now of each rendered task (month block, strip chip, day-panel row): read BEFORE the delete. */
export function collectBurnTargets(items: readonly Pick<Item, 'id' | 'title'>[], preferred?: HTMLElement | null): BurnTarget[] {
  const titles = new Map(items.map((item) => [item.id, item.title]))
  const chosen = new Map<string, HTMLElement>()
  for (const el of document.querySelectorAll<HTMLElement>(TASK_SELECTOR)) {
    const id = idOf(el)
    if (id && titles.has(id) && !chosen.has(id)) chosen.set(id, el)
  }
  const preferredId = preferred?.isConnected ? idOf(preferred) : undefined
  if (preferred && preferredId && chosen.has(preferredId)) chosen.set(preferredId, preferred)
  return [...chosen].slice(0, MAX_BURN_GHOSTS).map(([id, el]) => {
    const style = getComputedStyle(el)
    return {
      rect: el.getBoundingClientRect(),
      snapshot: { title: titles.get(id) ?? '', color: style.backgroundColor, textColor: style.color },
    }
  })
}

/** An equal share of the particle budget for each live ghost. */
export const particlesPerGhost = (liveGhosts: number): number => Math.floor(MAX_PARTICLES / Math.max(1, liveGhosts))
