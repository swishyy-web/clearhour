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
    <section className="bg-[#bfe6d3] py-16 sm:py-28" aria-labelledby="card-title">
      <div className="wrap grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
      <div>
        <h2 id="card-title" className="display text-[clamp(2.4rem,6vw,5.5rem)]">Send it to the crew</h2>
        <p className="mt-5 max-w-lg text-lg">
          Many people at risk will never open a dashboard. This message works in any chat app and needs no sign-up to read.
        </p>
        <div className="mt-4 flex gap-2" role="group" aria-label="Message language">
          {([["en", "English"], ["ar", "العربية"]] as const).map(([key, label]) => (
            <button
              key={key} type="button" lang={key} aria-pressed={language === key} onClick={() => setLanguage(key)}
              className={`min-h-11 cursor-pointer rounded-full border px-5 font-semibold ${language === key ? "border-ink bg-ink text-white" : "border-ink/40 hover:border-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p lang={language} dir={language === "ar" ? "rtl" : "ltr"} className="select-all whitespace-pre-line max-w-xl rounded-3xl rounded-br-md bg-white p-6 text-lg shadow-[0_20px_50px_-20px_rgb(11_21_48/0.45)] sm:p-8 sm:text-xl leading-relaxed">
          {text}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={copy} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-brand px-5 font-semibold text-white hover:bg-deep">
            {copied === text ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
            <span aria-live="polite">{copied === text ? "Copied" : "Copy message"}</span>
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/40 px-5 font-semibold hover:border-ink"
          >
            <MessageCircle className="size-5" aria-hidden /> Open in WhatsApp
          </a>
        </div>
      </div>
      </div>
    </section>
  );
}
