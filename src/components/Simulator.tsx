"use client";

import type { ReactNode } from "react";
import { DoseDots } from "./DoseDots";
import {
  DEFAULT_ACTIONS, pad, percentCut, referenceDose, simulate,
  type Actions, type Step, type WindowResult,
} from "@/lib/planner";
import { AIR_CLEANER_RANGE, MASK_MAX, WHO_PM25_24H, type Profile } from "@/lib/science";

const pct = (n: number) => `${Math.round(n * 100)}%`;

function Toggle({ checked, onChange, title, note, disabled, children }: {
  checked: boolean; onChange: (v: boolean) => void; title: string; note: string; disabled?: boolean; children?: ReactNode;
}) {
  return (
    <div className={`border-t border-line py-3 first:border-t-0 ${disabled ? "text-soft" : ""}`}>
      <label className={`flex items-start gap-3 ${disabled ? "" : "cursor-pointer"}`}>
        <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={checked && !disabled} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span>
          <span className="block font-semibold">{title}</span>
          <span className="block text-sm text-soft">{note}</span>
        </span>
      </label>
      {checked && !disabled && children && <div className="mt-2 pl-8">{children}</div>}
    </div>
  );
}

function Slider({ label, value, min, max, onChange }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="flex justify-between gap-3">
        {label} <strong className="tabular-nums">{pct(value)}</strong>
      </span>
      <input
        type="range" className="h-8 w-full cursor-pointer"
        min={Math.round(min * 100)} max={Math.round(max * 100)} value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
      />
    </label>
  );
}

/** Try each action alone to find the one that helps this person most. */
function strongestSingle(planned: WindowResult, best: WindowResult | null, profile: Profile): Step | null {
  const off: Actions = { ...DEFAULT_ACTIONS, shift: false };
  const options: Actions[] = [
    { ...off, shift: true },
    { ...off, easier: true },
    { ...off, indoorShare: 0.5 },
    { ...off, mask: true },
  ];
  const results = options
    .map((a) => simulate(planned, best, profile, a)[1])
    .filter((s): s is Step => s !== undefined && s.dose < planned.doseUg);
  return results.sort((a, b) => a.dose - b.dose)[0] ?? null;
}

const SINGLE_TEXT: Record<Step["key"], string> = {
  plan: "",
  shift: "moving the time",
  easier: "lowering the effort one level",
  indoor: "spending half the time resting indoors",
  cleaner: "",
  mask: "a mask that blocks half the particles",
};

export function Simulator({ planned, best, profile, actions, onActions }: {
  planned: WindowResult; best: WindowResult | null; profile: Profile; actions: Actions; onActions: (a: Actions) => void;
}) {
  const steps = simulate(planned, best, profile, actions);
  const final = steps[steps.length - 1];
  const who = referenceDose(profile, planned.end - planned.start);
  const scale = Math.max(...steps.map((s) => s.dose), who);
  const cut = percentCut(planned.doseUg, final.dose);
  const single = strongestSingle(planned, best, profile);
  const set = (change: Partial<Actions>) => onActions({ ...actions, ...change });
  const canShift = best !== null && best.start !== planned.start;
  const child = profile.age === "3-5" || profile.age === "6-10";

  return (
    <section className="on-blue py-16 sm:py-28" aria-labelledby="sim-title">
      <div className="wrap grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-20">
        <div className="lg:order-1">
          <h2 id="sim-title" className="display text-[clamp(2.4rem,6vw,5.5rem)]" aria-live="polite">
            {cut > 0 ? `${cut}% less PM2.5 breathed in` : cut < 0 ? `${-cut}% more PM2.5 breathed in` : "What would actually help?"}
          </h2>
          <p className="mt-4 text-lg">
            {Math.round(planned.doseUg)} µg of PM2.5 breathed in with your plan, {Math.round(final.dose)} µg with the actions switched on.
          </p>
          <div className="mt-8"><DoseDots before={planned.doseUg} after={final.dose} /></div>
          <ol className="mt-10 space-y-3">
            {steps.map((s, i) => (
              <li key={s.key}>
                <div className="flex justify-between gap-3">
                  <span className="font-semibold">{i > 0 && "+ "}{s.label}</span>
                  <span className="tabular-nums">{Math.round(s.dose)} µg</span>
                </div>
                <div className="relative mt-1 h-4">
                  <div className={`h-full rounded-r ${i === 0 ? "bg-white" : "bg-sun"} transition-[width] duration-500`} style={{ width: `${Math.max(0.5, (s.dose / scale) * 100)}%` }} />
                  <div className="absolute -inset-y-1.5 border-l-2 border-dashed border-ink" style={{ left: `min(${(who / scale) * 100}%, calc(100% - 2px))` }} />
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 max-w-2xl text-sm text-soft">
            Dashed line: {who < 10 ? who.toFixed(1) : Math.round(who)} µg, the dose from the same task in air at the WHO daily guideline of {WHO_PM25_24H} µg/m³. It is a comparison, not a safe limit.
          </p>
          {single && (
            <p className="mt-8 max-w-2xl text-lg">
              <strong>If you can only do one thing:</strong>{" "}
              {SINGLE_TEXT[single.key]} cuts the dose by {percentCut(planned.doseUg, single.dose)}%, the most of the four actions when each is tried alone (half the time indoors, a mask blocking 50%).
            </p>
          )}
        </div>
        <div className="lg:order-2 lg:self-start lg:sticky lg:top-8">
          <h3 className="mb-2 text-xl font-extrabold">Switch actions on and off</h3>
          <Toggle
            checked={actions.shift} disabled={!canShift} onChange={(shift) => set({ shift })}
            title={best && canShift ? `Move the time to ${pad(best.start)}` : "Move the time"}
            note={canShift ? "Uses the best window found above." : "The planned time is already the best choice."}
          />
          <Toggle
            checked={actions.easier} disabled={profile.effort === "light"} onChange={(easier) => set({ easier })}
            title="Lower the effort one level"
            note={profile.effort === "light" ? "Effort is already light." : "Slower work means fewer litres of air per minute."}
          />
          <Toggle
            checked={actions.indoorShare > 0} onChange={(on) => set({ indoorShare: on ? 0.25 : 0 })}
            title="Take rest breaks indoors"
            note="Indoor air is not clean air: 62% of outdoor PM2.5 gets inside on average."
          >
            <Slider label="Share of the time" value={actions.indoorShare} min={0.05} max={1} onChange={(indoorShare) => set({ indoorShare })} />
            <label className="mt-1 flex min-h-10 cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" className="size-5" checked={actions.airCleaner} onChange={(e) => set({ airCleaner: e.target.checked })} />
              Run a portable air cleaner there
            </label>
            {actions.airCleaner && (
              <Slider label="Indoor PM2.5 removed" value={actions.cleanerCut} min={AIR_CLEANER_RANGE.min} max={AIR_CLEANER_RANGE.max} onChange={(cleanerCut) => set({ cleanerCut })} />
            )}
          </Toggle>
          <Toggle
            checked={actions.mask} disabled={actions.indoorShare >= 1} onChange={(mask) => set({ mask })}
            title="Wear an N95-type respirator"
            note="Surgical and dust masks do not count. They do not seal."
          >
            <Slider label="Particles blocked" value={actions.maskCut} min={0.1} max={MASK_MAX} onChange={(maskCut) => set({ maskCut })} />
            <p className="text-sm text-soft">
              90% needs a fit test. 50% is our own cautious guess for a mask without one.
              {child && " N95s are not made in sizes for very young children."}
              {planned.maxFeelsF >= 80 && " In this heat a mask adds strain, so take more breaks."}
            </p>
          </Toggle>
        </div>
      </div>
    </section>
  );
}
