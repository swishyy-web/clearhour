import type { Conditions, HourRecord } from "./openmeteo";
import {
  INDOOR_INFILTRATION, INHALATION, WHO_PM25_24H, DIRECT_SUN_F,
  airVerdict, aqiCategory, cToF, coldLabel, coldVerdict, doseUg, fToC, heatCategory, heatIndexF, heatVerdict,
  isSaudiMiddayBan, pm25ToAqi, sensitiveReasons, windChillC, worst,
  type Effort, type Profile, type Verdict,
} from "./science";

export interface PlannedHour extends HourRecord {
  hour: number;
  aqi: number;
  /** Pollutant responsible for the hour's AQI. */
  driver: "PM2.5" | "PM10" | "Ozone";
  airLabel: string;
  feelsF: number;
  /** Heat category, or the cold risk when cold is what matters. */
  heatLabel: string;
  cold: boolean;
  verdict: Verdict;
  /** What makes this hour Take care or Avoid. */
  limitedBy: ("air" | "heat" | "cold" | "law")[];
}

export interface Plan {
  start: number;
  duration: number;
  /** Earliest start and latest finish the person can accept. */
  earliest: number;
  latest: number;
}

export interface WindowResult {
  start: number;
  end: number;
  hours: PlannedHour[];
  avoidHours: number;
  careHours: number;
  verdict: Verdict;
  meanPm25: number;
  maxFeelsF: number;
  minFeelsF: number;
  doseUg: number;
}

/** Scale the model to a trusted local sensor. Clamped to stop typos. */
export function sensorFactor(
  reading: number | null,
  modelPm25: number | undefined,
): number {
  if (reading === null || !Number.isFinite(reading) || reading <= 0) return 1;
  if (!modelPm25 || modelPm25 <= 0) return 1;
  return Math.min(5, Math.max(0.2, reading / modelPm25));
}

export function dayHours(
  conditions: Conditions,
  date: string,
  profile: Profile,
  pmFactor = 1,
): PlannedHour[] {
  const sensitive = sensitiveReasons(profile).length > 0;
  return conditions.hours
    .filter((h) => h.time.startsWith(date))
    .map((h) => {
      const pm25 = h.pm25 * pmFactor;
      const candidates: [PlannedHour["driver"], number][] = [
        ["PM2.5", pm25ToAqi(pm25)],
        ["PM10", h.aqiPm10 ?? 0],
        ["Ozone", h.aqiOzone ?? 0],
      ];
      const [driver, aqi] = candidates.reduce((a, b) => (b[1] > a[1] ? b : a));
      const feelsF = h.tempC <= 0
        ? cToF(windChillC(h.tempC, h.windKmh ?? 0))
        : heatIndexF(cToF(h.tempC), h.humidity) +
          (profile.directSun && isDaylightWork(h.time) ? DIRECT_SUN_F : 0);

      const air = airVerdict(aqi, sensitive);
      const heat = heatVerdict(feelsF);
      const chill = coldVerdict(fToC(feelsF));
      const banned = isSaudiMiddayBan(
        conditions.place.countryCode, h.time, profile.outdoorWorker,
      );
      const verdict = banned ? "avoid" : worst(worst(air, heat), chill);
      const limitedBy: PlannedHour["limitedBy"] = [];
      if (verdict !== "go") {
        if (air === verdict) limitedBy.push("air");
        if (heat === verdict) limitedBy.push("heat");
        if (chill === verdict) limitedBy.push("cold");
        if (banned) limitedBy.push("law");
      }
      return {
        ...h,
        pm25,
        hour: Number(h.time.slice(11, 13)),
        aqi,
        driver,
        airLabel: aqiCategory(aqi).label,
        feelsF,
        heatLabel: chill === "go" ? heatCategory(feelsF).label : coldLabel(fToC(feelsF)),
        cold: chill !== "go",
        verdict,
        limitedBy,
      };
    });
}

/** The sun allowance is a worst case, so it only applies from 07:00 to 18:00. */
function isDaylightWork(time: string): boolean {
  const hour = Number(time.slice(11, 13));
  return hour >= 7 && hour < 18;
}

export function evaluateWindow(
  hours: PlannedHour[],
  start: number,
  duration: number,
  profile: Profile,
): WindowResult | null {
  const picked = hours.filter((h) => h.hour >= start && h.hour < start + duration);
  if (picked.length !== duration) return null;
  const rate = INHALATION[profile.age][profile.effort];
  return {
    start,
    end: start + duration,
    hours: picked,
    avoidHours: picked.filter((h) => h.verdict === "avoid").length,
    careHours: picked.filter((h) => h.verdict === "care").length,
    verdict: picked.reduce<Verdict>((v, h) => worst(v, h.verdict), "go"),
    meanPm25: picked.reduce((sum, h) => sum + h.pm25, 0) / duration,
    maxFeelsF: Math.max(...picked.map((h) => h.feelsF)),
    minFeelsF: Math.min(...picked.map((h) => h.feelsF)),
    doseUg: picked.reduce((sum, h) => sum + doseUg(h.pm25, rate, 60), 0),
  };
}

/**
 * Best start inside the allowed range: fewest Avoid hours first, then fewest
 * Take care hours, then the lowest dose, then the start closest to the plan.
 */
export function bestWindow(
  hours: PlannedHour[],
  plan: Plan,
  profile: Profile,
  notBefore = 0,
): WindowResult | null {
  let best: WindowResult | null = null;
  const first = Math.max(plan.earliest, notBefore);
  for (let s = first; s + plan.duration <= plan.latest; s++) {
    const w = evaluateWindow(hours, s, plan.duration, profile);
    if (!w) continue;
    if (!best || compareWindows(w, best, plan.start) < 0) best = w;
  }
  return best;
}

export function compareWindows(
  a: WindowResult,
  b: WindowResult,
  plannedStart: number,
): number {
  return (
    a.avoidHours - b.avoidHours ||
    a.careHours - b.careHours ||
    (Math.abs(a.doseUg - b.doseUg) > 1e-9 ? a.doseUg - b.doseUg : 0) ||
    Math.abs(a.start - plannedStart) - Math.abs(b.start - plannedStart)
  );
}

export interface DayOption { date: string; best: WindowResult | null }

/** A day to wait for: fewer Avoid hours than the chosen day, then fewer Take care hours, then the soonest. */
export function betterDay(days: DayOption[], date: string): { date: string; best: WindowResult } | null {
  const now = days.find((d) => d.date === date)?.best;
  if (now && now.avoidHours === 0) return null;
  return days
    .filter((d): d is { date: string; best: WindowResult } => d.best !== null && d.date !== date && (!now || d.best.avoidHours < now.avoidHours))
    .sort((a, b) => a.best.avoidHours - b.best.avoidHours || a.best.careHours - b.best.careHours || a.date.localeCompare(b.date))[0] ?? null;
}

export interface Actions {
  shift: boolean;
  easier: boolean;
  /** Share of the task time moved to indoor rest, 0 to 1. */
  indoorShare: number;
  airCleaner: boolean;
  /** Indoor PM2.5 reduction while the cleaner runs, 0 to 1. */
  cleanerCut: number;
  mask: boolean;
  /** Share of outdoor PM2.5 the mask keeps out, 0 to 0.9. */
  maskCut: number;
}

export const DEFAULT_ACTIONS: Actions = {
  shift: true,
  easier: false,
  indoorShare: 0,
  airCleaner: false,
  cleanerCut: 0.45,
  mask: false,
  maskCut: 0.5,
};

export const easierEffort = (e: Effort): Effort =>
  e === "high" ? "moderate" : "light";

/** Dose for a set of hours after applying the chosen actions. */
export function protectedDose(
  hours: PlannedHour[],
  profile: Profile,
  actions: Omit<Actions, "shift">,
): number {
  const rates = INHALATION[profile.age];
  const effort = actions.easier ? easierEffort(profile.effort) : profile.effort;
  const indoor = Math.min(1, Math.max(0, actions.indoorShare));
  return hours.reduce((sum, h) => {
    const outside =
      doseUg(h.pm25, rates[effort], 60 * (1 - indoor)) *
      (actions.mask ? 1 - actions.maskCut : 1);
    const inside =
      doseUg(h.pm25 * INDOOR_INFILTRATION, rates.resting, 60 * indoor) *
      (actions.airCleaner ? 1 - actions.cleanerCut : 1);
    return sum + outside + inside;
  }, 0);
}

export interface Step {
  key: "plan" | "shift" | "easier" | "indoor" | "cleaner" | "mask";
  label: string;
  dose: number;
}

const NO_ACTIONS: Omit<Actions, "shift"> = {
  ...DEFAULT_ACTIONS, easier: false, indoorShare: 0, airCleaner: false,
  mask: false,
};

/** Running dose after each switched-on action, in a fixed order. */
export function simulate(
  planned: WindowResult,
  best: WindowResult | null,
  profile: Profile,
  actions: Actions,
): Step[] {
  const steps: Step[] = [
    { key: "plan", label: "Your plan", dose: planned.doseUg },
  ];
  let hours = planned.hours;
  let applied = { ...NO_ACTIONS };
  const push = (key: Step["key"], label: string) =>
    steps.push({ key, label, dose: protectedDose(hours, profile, applied) });

  if (actions.shift && best && best.start !== planned.start) {
    hours = best.hours;
    push("shift", "Move the time");
  }
  if (actions.easier && profile.effort !== "light") {
    applied = { ...applied, easier: true };
    push("easier", "Lower the effort");
  }
  if (actions.indoorShare > 0) {
    applied = { ...applied, indoorShare: actions.indoorShare };
    push("indoor", "Rest indoors");
    if (actions.airCleaner) {
      applied = { ...applied, airCleaner: true, cleanerCut: actions.cleanerCut };
      push("cleaner", "Run an air cleaner");
    }
  }
  if (actions.mask && actions.indoorShare < 1) {
    applied = { ...applied, mask: true, maskCut: actions.maskCut };
    push("mask", "Wear a mask");
  }
  return steps;
}

/** Same person, same task, breathing air at the WHO 24-hour level. */
export function referenceDose(profile: Profile, duration: number): number {
  return doseUg(
    WHO_PM25_24H, INHALATION[profile.age][profile.effort], duration * 60,
  );
}

export const pad = (hour: number) =>
  `${String(hour % 24).padStart(2, "0")}:00`;

/** Percent change as a whole number; 0 when there is nothing to compare. */
export const percentCut = (before: number, after: number) =>
  before > 0 ? Math.round((1 - after / before) * 100) : 0;
