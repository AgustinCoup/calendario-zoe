/**
 * Runs `callback` when the page is being closed or hidden (`pagehide`, or `visibilitychange` to hidden): the last
 * chance to commit what is still pending. Registered in the capture phase so it runs before the bubbling listeners
 * that persist the state. Returns the cleanup.
 */
export function onPageLeave(callback: () => void): () => void {
  const onHidden = () => {
    if (document.visibilityState === 'hidden') callback()
  }
  window.addEventListener('pagehide', callback, true)
  document.addEventListener('visibilitychange', onHidden, true)
  return () => {
    window.removeEventListener('pagehide', callback, true)
    document.removeEventListener('visibilitychange', onHidden, true)
  }
}
