import { describe, expect, it } from "vitest";
import { buildCard, hourRanges } from "./card";
import { savedSample } from "./openmeteo";
import { bestWindow, dayHours, evaluateWindow } from "./planner";
import type { Profile } from "./science";

const rider: Profile = {
  age: "21-30", effort: "moderate", lungCondition: false,
  heartCondition: false, pregnant: false, outdoorWorker: true, directSun: true,
};

describe("shift card", () => {
  it("joins neighbouring hours", () => {
    expect(hourRanges([12, 13, 14, 17])).toBe("12:00–15:00, 17:00–18:00");
    expect(hourRanges([])).toBe("");
    expect(hourRanges([23])).toBe("23:00–00:00");
  });

  it("builds both languages from the saved Riyadh day", () => {
    const hours = dayHours(savedSample(), "2026-07-20", rider);
    expect(hours).toHaveLength(24);
    const plan = { start: 12, duration: 4, earliest: 4, latest: 23 };
    const planned = evaluateWindow(hours, 12, 4, rider)!;
    const best = bestWindow(hours, plan, rider)!;
    const input = { city: "Riyadh", date: "2026-07-20", planned, best, hours, earliest: 4, latest: 23 };
    for (const language of ["en", "ar"] as const) {
      const card = buildCard(input, language);
      expect(card).toContain("Riyadh");
      expect(card).toContain("12:00–16:00");
      expect(card).not.toMatch(/false|undefined|NaN/);
      expect(card.length).toBeLessThan(700);
    }
  });
});
