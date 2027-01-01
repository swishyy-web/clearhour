import type { Place } from "./openmeteo";
import type { Plan } from "./planner";
import { PRESETS } from "./presets";

export interface SavedPlan { place: Place; who: string; plan: Plan }

/** A plan as the part of a link after "#". Browsers never send that part to a server. */
export function planToHash({ place, who, plan }: SavedPlan): string {
  return new URLSearchParams({
    city: place.name, cc: place.countryCode, lat: place.latitude.toFixed(4), lon: place.longitude.toFixed(4),
    who, start: String(plan.start), hours: String(plan.duration), from: String(plan.earliest), to: String(plan.latest),
  }).toString();
}

/** Reads a plan link. Anything missing or out of range means no plan, so a broken link opens the normal page. */
export function planFromHash(hash: string): SavedPlan | null {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const number = (key: string, min: number, max: number) => {
    const text = q.get(key)?.trim(), n = Number(text);
    return text && Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const whole = (key: string, min: number, max: number) => {
    const n = number(key, min, max);
    return Number.isInteger(n) ? n : null;
  };
  const city = q.get("city")?.trim().slice(0, 60), cc = q.get("cc") ?? "";
  const who = PRESETS.find((p) => p.name === q.get("who"))?.name;
  const latitude = number("lat", -90, 90), longitude = number("lon", -180, 180);
  const duration = whole("hours", 1, 12), start = whole("start", 0, 23), earliest = whole("from", 0, 23), latest = whole("to", 1, 24);
  if (!city || !who || latitude === null || longitude === null || duration === null || start === null || earliest === null || latest === null) return null;
  if (start + duration > 24 || latest <= earliest) return null;
  return {
    place: { name: city, region: "", country: "", countryCode: /^[A-Z]{2}$/.test(cc) ? cc : "", latitude, longitude },
    who, plan: { start, duration, earliest, latest },
  };
}
