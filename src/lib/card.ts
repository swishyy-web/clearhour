import { pad, percentCut, type PlannedHour, type WindowResult } from "./planner";

export type CardLanguage = "en" | "ar";

export interface CardInput {
  city: string;
  date: string;
  planned: WindowResult;
  best: WindowResult;
  hours: PlannedHour[];
  earliest: number;
  latest: number;
  /** A forecast day with fewer hours to avoid, if there is one. */
  better?: { date: string; best: WindowResult } | null;
}

/** [12,13,14,17] becomes "12:00–15:00, 17:00–18:00". */
export function hourRanges(hours: number[]): string {
  const ranges: [number, number][] = [];
  for (const h of hours) {
    const last = ranges[ranges.length - 1];
    if (last && last[1] === h) last[1] = h + 1;
    else ranges.push([h, h + 1]);
  }
  return ranges.map(([a, b]) => `${pad(a)}–${pad(b)}`).join(", ");
}

const longDate = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${date}T00:00Z`));

/** Plain text that fits in one phone message. */
export function buildCard(input: CardInput, language: CardLanguage): string {
  const { city, date, planned, best, hours, earliest, latest, better } = input;
  const moved = best.start !== planned.start;
  const cut = percentCut(planned.doseUg, best.doseUg);
  const avoid = hourRanges(
    hours
      .filter((h) => h.verdict === "avoid" && h.hour >= earliest && h.hour < latest)
      .map((h) => h.hour),
  );
  const hot = best.maxFeelsF >= 80;
  const cold = best.hours.some((h) => h.cold);
  const veryHot = best.maxFeelsF >= 90;
  const range = (w: WindowResult) => `${pad(w.start)}–${pad(w.end)}`;

  const lines =
    language === "en"
      ? [
          `Outdoor plan: ${city}, ${longDate(date, "en-GB")}`,
          `${best.avoidHours > 0 ? "Least bad time" : "Best time"}: ${range(best)}`,
          moved && `Instead of: ${range(planned)}`,
          moved && cut > 0 && `Fine dust breathed in: ${cut}% less`,
          best.avoidHours > 0 &&
            "Conditions are still unhealthy then. Postpone if you can.",
          better && `${better.best.avoidHours ? "Less bad day" : "Better day"}: ${longDate(better.date, "en-GB")}, ${range(better.best)}`,
          avoid && `Avoid: ${avoid}`,
          hot && "Water: 1 cup every 15–20 minutes. Do not wait for thirst.",
          veryHot && "Rest: at least 15 minutes in shade or cool air every 2 hours.",
          cold && "Cold: cover your skin. Check your face and fingers for numbness.",
          "Stop and get help if you feel dizzy or short of breath.",
        ]
      : [
          `خطة العمل في الخارج: ${city}، ${longDate(date, "ar-u-ca-gregory-nu-latn")}`,
          `${best.avoidHours > 0 ? "الوقت الأقل ضررًا" : "أفضل وقت"}: ${range(best)}`,
          moved && `بدلًا من: ${range(planned)}`,
          moved && cut > 0 && `الغبار الدقيق المستنشق: أقل بنسبة ${cut}%`,
          best.avoidHours > 0 &&
            "الظروف غير صحية في هذا الوقت أيضًا. أجّل العمل إن أمكن.",
          better && `${better.best.avoidHours ? "يوم أقل ضررًا" : "يوم أفضل"}: ${longDate(better.date, "ar-u-ca-gregory-nu-latn")}، ${range(better.best)}`,
          avoid && `تجنب: ${avoid}`,
          hot && "الماء: كوب كل 15 إلى 20 دقيقة، ولا تنتظر العطش.",
          veryHot &&
            "الراحة: 15 دقيقة على الأقل في الظل أو في مكان بارد كل ساعتين.",
          cold && "البرد: غطِّ بشرتك، وانتبه لأي خدر في الوجه أو الأصابع.",
          "توقف واطلب المساعدة إذا شعرت بدوخة أو ضيق في التنفس.",
        ];
  return lines.filter(Boolean).join("\n");
}
