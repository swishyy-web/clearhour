import { describe, expect, it } from "vitest";
import { RIYADH } from "./openmeteo";
import { planFromHash, planToHash } from "./planlink";
import { PRESETS } from "./presets";

describe("plan links", () => {
  it("brings back the same plan for every person in the menu", () => {
    for (const { name, plan } of PRESETS) {
      const back = planFromHash(`#${planToHash({ place: RIYADH, who: name, plan })}`);
      expect(back?.who).toBe(name);
      expect(back?.plan).toEqual(plan);
      expect(back?.place.name).toBe(RIYADH.name);
      expect(back?.place.countryCode).toBe("SA");
      expect(back?.place.latitude).toBeCloseTo(RIYADH.latitude, 3);
    }
  });
  it("keeps city names that are not in English", () => {
    const place = { ...RIYADH, name: "الرياض & São Paulo" };
    expect(planFromHash(planToHash({ place, who: PRESETS[0].name, plan: PRESETS[0].plan }))?.place.name).toBe(place.name);
  });
  it("ignores broken links", () => {
    const good = planToHash({ place: RIYADH, who: PRESETS[0].name, plan: PRESETS[0].plan });
    expect(planFromHash("")).toBeNull();
    for (const [key, value] of [["lat", "999"], ["lon", ""], ["who", "Nobody"], ["start", "1.5"], ["start", "22"], ["hours", "0"], ["to", "3"], ["city", " "]]) {
      const q = new URLSearchParams(good);
      q.set(key, value);
      expect(planFromHash(q.toString()), `${key}=${value}`).toBeNull();
    }
  });
});
