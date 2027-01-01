"use client";

import { useRef } from "react";
import { BookOpen, ExternalLink, X } from "lucide-react";
import { SOURCES, type Source } from "@/lib/sources";

const GROUPS: { key: Source["group"]; title: string }[] = [
  { key: "Air", title: "Air pollution" },
  { key: "Heat", title: "Heat and cold" },
  { key: "Breathing", title: "Breathing rates" },
  { key: "Protection", title: "Protective actions" },
  { key: "Signs", title: "Warning signs" },
  { key: "Data", title: "Live data" },
];

export function EvidenceDrawer() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button" onClick={() => dialog.current?.showModal()}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-white/40 px-4 font-semibold text-white hover:bg-white/10"
      >
        <BookOpen className="size-5" aria-hidden /> <span>Evidence<span className="hidden sm:inline"> and method</span></span>
      </button>
      <dialog
        data-lenis-prevent
        ref={dialog} aria-labelledby="evidence-title"
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-2xl overflow-y-auto bg-white text-ink paper"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-line bg-white px-5 py-3">
          <h2 id="evidence-title" className="text-2xl font-extrabold">Evidence and method</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-page">
            <X className="size-6" aria-hidden />
          </button>
        </div>
        <div className="space-y-6 px-5 py-6">
          <section>
            <h3 className="text-lg font-bold">How the answer is worked out</h3>
            <ol className="mt-2 list-decimal space-y-2 pl-5">
              <li>Each hour gets an air rating. PM2.5 uses the EPA’s 2024 breakpoints, PM10 and ozone use Open-Meteo’s US AQI, and the worst one counts.</li>
              <li>Each hour gets a heat rating from the US National Weather Service heat index. The direct sun option adds its worst case of 15 °F (8 °C) from 07:00 to 18:00. At 0 °C and below, Environment Canada’s wind chill is used instead: Take care from -10, Avoid from -28.</li>
              <li>The strictest rating gives Go, Take care or Avoid. Sensitive groups get the stricter AirNow advice. Saudi midday ban hours are always Avoid for outdoor workers.</li>
              <li>The finder tries every start time you allow. It picks the fewest Avoid hours, then the fewest Take care hours, then the lowest dose.</li>
            </ol>
            <p className="mt-3 rounded-lg bg-page p-3 font-semibold">
              Dose (µg) = PM2.5 (µg/m³) × air breathed (m³ per minute) × minutes × share not blocked
            </p>
          </section>
          <section>
            <h3 className="text-lg font-bold">How it was tested</h3>
            <p className="mt-2">
              The planner was run on every day from 1 December 2025 to 30 November 2026 in Riyadh, Jeddah, Cairo, Karachi, Delhi, Dhaka, Lagos and Mexico City, using each person’s default times. The ratings, not people’s health, were measured. The Saudi midday ban was left out, so obeying the law is not counted as a benefit. The data is modelled hourly air and weather, not street sensors. The test came before the cold rule, and the cold rule does not change it. Anyone can repeat it with <code>npm run backtest</code>.
            </p>
          </section>
          <section>
            <h3 className="text-lg font-bold">What this tool cannot tell you</h3>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>Your personal chance of getting ill. It compares exposure between choices; it does not predict disease.</li>
              <li>The air on your exact street. The global model has cells about 45 km wide, so roads and dust sites can be worse. Enter a local sensor reading to correct PM2.5.</li>
              <li>Exact dust levels in Riyadh. Over the test year the model averaged 148 µg/m³ of PM2.5 there. A published long-term average is 48. Compare the hours rather than trust the exact numbers, in Jeddah too.</li>
              <li>An official hourly AQI. The AQI is defined for 24-hour averages. We use its limits on hourly values as a screening signal.</li>
              <li>Whether a dose is safe. No safe threshold is claimed, and the dose covers PM2.5 only.</li>
              <li>What illness someone has. The warning-sign check sorts by urgency from published lists. It is not a diagnosis.</li>
              <li>How acclimatised someone is, or what heavy clothing adds to heat.</li>
            </ul>
            <p className="mt-3">This is an educational tool, not medical advice. People with a health condition should follow their own care plan.</p>
          </section>
          {GROUPS.map(({ key, title }) => (
            <section key={key}>
              <h3 className="text-lg font-bold">{title}</h3>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {SOURCES.filter((s) => s.group === key).map((s) => (
                  <li key={s.id} className="py-3">
                    <a href={s.url} target="_blank" rel="noreferrer" className="font-semibold text-brand underline underline-offset-2">
                      {s.title} <ExternalLink className="inline size-4" aria-hidden />
                    </a>
                    <p className="text-sm text-soft">{s.publisher}, {s.year}</p>
                    <p className="mt-1">{s.usedFor}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
