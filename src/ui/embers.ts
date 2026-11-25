import { prefersReducedMotion } from '../prefs/motion'

const EMBER_COUNT = 14
const EMBER_LIFETIME_MS = 1300
const MAX_DELAY_MS = 150
const REMOVE_AFTER_MS = EMBER_LIFETIME_MS + MAX_DELAY_MS
const MAX_RISE_PX = 110
const MIN_RISE_PX = 50
const MAX_DRIFT_PX = 40

export interface ParticleSpec {
  /** The class that carries the look and the keyframes (`ember`, `ash`). */
  className: string
  x: number
  y: number
  /** Where it travels to, relative to its start (--dx / --dy for the keyframes). */
  dx: number
  dy: number
  durationMs: number
  delayMs: number
}

/** One speck added to `host`; the caller decides when it goes away. Shared by the embers and the ash of a burnt task. */
export function spawnParticle(host: HTMLElement, spec: ParticleSpec): HTMLSpanElement {
  const speck = document.createElement('span')
  speck.className = spec.className
  speck.setAttribute('aria-hidden', 'true')
  speck.style.left = `${spec.x}px`
  speck.style.top = `${spec.y}px`
  speck.style.setProperty('--dx', `${spec.dx}px`)
  speck.style.setProperty('--dy', `${spec.dy}px`)
  speck.style.animationDuration = `${spec.durationMs}ms`
  speck.style.animationDelay = `${spec.delayMs}ms`
  host.appendChild(speck)
  return speck
}

/** Amber points that rise from `origin` and fade out; skipped under prefers-reduced-motion. */
export function burstEmbers(origin: DOMRect): void {
  if (prefersReducedMotion()) return
  for (let i = 0; i < EMBER_COUNT; i++) {
    const ember = spawnParticle(document.body, {
      className: 'ember',
      x: origin.left + Math.random() * origin.width,
      y: origin.top + origin.height / 2,
      dx: (Math.random() * 2 - 1) * MAX_DRIFT_PX,
      dy: -(MIN_RISE_PX + Math.random() * (MAX_RISE_PX - MIN_RISE_PX)),
      durationMs: EMBER_LIFETIME_MS,
      delayMs: Math.random() * MAX_DELAY_MS,
    })
    setTimeout(() => ember.remove(), REMOVE_AFTER_MS)
  }
}
