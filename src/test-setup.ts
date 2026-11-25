import '@testing-library/jest-dom/vitest'

// jsdom has no Web Animations API, and `motion/mini` (the WAAPI-only build) needs it: a minimal stand-in
// whose animation is already finished, so nothing waits on a clock.
if (!Element.prototype.animate) {
  Element.prototype.animate = function animate() {
    const animation = {
      playState: 'finished',
      currentTime: 0,
      playbackRate: 1,
      timeline: null,
      effect: { updateTiming() {} },
      finished: Promise.resolve(),
      onfinish: null as null | (() => void),
      oncancel: null as null | (() => void),
      play() {},
      pause() {},
      finish() {},
      cancel() {},
      commitStyles() {},
      updatePlaybackRate() {},
    }
    return animation as unknown as Animation
  }
}
