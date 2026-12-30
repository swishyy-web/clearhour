import type { SceneState } from "./city";

type Shot = Pick<SceneState, "pos" | "look" | "fov" | "breath"> & { at: number };

/** Length of the scroll story, in screens. */
export const STORY = 3.3;

const WIDE: Shot[] = [
  { at: 0, pos: [3.5, 1.05, 6.9], look: [-1.95, 1.62, 0], fov: 32, breath: 0 },
  { at: 0.35, pos: [3.3, 1.1, 6.5], look: [-1.9, 1.6, 0], fov: 32, breath: 0 },
  { at: 1, pos: [1.5, 1.7, 1.3], look: [-1.02, 1.42, -0.1], fov: 38, breath: 1 },
  { at: 1.75, pos: [1.05, 1.6, 1.5], look: [-1.02, 1.44, -0.1], fov: 38, breath: 1 },
  { at: 2.3, pos: [-4.4, 1.15, 3.3], look: [0.4, 1.75, -1.6], fov: 42, breath: 0 },
  { at: 3, pos: [-5.6, 1.9, 4.2], look: [0.6, 2.2, -2.4], fov: 44, breath: 0 },
  { at: STORY, pos: [-6.6, 3.2, 5.2], look: [1, 3.4, -3], fov: 46, breath: 0 },
];
const TALL: Shot[] = [
  { at: 0, pos: [4.4, 1.7, 8.8], look: [-0.2, 3.05, 0], fov: 40, breath: 0 },
  { at: 0.35, pos: [4.2, 1.7, 8.4], look: [-0.2, 3.05, 0], fov: 40, breath: 0 },
  { at: 1, pos: [2.1, 1.75, 2.6], look: [-0.1, 2.12, 0], fov: 46, breath: 1 },
  { at: 1.75, pos: [1.6, 1.62, 2.8], look: [-0.12, 2.12, 0], fov: 46, breath: 1 },
  { at: 2.3, pos: [-5.4, 1.5, 6], look: [-0.2, 2.7, 0], fov: 42, breath: 0 },
  { at: 3, pos: [-6, 2.1, 6.6], look: [-0.1, 2.9, 0], fov: 44, breath: 0 },
  { at: STORY, pos: [-6.6, 3.4, 7.4], look: [0, 3.8, 0], fov: 46, breath: 0 },
];

/** Camera for a point in the scroll story, eased between the shots above. */
export function shotAt(p: number, tall: boolean): Omit<Shot, "at"> {
  const list = tall ? TALL : WIDE;
  let i = 1;
  while (i < list.length - 1 && p > list[i].at) i++;
  const a = list[i - 1], b = list[i];
  const x = Math.min(1, Math.max(0, (p - a.at) / (b.at - a.at)));
  const k = x * x * (3 - 2 * x);
  const mix = (m: number, n: number) => m + (n - m) * k;
  const mix3 = (m: Shot["pos"], n: Shot["pos"]) => m.map((v, j) => mix(v, n[j])) as Shot["pos"];
  return { pos: mix3(a.pos, b.pos), look: mix3(a.look, b.look), fov: mix(a.fov, b.fov), breath: mix(a.breath, b.breath) };
}
