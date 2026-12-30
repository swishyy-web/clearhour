import { describe, expect, it } from "vitest";
import year from "@/data/backtest.json";
import { PRESETS } from "./presets";

describe("saved backtest", () => {
  it("covers the same people as the app", () => {
    expect(year.people.map((p) => p.name)).toEqual(PRESETS.map((p) => p.name));
  });
  it("has totals that add up", () => {
    for (const key of ["days", "avoidPlanned", "avoidSameDay", "avoidDayBefore", "moreDustDays", "noGoodDays"] as const) {
      const cities = year.people.map((p) => Object.values(p.cities).reduce((n, c) => n + c[key], 0));
      expect(cities).toEqual(year.people.map((p) => p.total[key]));
      expect(cities.reduce((a, b) => a + b)).toBe(year.all[key]);
    }
  });
  it("never leaves more Avoid hours than the usual time", () => {
    for (const p of year.people) for (const c of Object.values(p.cities)) expect(c.avoidSameDay).toBeLessThanOrEqual(c.avoidPlanned);
  });
});
