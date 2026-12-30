import Lenis from "lenis";

let lenis: Lenis | null = null;

/**
 * Smooth wheel and keyboard scrolling. Touch keeps the phone's own momentum. It runs even with reduced motion:
 * the camera is tied to the scroll, so without it every wheel step would jump the whole scene.
 */
export function startGlide() {
  const mine = new Lenis({ lerp: 0.065, wheelMultiplier: 0.9, smoothKeyboard: true, respectReducedMotion: false });
  lenis = mine;
  return () => {
    mine.destroy();
    if (lenis === mine) lenis = null;
  };
}

export const stepGlide = (now: number) => lenis?.raf(now);

/** Travel to a scroll position like a slow camera move. Any wheel or touch takes over at once. */
export function glideTo(y: number, seconds: number) {
  if (lenis) lenis.scrollTo(y, { duration: seconds, easing: (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2) });
  else scrollTo({ top: y, behavior: "auto" });
}
