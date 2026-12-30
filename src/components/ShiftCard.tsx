"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { buildCard, type CardInput, type CardLanguage } from "@/lib/card";

export function ShiftCard({ input }: { input: CardInput }) {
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

  return (
    <section className="panel grid gap-6 lg:grid-cols-[22rem_1fr] lg:gap-10" aria-labelledby="card-title">
      <div>
        <h2 id="card-title" className="font-display text-2xl font-bold">Send it to the crew</h2>
        <p className="mt-1 text-soft">
          Many people at risk will never open a dashboard. This message works in any chat app and needs no sign-up to read.
        </p>
        <div className="mt-4 flex gap-2" role="group" aria-label="Message language">
          {([["en", "English"], ["ar", "العربية"]] as const).map(([key, label]) => (
            <button
              key={key} type="button" lang={key} aria-pressed={language === key} onClick={() => setLanguage(key)}
              className={`min-h-11 cursor-pointer rounded-lg border px-4 font-semibold ${language === key ? "border-deep bg-deep text-white" : "border-line hover:border-brand"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p lang={language} dir={language === "ar" ? "rtl" : "ltr"} className="select-all whitespace-pre-line rounded-xl bg-go-tint p-5 text-lg leading-relaxed">
          {text}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={copy} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-brand px-4 font-semibold text-white hover:bg-deep">
            {copied === text ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
            <span aria-live="polite">{copied === text ? "Copied" : "Copy message"}</span>
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-4 font-semibold hover:border-brand"
          >
            <MessageCircle className="size-5" aria-hidden /> Open in WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}
