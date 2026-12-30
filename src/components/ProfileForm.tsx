"use client";

import type { Plan } from "@/lib/planner";
import { pad } from "@/lib/planner";
import { sensitiveReasons, type AgeGroup, type Effort, type Profile } from "@/lib/science";

export const PRESETS: { name: string; profile: Profile; plan: Plan }[] = [
  {
    name: "Delivery rider",
    profile: { age: "21-30", effort: "moderate", lungCondition: false, heartCondition: false, pregnant: false, outdoorWorker: true, directSun: false },
    plan: { start: 12, duration: 4, earliest: 5, latest: 23 },
  },
  {
    name: "Building crew",
    profile: { age: "31-40", effort: "moderate", lungCondition: false, heartCondition: false, pregnant: false, outdoorWorker: true, directSun: true },
    plan: { start: 9, duration: 8, earliest: 4, latest: 22 },
  },
  {
    name: "Child with asthma",
    profile: { age: "6-10", effort: "high", lungCondition: true, heartCondition: false, pregnant: false, outdoorWorker: false, directSun: false },
    plan: { start: 11, duration: 1, earliest: 7, latest: 20 },
  },
  {
    name: "Older walker",
    profile: { age: "71-80", effort: "light", lungCondition: false, heartCondition: true, pregnant: false, outdoorWorker: false, directSun: false },
    plan: { start: 17, duration: 1, earliest: 6, latest: 21 },
  },
];

const AGES: AgeGroup[] = ["3-5", "6-10", "11-15", "16-20", "21-30", "31-40", "41-50", "51-60", "61-70", "71-80", "81+"];
const EFFORTS: { value: Effort; label: string }[] = [
  { value: "light", label: "Light: slow walk, standing work" },
  { value: "moderate", label: "Moderate: brisk walk, cycling" },
  { value: "high", label: "High: running, heavy lifting" },
];
const CHECKS: { key: "lungCondition" | "heartCondition" | "pregnant" | "outdoorWorker" | "directSun"; label: string }[] = [
  { key: "lungCondition", label: "Asthma or lung disease" },
  { key: "heartCondition", label: "Heart disease" },
  { key: "pregnant", label: "Pregnant" },
  { key: "outdoorWorker", label: "Works outdoors" },
  { key: "directSun", label: "In direct sun, no shade" },
];

function HourSelect({ label, value, from, to, onChange }: {
  label: string; value: number; from: number; to: number; onChange: (h: number) => void;
}) {
  return (
    <label className="block text-sm font-semibold">
      <span className="mb-1 block">{label}</span>
      <select className="field font-normal tabular-nums" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((h) => (
          <option key={h} value={h}>{h === 24 ? "24:00" : pad(h)}</option>
        ))}
      </select>
    </label>
  );
}

export function ProfileForm({ profile, plan, onProfile, onPlan }: {
  profile: Profile; plan: Plan; onProfile: (p: Profile) => void; onPlan: (p: Plan) => void;
}) {
  const reasons = sensitiveReasons(profile);
  return (
    <form className="panel" onSubmit={(e) => e.preventDefault()}>
      <h2 className="font-display text-xl font-bold">Who is going out?</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map((p) => {
          const selected = JSON.stringify(p.profile) === JSON.stringify(profile);
          return (
            <button
              key={p.name}
              type="button"
              aria-pressed={selected}
              onClick={() => { onProfile(p.profile); onPlan(p.plan); }}
              className={`min-h-10 cursor-pointer rounded-lg border px-3 text-sm font-semibold transition-colors ${selected ? "border-deep bg-deep text-white" : "border-line hover:border-brand"}`}
            >
              {p.name}
            </button>
          );
        })}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-[7rem_1fr] lg:grid-cols-1">
        <label className="block text-sm font-semibold">
          <span className="mb-1 block">Age</span>
          <select className="field font-normal" value={profile.age} onChange={(e) => onProfile({ ...profile, age: e.target.value as AgeGroup })}>
            {AGES.map((a) => <option key={a} value={a}>{a.replace("-", " to ")}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          <span className="mb-1 block">Effort</span>
          <select className="field font-normal" value={profile.effort} onChange={(e) => onProfile({ ...profile, effort: e.target.value as Effort })}>
            {EFFORTS.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
          </select>
        </label>
      </div>

      <fieldset className="mt-4">
        <legend className="text-sm font-semibold">Tick all that apply</legend>
        <div className="mt-1 grid sm:grid-cols-2 lg:grid-cols-1">
          {CHECKS.map(({ key, label }) => (
            <label key={key} className="flex min-h-10 cursor-pointer items-center gap-3">
              <input type="checkbox" className="size-5" checked={profile[key]} onChange={(e) => onProfile({ ...profile, [key]: e.target.checked })} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-3 text-sm text-soft" aria-live="polite">
        {reasons.length > 0
          ? `Stricter limits apply. AirNow lists ${reasons.join(", ")} as sensitive to particle pollution.`
          : "General limits apply. None of these choices is on AirNow’s list of sensitive groups."}
      </p>

      <h2 className="mt-6 border-t border-line pt-5 font-display text-xl font-bold">What is the plan?</h2>
      <div className="mt-3 grid grid-cols-2 gap-4">
        <HourSelect label="Planned start" value={plan.start} from={0} to={24 - plan.duration} onChange={(start) => onPlan({ ...plan, start })} />
        <label className="block text-sm font-semibold">
          <span className="mb-1 block">Hours outside</span>
          <select
            className="field font-normal"
            value={plan.duration}
            onChange={(e) => {
              const duration = Number(e.target.value);
              onPlan({ ...plan, duration, start: Math.min(plan.start, 24 - duration) });
            }}
          >
            {Array.from({ length: 10 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <HourSelect label="Could start from" value={plan.earliest} from={0} to={23} onChange={(earliest) => onPlan({ ...plan, earliest })} />
        <HourSelect label="Must finish by" value={plan.latest} from={1} to={24} onChange={(latest) => onPlan({ ...plan, latest })} />
      </div>
    </form>
  );
}
