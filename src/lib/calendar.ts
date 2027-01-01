/** Calendar files (.ics), built in the browser and opened by any calendar app. */

/** UTC time of a local hour such as 2027-01-02, 16 in a time zone. */
export function toUtc(date: string, hour: number, timeZone: string): Date {
  const local = Date.parse(`${date}T00:00Z`) + hour * 36e5;
  const shown = (ms: number) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(ms));
    const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);
    return Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"));
  };
  // Twice, so a clock change between the first guess and the real hour is counted.
  const guess = local - (shown(local) - local);
  return new Date(guess + (local - shown(guess)));
}

const stamp = (d: Date) => `${d.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
const escape = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");

/** Lines may hold 75 bytes, so Arabic text is cut by bytes and never inside a letter. */
function fold(line: string): string {
  const size = new TextEncoder();
  let out = "", used = 0;
  for (const letter of line) {
    const bytes = size.encode(letter).length;
    if (used + bytes > 74) { out += "\r\n "; used = 1; }
    out += letter;
    used += bytes;
  }
  return out;
}

export function buildCalendar(e: { title: string; text: string; place: string; from: Date; to: Date; now: Date }): string {
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ClearHour//Plan//EN", "BEGIN:VEVENT",
    `UID:${stamp(e.from)}-${stamp(e.to)}@clearhour`, `DTSTAMP:${stamp(e.now)}`, `DTSTART:${stamp(e.from)}`, `DTEND:${stamp(e.to)}`,
    `SUMMARY:${escape(e.title)}`, `LOCATION:${escape(e.place)}`, `DESCRIPTION:${escape(e.text)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT1H", `DESCRIPTION:${escape(e.title)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
