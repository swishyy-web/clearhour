/**
 * Health thresholds and exposure maths. Pure functions, no network, no React.
 * Source ids in comments refer to src/lib/sources.ts.
 */

export type AgeGroup =
  | "3-5" | "6-10" | "11-15" | "16-20" | "21-30" | "31-40"
  | "41-50" | "51-60" | "61-70" | "71-80" | "81+";

export type Effort = "light" | "moderate" | "high";
export type Verdict = "go" | "care" | "avoid";

export interface Profile {
  age: AgeGroup;
  effort: Effort;
  lungCondition: boolean;
  heartCondition: boolean;
  pregnant: boolean;
  outdoorWorker: boolean;
  directSun: boolean;
}

/** WHO 2021 24-hour PM2.5 guideline level, µg/m³. [who-aqg] */
export const WHO_PM25_24H = 15;
/** Mean share of outdoor PM2.5 found indoors. [allen-2012] */
export const INDOOR_INFILTRATION = 0.62;
/** Kept inside the 6.3–82.7% range of mean reductions seen in homes. [pac-review] */
export const AIR_CLEANER_RANGE = { min: 0.07, max: 0.82 } as const;
/** Assigned protection factor of 10 = 90% reduction, fit-tested. [osha-apf] */
export const MASK_MAX = 0.9;
/** Most the heat index can rise in direct sun, °F. [nws-hi] */
export const DIRECT_SUN_F = 15;

/** Mean short-term inhalation rates, m³ per minute. [epa-efh6, Table 6-2] */
export const INHALATION: Record<
  AgeGroup,
  Record<Effort | "resting", number>
> = {
  "3-5": { resting: 0.0045, light: 0.011, moderate: 0.021, high: 0.037 },
  "6-10": { resting: 0.0048, light: 0.011, moderate: 0.022, high: 0.042 },
  "11-15": { resting: 0.0054, light: 0.013, moderate: 0.025, high: 0.049 },
  "16-20": { resting: 0.0053, light: 0.012, moderate: 0.026, high: 0.049 },
  "21-30": { resting: 0.0042, light: 0.012, moderate: 0.026, high: 0.05 },
  "31-40": { resting: 0.0043, light: 0.012, moderate: 0.027, high: 0.049 },
  "41-50": { resting: 0.0048, light: 0.013, moderate: 0.028, high: 0.052 },
  "51-60": { resting: 0.005, light: 0.013, moderate: 0.029, high: 0.053 },
  "61-70": { resting: 0.0049, light: 0.012, moderate: 0.026, high: 0.047 },
  "71-80": { resting: 0.005, light: 0.012, moderate: 0.025, high: 0.047 },
  "81+": { resting: 0.0049, light: 0.012, moderate: 0.025, high: 0.048 },
};

export interface AqiCategory {
  key: "good" | "moderate" | "usg" | "unhealthy" | "very" | "hazardous";
  label: string;
  minAqi: number;
}

export const AQI_CATEGORIES: AqiCategory[] = [
  { key: "good", label: "Good", minAqi: 0 },
  { key: "moderate", label: "Moderate", minAqi: 51 },
  { key: "usg", label: "Unhealthy for sensitive groups", minAqi: 101 },
  { key: "unhealthy", label: "Unhealthy", minAqi: 151 },
  { key: "very", label: "Very unhealthy", minAqi: 201 },
  { key: "hazardous", label: "Hazardous", minAqi: 301 },
];

/** [concentration low, high, index low, high]. [epa-aqi-2024] */
const PM25_BREAKPOINTS: [number, number, number, number][] = [
  [0, 9.0, 0, 50],
  [9.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200],
  [125.5, 225.4, 201, 300],
];

/**
 * US AQI for PM2.5. The official index uses a 24-hour average; we apply it to
 * hourly values as a screening signal. Anything above 225.4 returns 301, the
 * start of Hazardous, because the category does not get any worse.
 */
export function pm25ToAqi(concentration: number): number {
  const c = Math.floor(Math.max(0, concentration) * 10 + 1e-6) / 10;
  for (const [cLow, cHigh, iLow, iHigh] of PM25_BREAKPOINTS) {
    if (c <= cHigh) {
      return Math.round(
        ((iHigh - iLow) / (cHigh - cLow)) * (c - cLow) + iLow,
      );
    }
  }
  return 301;
}

export function aqiCategory(aqi: number): AqiCategory {
  let match = AQI_CATEGORIES[0];
  for (const category of AQI_CATEGORIES) {
    if (aqi >= category.minAqi) match = category;
  }
  return match;
}

export const cToF = (c: number) => (c * 9) / 5 + 32;
export const fToC = (f: number) => ((f - 32) * 5) / 9;

/** NWS heat index in °F, from °F and relative humidity %. [nws-hi, wpc-hi] */
export function heatIndexF(t: number, rh: number): number {
  const simple = 0.5 * (t + 61 + (t - 68) * 1.2 + rh * 0.094);
  if ((simple + t) / 2 < 80) return (simple + t) / 2;

  let hi =
    -42.379 +
    2.04901523 * t +
    10.14333127 * rh -
    0.22475541 * t * rh -
    0.00683783 * t * t -
    0.05481717 * rh * rh +
    0.00122874 * t * t * rh +
    0.00085282 * t * rh * rh -
    0.00000199 * t * t * rh * rh;

  if (rh < 13 && t >= 80 && t <= 112) {
    hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(t - 95)) / 17);
  } else if (rh > 85 && t >= 80 && t <= 87) {
    hi += ((rh - 85) / 10) * ((87 - t) / 5);
  }
  return hi;
}

/** Wind chill in °C, from °C and km/h, for 0 °C and below. Under 5 km/h the air temperature is used. [eccc-wind-chill] */
export function windChillC(t: number, windKmh: number): number {
  if (t > 0 || windKmh < 5) return t;
  const v = windKmh ** 0.16;
  return 13.12 + 0.6215 * t - 11.37 * v + 0.3965 * t * v;
}

/**
 * Environment Canada's risk bands. Our choice: Take care from its moderate band (-10), Avoid from its high band
 * (-28), where bare skin can freeze in 10 to 30 minutes. [eccc-wind-chill]
 */
export function coldVerdict(feelsC: number): Verdict {
  const c = Math.round(feelsC);
  return c <= -28 ? "avoid" : c <= -10 ? "care" : "go";
}

export function coldLabel(feelsC: number): string {
  const c = Math.round(feelsC);
  return c <= -48 ? "Severe risk" : c <= -40 ? "Very high risk" : c <= -28 ? "High risk" : c <= -10 ? "Moderate risk" : "Low risk";
}

export interface HeatCategory {
  key: "none" | "caution" | "extreme-caution" | "danger" | "extreme-danger";
  label: string;
}

export function heatCategory(hiF: number): HeatCategory {
  if (hiF >= 125) return { key: "extreme-danger", label: "Extreme danger" };
  if (hiF >= 103) return { key: "danger", label: "Danger" };
  if (hiF >= 90) return { key: "extreme-caution", label: "Extreme caution" };
  if (hiF >= 80) return { key: "caution", label: "Caution" };
  return { key: "none", label: "No heat alert" };
}

/** Groups AirNow lists as sensitive to particle pollution. [airnow-guide] */
export function sensitiveReasons(p: Profile): string[] {
  const reasons: string[] = [];
  if (["3-5", "6-10"].includes(p.age)) reasons.push("children");
  if (["11-15", "16-20"].includes(p.age)) reasons.push("teenagers");
  if (["61-70", "71-80", "81+"].includes(p.age)) reasons.push("older adults");
  if (p.lungCondition) reasons.push("people with asthma or lung disease");
  if (p.heartCondition) reasons.push("people with heart disease");
  if (p.pregnant) reasons.push("pregnant women");
  if (p.outdoorWorker) reasons.push("outdoor workers");
  return reasons;
}

/** AirNow activity advice reduced to three verdicts. [airnow-guide] */
export function airVerdict(aqi: number, sensitive: boolean): Verdict {
  switch (aqiCategory(aqi).key) {
    case "good":
    case "moderate":
      return "go";
    case "usg":
      return sensitive ? "care" : "go";
    case "unhealthy":
      return sensitive ? "avoid" : "care";
    default:
      return "avoid";
  }
}

/** From 103 °F the NWS calls heat exhaustion likely, so we say avoid. [nws-hi] */
export function heatVerdict(hiF: number): Verdict {
  if (hiF >= 103) return "avoid";
  if (hiF >= 80) return "care";
  return "go";
}

const RANK: Record<Verdict, number> = { go: 0, care: 1, avoid: 2 };
export const worst = (a: Verdict, b: Verdict): Verdict =>
  RANK[a] >= RANK[b] ? a : b;

/** Micrograms of PM2.5 breathed in. */
export function doseUg(
  pm25: number,
  inhalationM3PerMin: number,
  minutes: number,
): number {
  return pm25 * inhalationM3PerMin * minutes;
}

/** Saudi rule: no work in direct sun 12:00–15:00, 15 Jun – 15 Sep. [hrsd-ban] */
export function isSaudiMiddayBan(
  countryCode: string,
  localIso: string,
  outdoorWorker: boolean,
): boolean {
  if (countryCode !== "SA" || !outdoorWorker) return false;
  const monthDay = localIso.slice(5, 10);
  const hour = Number(localIso.slice(11, 13));
  return (
    monthDay >= "06-15" && monthDay <= "09-15" && hour >= 12 && hour < 15
  );
}
