import { describe, expect, it } from "vitest";
import { buildCalendar, toUtc } from "./calendar";

describe("calendar file", () => {
  it("turns the city's hours into UTC, across clock changes", () => {
    expect(toUtc("2027-01-02", 16, "Asia/Riyadh").toISOString()).toBe("2027-01-02T13:00:00.000Z");
    expect(toUtc("2027-01-02", 4, "Asia/Kolkata").toISOString()).toBe("2027-01-01T22:30:00.000Z");
    expect(toUtc("2027-03-14", 1, "America/Toronto").toISOString()).toBe("2027-03-14T06:00:00.000Z");
    expect(toUtc("2027-03-14", 9, "America/Toronto").toISOString()).toBe("2027-03-14T13:00:00.000Z");
    expect(toUtc("2027-01-02", 24, "UTC").toISOString()).toBe("2027-01-03T00:00:00.000Z");
  });

  it("escapes text and keeps every line within 75 bytes", () => {
    const from = toUtc("2027-01-02", 16, "Asia/Riyadh"), to = toUtc("2027-01-02", 20, "Asia/Riyadh");
    const file = buildCalendar({ title: "خطة العمل في الخارج: الرياض", text: `A, b; c\n${"غبار ".repeat(40)}`, place: "Riyadh", from, to, now: from });
    expect(file).toContain("DTSTART:20270102T130000Z\r\nDTEND:20270102T170000Z");
    expect(file).toContain("A\\, b\\; c\\n");
    expect(file.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(file.replace(/\r\n /g, "")).toContain("غبار ".repeat(40));
  });
});
