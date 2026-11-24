const EMBER_COUNT = 14
const EMBER_LIFETIME_MS = 1300
const MAX_DELAY_MS = 150
const REMOVE_AFTER_MS = EMBER_LIFETIME_MS + MAX_DELAY_MS
const MAX_RISE_PX = 110
const MIN_RISE_PX = 50
const MAX_DRIFT_PX = 40

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Amber points that rise from `origin` and fade out; skipped under prefers-reduced-motion. */
export function burstEmbers(origin: DOMRect): void {
  if (prefersReducedMotion()) return
  for (let i = 0; i < EMBER_COUNT; i++) {
    const ember = document.createElement('span')
    ember.className = 'ember'
    ember.setAttribute('aria-hidden', 'true')
    ember.style.left = `${origin.left + Math.random() * origin.width}px`
    ember.style.top = `${origin.top + origin.height / 2}px`
    ember.style.setProperty('--dx', `${(Math.random() * 2 - 1) * MAX_DRIFT_PX}px`)
    ember.style.setProperty('--dy', `${-(MIN_RISE_PX + Math.random() * (MAX_RISE_PX - MIN_RISE_PX))}px`)
    ember.style.animationDuration = `${EMBER_LIFETIME_MS}ms`
    ember.style.animationDelay = `${Math.random() * MAX_DELAY_MS}ms`
    document.body.appendChild(ember)
    setTimeout(() => ember.remove(), REMOVE_AFTER_MS)
  }
}
