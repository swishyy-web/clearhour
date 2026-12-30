import type { Plan } from "./planner";
import type { Profile } from "./science";

/** The four people in the menu. The backtest uses the same list. */
export const PRESETS: { name: string; profile: Profile; plan: Plan }[] = [
  {
    name: "Delivery rider",
    profile: { age: "21-30", effort: "moderate", lungCondition: false, heartCondition: false, pregnant: false, outdoorWorker: true, directSun: false },
    plan: { start: 12, duration: 4, earliest: 5, latest: 23 },
  },
  {
    name: "Building crew",
    profile: { age: "31-40", effort: "moderate", lungCondition: false, heartCondition: false, pregnant: false, outdoorWorker: true, directSun: true },
    plan: { start: 9, duration: 8, earliest: 4, latest: 22 },
  },
  {
    name: "Child with asthma",
    profile: { age: "6-10", effort: "high", lungCondition: true, heartCondition: false, pregnant: false, outdoorWorker: false, directSun: false },
    plan: { start: 11, duration: 1, earliest: 7, latest: 20 },
  },
  {
    name: "Older walker",
    profile: { age: "71-80", effort: "light", lungCondition: false, heartCondition: true, pregnant: false, outdoorWorker: false, directSun: false },
    plan: { start: 17, duration: 1, earliest: 6, latest: 21 },
  },
];
