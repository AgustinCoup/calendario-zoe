import { useEffect, useRef } from 'react'
import { spawnParticle } from '../embers'
import { ASH_MS, BURN_MS, particlesPerGhost } from './burnTimeline'
import type { BurnSnapshot } from './burnTimeline'

const FRONT_HEIGHT_PX = 10
const ASH_SIZE_PX = 4
const MAX_FALL_PX = 46
const MIN_FALL_PX = 16
const MAX_SIDEWAYS_PX = 14
const ASH_DELAY_SHARE = 0.25
const CHARRED = 'brightness(0.25) sepia(1) saturate(2.5)'
// The mask is three times the block tall: sliding it up lets its transparent third climb over the block from the bottom.
const MASK_FROM = '0% 0%'
const MASK_TO = '0% 100%'

interface Props {
  rect: DOMRect
  snapshot: BurnSnapshot
  /** Live ghosts at this render: the particle budget is split between them. */
  liveGhosts: number
  onDone: () => void
}

/** A visual clone of a deleted block: the fire front climbs it, it chars away, then ash falls and fades. */
export function BurnGhost({ rect, snapshot, liveGhosts, onDone }: Props) {
  const bodyRef = useRef<HTMLDivElement>(null)
  const frontRef = useRef<HTMLDivElement>(null)
  const ashRef = useRef<HTMLDivElement>(null)
  const sharedRef = useRef({ liveGhosts, onDone })
  sharedRef.current = { liveGhosts, onDone }

  useEffect(() => {
    const body = bodyRef.current
    const front = frontRef.current
    const ash = ashRef.current
    if (!body || !front || !ash) return
    const timing = { duration: BURN_MS, easing: 'ease-in', fill: 'forwards' } as const
    const animations = [
      body.animate(
        [
          { maskPosition: MASK_FROM, webkitMaskPosition: MASK_FROM, filter: 'none' },
          { maskPosition: MASK_TO, webkitMaskPosition: MASK_TO, filter: CHARRED },
        ],
        timing,
      ),
      front.animate(
        [
          { transform: `translateY(${rect.height}px)`, opacity: 1 },
          { transform: `translateY(${-FRONT_HEIGHT_PX}px)`, opacity: 0.6 },
        ],
        timing,
      ),
    ]
    const dropAsh = setTimeout(() => {
      const count = particlesPerGhost(sharedRef.current.liveGhosts)
      for (let i = 0; i < count; i++) {
        spawnParticle(ash, {
          className: 'ash',
          x: Math.random() * Math.max(0, rect.width - ASH_SIZE_PX),
          y: rect.height - ASH_SIZE_PX - Math.random() * rect.height * 0.5,
          dx: (Math.random() * 2 - 1) * MAX_SIDEWAYS_PX,
          dy: MIN_FALL_PX + Math.random() * (MAX_FALL_PX - MIN_FALL_PX),
          durationMs: ASH_MS * (1 - ASH_DELAY_SHARE),
          delayMs: Math.random() * ASH_MS * ASH_DELAY_SHARE,
        })
      }
    }, BURN_MS)
    const finish = setTimeout(() => sharedRef.current.onDone(), BURN_MS + ASH_MS)
    return () => {
      clearTimeout(dropAsh)
      clearTimeout(finish)
      animations.forEach((a) => a.cancel())
      ash.replaceChildren()
    }
  }, [rect])

  return (
    <div
      className="burn-ghost"
      data-testid="burn-ghost"
      aria-hidden="true"
      style={{ position: 'fixed', left: rect.left, top: rect.top, width: rect.width, height: rect.height, pointerEvents: 'none' }}
    >
      <div ref={bodyRef} className="burn-body" style={{ background: snapshot.color, color: snapshot.textColor }}>
        {snapshot.title}
      </div>
      <div ref={frontRef} className="burn-front" />
      <div ref={ashRef} className="burn-ash" />
    </div>
  )
}
