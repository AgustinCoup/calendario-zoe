import { useCallback, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../prefs/motion'
import { MAX_BURN_GHOSTS } from './burnTimeline'
import type { BurnSnapshot } from './burnTimeline'

export interface BurnGhostState {
  key: number
  rect: DOMRect
  snapshot: BurnSnapshot
}

export interface Announcement {
  text: string
  /** Changes on every announcement, so the same words are read out again. */
  n: number
}

/** The ghosts that are alive and the live-region text. Nothing here touches the data: the task is already gone. */
export function useBurnQueue() {
  const [ghosts, setGhosts] = useState<BurnGhostState[]>([])
  const [announcement, setAnnouncement] = useState<Announcement>({ text: '', n: 0 })
  const nextKey = useRef(0)

  const startBurn = useCallback((rect: DOMRect, snapshot: BurnSnapshot): void => {
    if (prefersReducedMotion()) return
    const key = nextKey.current++
    setGhosts((current) => (current.length >= MAX_BURN_GHOSTS ? current : [...current, { key, rect, snapshot }]))
  }, [])
  const finishBurn = useCallback((key: number) => setGhosts((current) => current.filter((g) => g.key !== key)), [])
  const announce = useCallback((text: string) => setAnnouncement((a) => ({ text, n: a.n + 1 })), [])

  return { ghosts, announcement, startBurn, finishBurn, announce }
}
