/** Story chapters, in story units: hero, inside the airway, the better hour. The simulator (+0.9) and the night (+1.9) follow. */
export const STORY = 3.2;
/** Screen heights of scrolling per story unit. Raise it to make the story longer. */
export const PACE = 2.3;
/** Screens scrolled to story position. After the story, one screen is one unit. */
export const storyAt = (screens: number) => (screens < STORY * PACE ? screens / PACE : STORY + screens - STORY * PACE);
export type Triple = [number, number, number];
export interface Shot { at: number; pos: Triple; look: Triple; fov: number }

const WIDE: Shot[] = [
  { at: 0, pos: [-5.4, 1.9, 17.6], look: [-4.6, 2.45, 0], fov: 36 },
  { at: 0.55, pos: [-3.2, 6.9, 10], look: [-0.7, 6.3, 0], fov: 36 },
  { at: 0.86, pos: [0.15, 10.0, 1.05], look: [0, 7.4, 0], fov: 46 },
  { at: 2.0, pos: [0.4, 9.9, 1.5], look: [0, 7.2, 0], fov: 46 },
  { at: 2.35, pos: [6.6, 2.8, 16], look: [-4.2, 2.5, 0], fov: 36 },
  { at: 3.15, pos: [7.6, 1.8, 16.2], look: [-4.3, 2.45, 0], fov: 35 },
  { at: 4.1, pos: [1.6, 2.4, 15.2], look: [3.3, 3.7, 0], fov: 35 },
  { at: 5.1, pos: [-7.5, 1.3, 21], look: [-5.6, 6.4, 0], fov: 38 },
];
const TALL: Shot[] = [
  { at: 0, pos: [-6, 2.4, 29], look: [0, 4.5, 0], fov: 41 },
  { at: 0.55, pos: [-2.4, 7.6, 14], look: [0, 7.4, 0], fov: 42 },
  { at: 0.86, pos: [0.15, 10.0, 1.05], look: [0, 7.4, 0], fov: 52 },
  { at: 2.0, pos: [0.4, 9.9, 1.5], look: [0, 7.2, 0], fov: 52 },
  { at: 2.35, pos: [6.4, 3, 28.5], look: [0, 4.5, 0], fov: 41 },
  { at: 3.15, pos: [7.6, 2.4, 28.5], look: [0, 4.5, 0], fov: 41 },
  { at: 4.1, pos: [0.8, 3.0, 22], look: [0, 0.2, 0], fov: 41 },
  { at: 5.1, pos: [-3, 1.5, 25], look: [0, 6.6, 0], fov: 41 },
];

export function shotAt(p: number, tall: boolean) {
  const S = tall ? TALL : WIDE;
  let i = 0;
  while (i < S.length - 2 && p > S[i + 1].at) i++;
  const a = S[i], b = S[i + 1], x = Math.min(1, Math.max(0, (p - a.at) / (b.at - a.at))), k = x * x * (3 - 2 * x);
  const mix = (u: Triple, v: Triple) => u.map((n, j) => n + (v[j] - n) * k) as Triple;
  return { pos: mix(a.pos, b.pos), look: mix(a.look, b.look), fov: a.fov + (b.fov - a.fov) * k };
}
/** How far inside the airway the camera is: 0 outside, 1 inside. */
export const insideAt = (p: number) => Math.min(1, Math.max(0, (p - 0.8) / 0.12)) * Math.min(1, Math.max(0, (2.12 - p) / 0.12));
