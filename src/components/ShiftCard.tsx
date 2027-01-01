"use client";

import { useState } from "react";
import { CalendarPlus, Check, Copy, MessageCircle } from "lucide-react";
import { buildCard, type CardInput, type CardLanguage } from "@/lib/card";
import { buildCalendar, toUtc } from "@/lib/calendar";

export function ShiftCard({ input, timeZone }: { input: CardInput; timeZone?: string }) {
  const [language, setLanguage] = useState<CardLanguage>("en");
  const [copied, setCopied] = useState<string | null>(null);
  const text = buildCard(input, language);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch {
      setCopied(null);
    }
  }

  function addToCalendar(zone: string) {
    const { city, date, best } = input;
    const file = buildCalendar({
      title: `${language === "en" ? "Outdoor plan" : "خطة العمل في الخارج"}: ${city}`, text, place: city,
      from: toUtc(date, best.start, zone), to: toUtc(date, best.end, zone), now: new Date(),
    });
    const url = URL.createObjectURL(new Blob([file], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `clearhour-${date}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section data-night className="mt-[60svh] flex min-h-svh items-center py-20 sm:py-28" aria-labelledby="card-title">
      <div className="wrap space-y-8">
      <div>
        <h2 id="card-title" className="display text-[clamp(2.6rem,7vw,6.5rem)]">Send it to the crew</h2>
        <p className="mt-5 max-w-lg text-lg">
          Many people at risk will never open a dashboard. This message works in any chat app and needs no sign-up to read.
        </p>
        <div className="mt-4 flex gap-2" role="group" aria-label="Message language">
          {([["en", "English"], ["ar", "العربية"]] as const).map(([key, label]) => (
            <button
              key={key} type="button" lang={key} aria-pressed={language === key} onClick={() => setLanguage(key)}
              className={`min-h-11 cursor-pointer rounded-full border px-5 font-semibold ${language === key ? "border-white bg-white text-deep" : "border-white/50 hover:bg-white/10"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p lang={language} dir={language === "ar" ? "rtl" : "ltr"} className="rise select-all whitespace-pre-line max-w-xl rounded-3xl rounded-br-md bg-white p-6 text-lg text-deep sm:p-8 sm:text-xl leading-relaxed">
          {text}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={copy} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-sun px-5 font-semibold text-deep hover:bg-white">
            {copied === text ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
            <span aria-live="polite">{copied === text ? "Copied" : "Copy message"}</span>
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/50 px-5 font-semibold hover:bg-white/10"
          >
            <MessageCircle className="size-5" aria-hidden /> Open in WhatsApp
          </a>
          {timeZone && (
            <button type="button" onClick={() => addToCalendar(timeZone)} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-white/50 px-5 font-semibold hover:bg-white/10">
              <CalendarPlus className="size-5" aria-hidden /> Add to calendar
            </button>
          )}
        </div>
      </div>
      </div>
    </section>
  );
}
