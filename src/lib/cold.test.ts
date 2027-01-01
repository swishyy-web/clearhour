import { describe, expect, it } from "vitest";
import type { Conditions } from "./openmeteo";
import { betterDay, bestWindow, dayHours, evaluateWindow, type WindowResult } from "./planner";
import { PRESETS } from "./presets";
import { coldVerdict, windChillC } from "./science";

const rider = PRESETS[0].profile;
const day = (temp: (h: number) => number, windKmh: number | null): Conditions => ({
  place: { name: "T", region: "", country: "", countryCode: "CA", latitude: 0, longitude: 0 }, mode: "replay", nowIso: null,
  hours: Array.from({ length: 24 }, (_, h) => ({
    time: `2027-01-10T${String(h).padStart(2, "0")}:00`, pm25: h < 6 ? 2 : 10, pm10: null, ozone: null, aqiPm10: null, aqiOzone: null,
    tempC: temp(h), humidity: 70, windKmh,
  })),
});

describe("cold", () => {
  it("matches Environment Canada's published wind chill values", () => {
    for (const [t, v, want] of [[-15, 20, -24], [-20, 30, -33], [-30, 40, -48], [0, 10, -3], [-10, 10, -15], [-50, 60, -78]]) {
      expect(Math.round(windChillC(t, v))).toBe(want);
    }
    expect(windChillC(5, 50)).toBe(5);
    expect(windChillC(-20, 3)).toBe(-20);
  });

  it("uses the published band edges", () => {
    expect([-9, -10, -27, -28].map(coldVerdict)).toEqual(["go", "care", "care", "avoid"]);
  });

  it("skips freezing early hours even when their air is cleaner", () => {
    const hours = dayHours(day((h) => (h < 10 ? -25 : -4), 20), "2027-01-10", rider);
    expect(hours[3]).toMatchObject({ verdict: "avoid", limitedBy: ["cold"], cold: true });
    expect(bestWindow(hours, { start: 3, duration: 2, earliest: 0, latest: 24 }, rider)!.start).toBeGreaterThanOrEqual(10);
  });

  it("still counts an hour with no wind reading", () => {
    const hours = dayHours(day(() => -12, null), "2027-01-10", rider);
    expect(hours[0].verdict).toBe("care");
  });
});

describe("better day", () => {
  const w = (avoidHours: number, careHours = 0) => ({ ...evaluateWindow(dayHours(day(() => 20, 5), "2027-01-10", rider), 8, 2, rider)!, avoidHours, careHours }) as WindowResult;
  const days = [{ date: "a", best: w(2) }, { date: "b", best: w(1) }, { date: "c", best: w(0, 2) }, { date: "d", best: w(0, 2) }];
  it("offers the soonest of the safest days", () => expect(betterDay(days, "a")?.date).toBe("c"));
  it("offers nothing when the chosen day is already free of Avoid hours", () => expect(betterDay(days, "c")).toBeNull());
  it("offers nothing when every day is as bad", () => expect(betterDay([{ date: "a", best: w(2) }, { date: "b", best: w(2) }], "a")).toBeNull());
  it("offers a day when the chosen one has no start left", () => expect(betterDay([{ date: "a", best: null }, { date: "b", best: w(1) }], "a")?.date).toBe("b"));
});
