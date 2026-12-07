import { useEffect, useState } from 'react'

/**
 * False until `isReady` has been true for one whole drawn frame, then true for good. A part whose first real layout
 * comes from a measurement (a week row's elastic scale needs its height) keeps its transitions off until then: what
 * it shows first is placed at once, and only later changes animate (spec tanda 3 §9.2, "al cambiar").
 */
export function useFirstPaintDone(isReady: boolean): boolean {
  const [isDone, setIsDone] = useState(false)
  useEffect(() => {
    if (!isReady || isDone) return
    // The first frame draws the ready state (styles resolved with transitions off); the second may turn them on.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setIsDone(true))
    })
    return () => cancelAnimationFrame(frame)
  }, [isReady, isDone])
  return isDone
}
