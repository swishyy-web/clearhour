import Lenis from "lenis";

let lenis: Lenis | null = null;

/** Smooth wheel scrolling. Touch keeps the phone's own momentum. */
export function startGlide() {
  // Only started when motion is on (see motion.ts), so Lenis does not need its own check.
  const mine = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothKeyboard: true, respectReducedMotion: false });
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
