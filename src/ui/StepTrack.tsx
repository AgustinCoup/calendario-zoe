import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { PictureScope } from '../dnd/pictureScope'
import { prefersReducedMotion } from '../prefs/motion'
import { useStepScroll } from './useStepScroll'

export const STEP_EASE = 'cubic-bezier(0.2, 0.8, 0.3, 1)'

export const canAnimate = () => !prefersReducedMotion() && typeof Element.prototype.animate === 'function'

/** How pages are counted and reached: months, weeks. */
export interface PageKind<P> {
  ordinal: (page: P) => number
  shift: (page: P, delta: 1 | -1) => P
}

interface Props<P> {
  /** The page the app shows. */
  page: P
  kind: PageKind<P>
  /** One step's slide, and a gesture's spring back. */
  stepMs: number
  /** False while any layer, dialog, annotate mode or drag is active: the wheel then does nothing. */
  enabled: boolean
  onShift: (delta: -1 | 1) => void
  /** The viewport holds something that owns the wheel (a block being resized): it never steps. */
  isIgnored?: (viewport: HTMLElement) => boolean
  /**
   * Draws one page. `isLive` is false for a picture (the outgoing page, or the neighbour a gesture reveals), which
   * nothing can reach. `layoutPage` is the settled page: every pane keeps its layout until the slide is over.
   */
  renderPane: (page: P, isLive: boolean, layoutPage: P) => ReactNode
  /** The viewport's class. */
  className: string
  /** Drawn over the settled page only, never while two pages are on screen. */
  overlay?: ReactNode
  children?: ReactNode
}

interface Step<P> {
  from: P
  direction: 1 | -1
  /** Where a followed gesture left the track (px toward the future): the slide goes on from there. */
  fromPx: number
}

/** The track's transform while a neighbour sits next to the page: below it (+1) or above it (-1), moved by `offsetPx`. */
const followTransform = (direction: 1 | -1, offsetPx: number) => `translateY(calc(${direction > 0 ? '0%' : '-50%'} - ${offsetPx}px))`

function slideFrames(direction: 1 | -1, fromPx: number): Keyframe[] {
  const end = { transform: direction > 0 ? 'translateY(-50%)' : 'translateY(0)' }
  if (fromPx !== 0) return [{ transform: followTransform(direction, fromPx) }, end]
  const frames = [{ transform: 'translateY(0)' }, { transform: 'translateY(-50%)' }]
  return direction > 0 ? frames : [...frames].reverse()
}

/**
 * A vertical carousel of pages: a controlled transform, not scroll-snap, so at most one page moves per gesture and
 * the page shown is always the app's (state, focus, annotations stay in one place). Settled, one page is mounted.
 * A step mounts the outgoing page next to the incoming one and slides by one pane; a trackpad gesture mounts the
 * neighbour it reveals and moves with it, then steps or springs back (`useStepScroll`). With animations off, a
 * step is instant and nothing follows.
 */
export function StepTrack<P>({ page, kind, stepMs, enabled, onShift, isIgnored, renderPane, className, overlay, children }: Props<P>) {
  const [shown, setShown] = useState(page)
  const [step, setStep] = useState<Step<P> | null>(null)
  const [peek, setPeek] = useState<1 | -1 | null>(null)
  const viewport = useRef<HTMLDivElement | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const followPx = useRef(0)
  const shownPeek = useRef<1 | -1 | null>(null)
  const spring = useRef<Animation | null>(null)

  const springBack = useCallback(() => {
    const el = track.current
    const direction = shownPeek.current
    if (!el || direction === null) return
    const [from, to] = [followTransform(direction, followPx.current), followTransform(direction, 0)]
    followPx.current = 0
    el.style.transform = to
    if (!canAnimate()) return setPeek(null)
    const animation = el.animate([{ transform: from }, { transform: to }], { duration: stepMs, easing: STEP_EASE })
    spring.current = animation
    animation.onfinish = () => {
      spring.current = null
      setPeek(null)
    }
  }, [stepMs])

  const onFollow = useCallback(
    (offsetPx: number) => {
      spring.current?.cancel()
      spring.current = null
      if (offsetPx === 0) return springBack()
      followPx.current = offsetPx
      const direction = offsetPx > 0 ? 1 : -1
      // A new neighbour is drawn first; the layout effect then places the track.
      if (shownPeek.current !== direction) setPeek(direction)
      else if (track.current) track.current.style.transform = followTransform(direction, offsetPx)
    },
    [springBack],
  )

  const { ref } = useStepScroll({
    enabled,
    onStep: onShift,
    stepMs: () => (canAnimate() ? stepMs : 0),
    isIgnored: isIgnored && (() => viewport.current !== null && isIgnored(viewport.current)),
    onFollow,
    followLimitPx: () => viewport.current?.clientHeight ?? 0,
  })
  const attach = useCallback(
    (el: HTMLDivElement | null) => {
      viewport.current = el
      ref(el)
    },
    [ref],
  )

  // Derived during render: the new page and the outgoing one must appear in the same commit (no flash).
  if (kind.ordinal(page) !== kind.ordinal(shown)) {
    const delta = kind.ordinal(page) - kind.ordinal(shown)
    const direction = delta > 0 ? 1 : -1
    setShown(page)
    setPeek(null)
    setStep(Math.abs(delta) === 1 && canAnimate() ? { from: shown, direction, fromPx: peek === direction ? followPx.current : 0 } : null)
  }

  useLayoutEffect(() => {
    shownPeek.current = peek
    if (peek === null) {
      spring.current?.cancel()
      spring.current = null
    }
    if (track.current) track.current.style.transform = peek === null ? '' : followTransform(peek, followPx.current)
  }, [peek])

  useLayoutEffect(() => {
    const el = track.current
    if (!step || !el) return
    followPx.current = 0
    spring.current?.cancel()
    spring.current = null
    el.style.transform = ''
    const animation = el.animate(slideFrames(step.direction, step.fromPx), { duration: stepMs, easing: STEP_EASE, fill: 'forwards' })
    animation.onfinish = () => setStep(null)
    // Already over (an environment without animation, e.g. a test stand-in): settle now.
    if (animation.playState === 'finished') setStep(null)
    return () => animation.cancel()
  }, [step, stepMs])

  useEffect(() => () => spring.current?.cancel(), [])

  // The picture (outgoing page or revealed neighbour) is first in the markup, so the live pane never moves in the
  // DOM (a moved node would lose focus); CSS order puts each pane where it belongs.
  const picture = step ? { key: 'out', page: step.from, isFirst: step.direction > 0 } : peek ? { key: 'peek', page: kind.shift(page, peek), isFirst: peek < 0 } : null
  const layoutPage = step ? step.from : page
  return (
    <div className={className} ref={attach}>
      <div className="pager-track" ref={track} data-stepping={picture !== null}>
        {picture && (
          <div className="pager-pane" key={picture.key} style={{ order: picture.isFirst ? 0 : 1 }} aria-hidden="true" inert>
            <PictureScope isPicture>{renderPane(picture.page, false, layoutPage)}</PictureScope>
          </div>
        )}
        <div className="pager-pane" key="cur" style={{ order: picture && picture.isFirst ? 1 : 0 }}>
          {renderPane(page, true, layoutPage)}
        </div>
      </div>
      {!picture && overlay}
      {children}
    </div>
  )
}
