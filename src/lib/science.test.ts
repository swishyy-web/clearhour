import { describe, expect, it } from "vitest";
import {
  AIR_CLEANER_RANGE, INHALATION, airVerdict, aqiCategory, cToF, doseUg, fToC,
  heatCategory, heatIndexF, heatVerdict, isSaudiMiddayBan, pm25ToAqi,
  sensitiveReasons, type Profile,
} from "./science";
import { SOURCES } from "./sources";

const adult: Profile = {
  age: "31-40", effort: "moderate", lungCondition: false,
  heartCondition: false, pregnant: false, outdoorWorker: false,
  directSun: false,
};

describe("PM2.5 to AQI (EPA 2024 breakpoints)", () => {
  it.each([
    [0, 0], [9.0, 50], [9.1, 51], [35.4, 100], [35.5, 101], [55.4, 150],
    [55.5, 151], [125.4, 200], [125.5, 201], [225.4, 300], [225.5, 301],
    [900, 301],
  ])("%f µg/m³ is AQI %i", (c, aqi) => expect(pm25ToAqi(c)).toBe(aqi));

  it("truncates to one decimal like the EPA method", () => {
    expect(pm25ToAqi(9.09)).toBe(50);
    expect(pm25ToAqi(35.49)).toBe(100);
  });

  it("never goes down as pollution goes up", () => {
    let last = -1;
    for (let c = 0; c < 400; c += 0.1) {
      const aqi = pm25ToAqi(c);
      expect(aqi).toBeGreaterThanOrEqual(last);
      last = aqi;
    }
  });

  it("puts the index in the right category", () => {
    expect(aqiCategory(50).key).toBe("good");
    expect(aqiCategory(151).key).toBe("unhealthy");
    expect(aqiCategory(301).key).toBe("hazardous");
  });
});

describe("heat index (NWS)", () => {
  // Reference points from the published NWS heat index chart.
  it.each([
    [90, 50, 95], [90, 70, 105], [96, 50, 108], [100, 40, 109], [86, 90, 105],
    [80, 40, 80],
  ])("%i °F at %i%% humidity feels like about %i °F", (t, rh, hi) =>
    expect(Math.abs(heatIndexF(t, rh) - hi)).toBeLessThanOrEqual(1.3));

  it("uses the simple formula when it is mild", () => {
    expect(heatIndexF(68, 50)).toBeGreaterThan(64);
    expect(heatIndexF(68, 50)).toBeLessThan(70);
  });

  it("handles very dry heat without returning NaN", () => {
    for (let t = 60; t < 130; t++)
      for (let rh = 1; rh <= 100; rh += 3)
        expect(Number.isFinite(heatIndexF(t, rh))).toBe(true);
  });

  it("uses NWS category limits", () => {
    expect(heatCategory(79.9).key).toBe("none");
    expect(heatCategory(80).key).toBe("caution");
    expect(heatCategory(90).key).toBe("extreme-caution");
    expect(heatCategory(103).key).toBe("danger");
    expect(heatCategory(125).key).toBe("extreme-danger");
    expect(heatVerdict(102.9)).toBe("care");
    expect(heatVerdict(103)).toBe("avoid");
  });

  it("converts units both ways", () => {
    expect(cToF(40)).toBe(104);
    expect(fToC(104)).toBe(40);
  });
});

describe("who is sensitive", () => {
  it("does not flag a healthy adult", () =>
    expect(sensitiveReasons(adult)).toEqual([]));
  it("flags every AirNow group", () => {
    expect(sensitiveReasons({ ...adult, age: "6-10" })).toHaveLength(1);
    expect(sensitiveReasons({ ...adult, age: "71-80" })).toHaveLength(1);
    expect(sensitiveReasons({
      ...adult, lungCondition: true, heartCondition: true, pregnant: true,
      outdoorWorker: true,
    })).toHaveLength(4);
  });
  it("is stricter for sensitive people", () => {
    expect(airVerdict(120, false)).toBe("go");
    expect(airVerdict(120, true)).toBe("care");
    expect(airVerdict(160, false)).toBe("care");
    expect(airVerdict(160, true)).toBe("avoid");
    expect(airVerdict(210, false)).toBe("avoid");
  });
});

describe("dose", () => {
  it("multiplies concentration, breathing rate and time", () =>
    expect(doseUg(50, 0.027, 60)).toBeCloseTo(81));
  it("breathes more with more effort at every age", () => {
    for (const r of Object.values(INHALATION)) {
      expect(r.resting).toBeLessThan(r.light);
      expect(r.light).toBeLessThan(r.moderate);
      expect(r.moderate).toBeLessThan(r.high);
    }
  });
  it("keeps the air cleaner range inside the published one", () => {
    expect(AIR_CLEANER_RANGE.min).toBeGreaterThanOrEqual(0.063);
    expect(AIR_CLEANER_RANGE.max).toBeLessThanOrEqual(0.827);
  });
});

describe("Saudi midday ban", () => {
  it("covers 12:00 to 15:00 in season for outdoor workers only", () => {
    expect(isSaudiMiddayBan("SA", "2026-07-01T12:00", true)).toBe(true);
    expect(isSaudiMiddayBan("SA", "2026-07-01T14:00", true)).toBe(true);
    expect(isSaudiMiddayBan("SA", "2026-07-01T15:00", true)).toBe(false);
    expect(isSaudiMiddayBan("SA", "2026-06-14T13:00", true)).toBe(false);
    expect(isSaudiMiddayBan("SA", "2026-09-15T13:00", true)).toBe(true);
    expect(isSaudiMiddayBan("SA", "2026-07-01T13:00", false)).toBe(false);
    expect(isSaudiMiddayBan("AE", "2026-07-01T13:00", true)).toBe(false);
  });
});

describe("sources", () => {
  it("has unique ids and https links", () => {
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
    for (const s of SOURCES) expect(s.url).toMatch(/^https:\/\//);
  });
});
