"use client";

import { useState } from "react";
import { ArrowDown, HeartPulse, PhoneCall } from "lucide-react";
import { sourceById } from "@/lib/sources";
import { checkSigns, signsFor, type Setting } from "@/lib/warning";

const WATCH: Record<Setting, string> = {
  heat: "Your hours are hot, so watch for confusion, dizziness and very hot skin.",
  cold: "Your hours are cold, so watch for shivering, clumsy hands and numb skin.",
  mild: "Hard work and dirty air can still make someone ill on a mild day.",
};

/** Tick what you see and get the urgency and the first steps. Nothing is saved or sent. */
export function WarningSigns({ setting }: { setting: Setting }) {
  const [ticked, setTicked] = useState<string[]>([]);
  const result = checkSigns(ticked, setting);
  return (
    <section className="wrap mt-10 py-10 max-sm:px-2" aria-labelledby="signs-title">
      <div className="glass rounded-[2rem] p-4 sm:p-10">
        <h2 id="signs-title" className="display max-w-4xl text-[clamp(2.2rem,5vw,4.6rem)]">Spot illness early</h2>
        <p className="mt-4 max-w-2xl text-lg">Tick what you see in yourself or someone in the crew. {WATCH[setting]}</p>
        <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:gap-14">
          <div>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {signsFor(setting).map((s) => (
                <li key={s.id} className="border-t border-line">
                  <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2 font-semibold">
                    <input
                      type="checkbox" className="size-5 shrink-0 accent-sun" checked={ticked.includes(s.id)}
                      onChange={(e) => setTicked(e.target.checked ? [...ticked, s.id] : ticked.filter((t) => t !== s.id))}
                    />
                    {s.label}
                  </label>
                </li>
              ))}
            </ul>
            {ticked.length > 0 && <button type="button" onClick={() => setTicked([])} className="mt-4 min-h-11 cursor-pointer rounded-full border border-white/50 px-5 font-semibold hover:bg-white/10">Clear all</button>}
          </div>
          {result && (
            <a href="#signs-answer" onClick={(e) => { e.preventDefault(); document.getElementById("signs-answer")?.scrollIntoView({ block: "center" }); }} className={`sticky bottom-3 z-10 -mt-4 flex min-h-12 items-center justify-between rounded-full px-5 font-bold text-deep shadow-xl lg:hidden ${result.urgent ? "bg-avoid" : "bg-sun"}`}>
              {result.urgent ? "Call for help now: first steps" : "Stop now: first steps"} <ArrowDown className="size-5" aria-hidden />
            </a>
          )}
          <div id="signs-answer" aria-live="assertive">
            {result ? (
              <div className={`rounded-3xl p-5 text-deep sm:p-7 ${result.urgent ? "bg-avoid" : "bg-sun"}`}>
                <h3 className="display flex items-start gap-3 text-2xl sm:text-3xl">
                  {result.urgent ? <PhoneCall className="mt-1 size-7 shrink-0" aria-hidden /> : <HeartPulse className="mt-1 size-7 shrink-0" aria-hidden />}
                  {result.urgent ? "Call for help now" : "Stop now and get care"}
                </h3>
                <p className="mt-3 font-semibold">This can be a sign of {result.may.join(", or ")}.</p>
                <ol className="mt-3 list-decimal space-y-2 pl-5">{result.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                <p className="mt-4 text-sm">
                  From {result.sources.map((id, i) => (
                    <span key={id}>{i > 0 && ", "}<a className="underline" href={sourceById(id).url} target="_blank" rel="noreferrer">{sourceById(id).publisher}</a></span>
                  ))}.
                </p>
              </div>
            ) : (
              <p className="rounded-3xl bg-white/10 p-5 text-lg sm:p-7">You will see how urgent it is and what to do first. If you are worried and nothing here fits, get medical help anyway.</p>
            )}
            <p className="mt-4 text-sm text-white/85">This list is not complete and cannot diagnose anyone. What you tick is not saved or sent.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
