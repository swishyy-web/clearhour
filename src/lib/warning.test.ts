import { describe, expect, it } from "vitest";
import { sourceById } from "./sources";
import { SIGNS, checkSigns, signsFor } from "./warning";

describe("warning signs", () => {
  it("says nothing when nothing is ticked", () => expect(checkSigns([], "heat")).toBeNull());

  it("is urgent as soon as one urgent sign is ticked, whatever else is", () => {
    for (const a of SIGNS) for (const b of SIGNS) for (const setting of ["heat", "cold", "mild"] as const) {
      const seen = signsFor(setting).filter((s) => s === a || s === b);
      const result = checkSigns([a.id, b.id], setting);
      if (!seen.length) { expect(result).toBeNull(); continue; }
      expect(result!.urgent).toBe(seen.some((s) => s.urgent));
      expect(result!.steps[0].startsWith("Call your local emergency number")).toBe(result!.urgent);
    }
  });

  it("cools in heat, warms in cold and never does both for confusion", () => {
    const text = (s: "heat" | "cold" | "mild") => checkSigns(["confused"], s)!.steps.join(" ");
    expect(text("heat")).toContain("Cool them fast");
    expect(text("cold")).toContain("Warm them");
    expect(text("cold")).not.toContain("Cool them");
    expect(text("mild")).not.toMatch(/Cool them|Warm them/);
  });

  it("names a real source for every sign", () => {
    for (const s of SIGNS) for (const id of checkSigns([s.id], "cold")!.sources) expect(sourceById(id).url).toMatch(/^https/);
  });
});
