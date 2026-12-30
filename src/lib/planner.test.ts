import { describe, expect, it } from "vitest";
import { localHourIso, mergeHours, type Conditions } from "./openmeteo";
import {
  DEFAULT_ACTIONS, bestWindow, dayHours, evaluateWindow, percentCut,
  protectedDose, referenceDose, sensorFactor, simulate,
} from "./planner";
import type { Profile } from "./science";

const DATE = "2026-07-10";
const worker: Profile = {
  age: "31-40", effort: "moderate", lungCondition: false,
  heartCondition: false, pregnant: false, outdoorWorker: true,
  directSun: false,
};

/** Clean mornings, dirty and hot afternoons. */
function fakeDay(
  pm: (h: number) => number, temp: (h: number) => number, countryCode = "AE",
): Conditions {
  return {
    place: { name: "Test", region: "", country: "", countryCode, latitude: 0, longitude: 0 },
    mode: "replay",
    nowIso: null,
    hours: Array.from({ length: 24 }, (_, h) => ({
      time: `${DATE}T${String(h).padStart(2, "0")}:00`,
      pm25: pm(h), pm10: null, ozone: null, aqiPm10: null, aqiOzone: null,
      tempC: temp(h), humidity: 40,
    })),
  };
}
const plan = { start: 13, duration: 3, earliest: 5, latest: 22 };

describe("window finder", () => {
  it("picks the cleanest window when heat is mild", () => {
    const hours = dayHours(fakeDay((h) => (h >= 8 && h < 11 ? 5 : 40), () => 20), DATE, worker);
    expect(bestWindow(hours, plan, worker)?.start).toBe(8);
  });

  it("puts dangerous heat ahead of a lower dose", () => {
    // 11:00-14:00 is cleanest but 45 °C; 05:00-08:00 is dirtier but cool.
    const hours = dayHours(
      fakeDay((h) => (h >= 11 && h < 14 ? 5 : 20), (h) => (h >= 8 && h < 21 ? 45 : 24)),
      DATE, worker,
    );
    const best = bestWindow(hours, plan, worker);
    expect(best?.start).toBe(5);
    expect(best?.avoidHours).toBe(0);
  });

  it("matches a brute-force search on random days", () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 200; n++) {
      const pms = Array.from({ length: 24 }, () => random() * 200);
      const temps = Array.from({ length: 24 }, () => 15 + random() * 32);
      const hours = dayHours(fakeDay((h) => pms[h], (h) => temps[h]), DATE, worker);
      const best = bestWindow(hours, plan, worker)!;
      for (let s = 5; s + 3 <= 22; s++) {
        const other = evaluateWindow(hours, s, 3, worker)!;
        const key = (w: typeof best) => w.avoidHours * 1e9 + w.careHours * 1e7 + w.doseUg;
        expect(key(best)).toBeLessThanOrEqual(key(other) + 1e-6);
      }
    }
  });

  it("never starts in the past or outside the allowed range", () => {
    const hours = dayHours(fakeDay((h) => h + 1, () => 20), DATE, worker);
    expect(bestWindow(hours, plan, worker, 9)?.start).toBe(9);
    expect(bestWindow(hours, plan, worker, 20)).toBeNull();
    expect(evaluateWindow(hours, 22, 3, worker)).toBeNull();
  });

  it("keeps the planned time on a tie", () => {
    const hours = dayHours(fakeDay(() => 10, () => 20), DATE, worker);
    expect(bestWindow(hours, plan, worker)?.start).toBe(13);
  });

  it("blocks the Saudi midday hours", () => {
    const hours = dayHours(fakeDay(() => 3, () => 20, "SA"), DATE, worker);
    expect(hours[13].verdict).toBe("avoid");
    expect(hours[13].limitedBy).toEqual(["law"]);
    expect(hours[15].verdict).toBe("go");
  });

  it("uses the worst pollutant for the verdict", () => {
    const day = fakeDay(() => 5, () => 20);
    day.hours[10].aqiPm10 = 180;
    const hours = dayHours(day, DATE, worker);
    expect(hours[10].driver).toBe("PM10");
    expect(hours[10].verdict).toBe("avoid");
  });

  it("adds the direct sun allowance only by day", () => {
    const shade = dayHours(fakeDay(() => 5, () => 30), DATE, worker);
    const sun = dayHours(fakeDay(() => 5, () => 30), DATE, { ...worker, directSun: true });
    expect(sun[12].feelsF - shade[12].feelsF).toBeCloseTo(15);
    expect(sun[3].feelsF).toBeCloseTo(shade[3].feelsF);
  });
});

describe("simulator", () => {
  const hours = dayHours(fakeDay((h) => (h < 12 ? 20 : 80), () => 20), DATE, worker);
  const planned = evaluateWindow(hours, 13, 3, worker)!;
  const best = bestWindow(hours, plan, worker)!;

  it("matches a hand calculation", () => {
    // 80 µg/m³ × 0.027 m³/min × 180 min = 388.8 µg
    expect(planned.doseUg).toBeCloseTo(388.8);
    // Half the time indoors: 194.4 + 80 × 0.62 × 0.0043 × 90 = 213.5952
    expect(protectedDose(planned.hours, worker, { ...DEFAULT_ACTIONS, indoorShare: 0.5 }))
      .toBeCloseTo(213.5952);
  });

  it("never increases the dose as actions are added", () => {
    const steps = simulate(planned, best, worker, {
      shift: true, easier: true, indoorShare: 0.4, airCleaner: true,
      cleanerCut: 0.5, mask: true, maskCut: 0.6,
    });
    expect(steps.map((s) => s.key)).toEqual(["plan", "shift", "easier", "indoor", "cleaner", "mask"]);
    for (let i = 1; i < steps.length; i++)
      expect(steps[i].dose).toBeLessThan(steps[i - 1].dose);
  });

  it("does nothing when every action is off", () => {
    const steps = simulate(planned, best, worker, { ...DEFAULT_ACTIONS, shift: false });
    expect(steps).toHaveLength(1);
  });

  it("compares with WHO air fairly", () => {
    expect(planned.doseUg / referenceDose(worker, 3)).toBeCloseTo(80 / 15);
    expect(percentCut(200, 50)).toBe(75);
    expect(percentCut(0, 0)).toBe(0);
  });
});

describe("data handling", () => {
  it("joins by time and drops hours with missing values", () => {
    const merged = mergeHours(
      { utc_offset_seconds: 0, hourly: { time: ["a", "b", "c"], pm2_5: [1, null, 3], pm10: [1, 2, null] } },
      { utc_offset_seconds: 0, hourly: { time: ["c", "a", "b"], temperature_2m: [30, 10, 20], relative_humidity_2m: [3, 1, 2] } },
    );
    expect(merged.map((h) => [h.time, h.tempC, h.pm10])).toEqual([["a", 10, 1], ["c", 30, null]]);
  });
  it("finds the local hour, including half-hour time zones", () => {
    const ms = Date.UTC(2026, 11, 30, 22, 40);
    expect(localHourIso(ms, 10800)).toBe("2026-12-31T01:00");
    expect(localHourIso(ms, 19800)).toBe("2026-12-31T04:00");
  });
  it("scales to a sensor and ignores bad input", () => {
    expect(sensorFactor(50, 100)).toBe(0.5);
    expect(sensorFactor(null, 100)).toBe(1);
    expect(sensorFactor(-4, 100)).toBe(1);
    expect(sensorFactor(9999, 10)).toBe(5);
    expect(sensorFactor(10, 0)).toBe(1);
  });
});
