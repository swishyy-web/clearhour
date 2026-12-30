"use client";

import { useEffect, useMemo, useState } from "react";
import { CloudOff, LoaderCircle, RotateCw } from "lucide-react";
import { CitySearch } from "./CitySearch";
import { DayRibbon } from "./DayRibbon";
import { EvidenceDrawer } from "./EvidenceDrawer";
import { PRESETS, ProfileForm } from "./ProfileForm";
import { ShiftCard } from "./ShiftCard";
import { Simulator } from "./Simulator";
import { VerdictBadge } from "./VerdictBadge";
import {
  REPLAY_MIN, RIYADH, loadConditions, savedSample, type Conditions, type Place,
} from "@/lib/openmeteo";
import {
  DEFAULT_ACTIONS, bestWindow, dayHours, evaluateWindow, pad, percentCut,
  referenceDose, sensorFactor, type Actions, type Plan, type WindowResult,
} from "@/lib/planner";
import { fToC, type Profile } from "@/lib/science";

type Result = { key: string; data?: Conditions; error?: string };
type DayChoice = "today" | "tomorrow" | "replay";

const REPLAY_START = "2026-07-20";
const CAIRO: Place = {
  name: "Cairo", region: "Cairo", country: "Egypt", countryCode: "EG",
  latitude: 30.06263, longitude: 31.24967,
};
const EXAMPLES: { label: string; place: Place; date: string }[] = [
  { label: "Riyadh: heat and dust", place: RIYADH, date: "2026-07-20" },
  { label: "Cairo: a clean window exists", place: CAIRO, date: "2026-10-15" },
  { label: "Cairo: heat against dirty air", place: CAIRO, date: "2026-06-20" },
];
const celsius = (f: number) => `${Math.round(fToC(f))} °C`;

const count = (n: number) => `${n} hour${n === 1 ? "" : "s"}`;

function niceDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(`${date}T00:00Z`));
}

/** One sentence answer, honest about the cases where nothing is good. */
function describe(planned: WindowResult, best: WindowResult | null, passed: boolean) {
  if (!best) {
    return {
      title: "No start time fits those limits",
      detail: "Allow an earlier start or a later finish, choose fewer hours, or switch to tomorrow.",
    };
  }
  const cut = percentCut(planned.doseUg, best.doseUg);
  const heat = `It feels like ${celsius(best.maxFeelsF)} at most, against ${celsius(planned.maxFeelsF)} in your plan.`;
  if (best.start === planned.start) {
    return best.avoidHours > 0
      ? { title: "There is no good time on this day", detail: `${pad(best.start)} is the least bad start, but it still includes hours to avoid. Postpone, shorten the task or add protection below.` }
      : { title: `${pad(best.start)} is already your best start`, detail: "No other allowed time gives safer hours or a lower dose." };
  }
  const fewerAvoid = planned.avoidHours - best.avoidHours;
  const fewerCare = planned.careHours - best.careHours;
  const gain = fewerAvoid > 0 ? `${fewerAvoid} fewer Avoid hour${fewerAvoid === 1 ? "" : "s"}` : `${fewerCare} fewer Take care hour${fewerCare === 1 ? "" : "s"}`;
  const dose =
    cut > 0
      ? `You would breathe in ${cut}% less PM2.5.`
      : cut < 0
        ? `It has ${gain}. The trade-off: you would breathe in ${-cut}% more PM2.5.`
        : `It has ${gain}, for about the same PM2.5 dose.`;
  const lead = best.avoidHours > 0
    ? `No good time on this day. ${pad(best.start)} is the least bad`
    : `Go at ${pad(best.start)}, not ${pad(planned.start)}`;
  return { title: lead, detail: `${dose} ${heat}${passed ? " Your planned start has already passed." : ""}` };
}

/** Short safety steps for the recommended window, each tied to a source in the drawer. */
function careSteps(w: WindowResult, profile: Profile): string[] {
  const steps: string[] = [];
  if (w.maxFeelsF >= 80) steps.push("Drink a cup of water every 15 to 20 minutes, before you feel thirsty (NIOSH).");
  if (w.maxFeelsF >= 90) steps.push("Rest 15 minutes in shade or cool air at least every 2 hours (OSHA proposed rule).");
  if (profile.lungCondition) steps.push("Follow your asthma or lung action plan and keep quick-relief medicine with you (AirNow).");
  if (profile.heartCondition) steps.push("A racing heart, short breath or unusual tiredness: stop and contact a doctor (AirNow).");
  return steps;
}

export function ClearHour() {
  const [place, setPlace] = useState<Place>(RIYADH);
  const [day, setDay] = useState<DayChoice | null>(null);
  const [replayDate, setReplayDate] = useState(REPLAY_START);
  // The weather archive runs a few days behind, so replay stops a week ago.
  const [maxReplay] = useState(() => new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10));
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [profile, setProfile] = useState<Profile>(PRESETS[0].profile);
  const [plan, setPlan] = useState<Plan>(PRESETS[0].plan);
  const [actions, setActions] = useState<Actions>(DEFAULT_ACTIONS);
  const [sensor, setSensor] = useState("");

  const replay = day === "replay" ? replayDate : null;
  const key = `${place.latitude},${place.longitude},${replay ?? "live"},${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    loadConditions(place, replay, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        const known = e instanceof Error && e.message.startsWith("The");
        setResult({ key, error: known ? e.message : "Live data did not load. Check your connection." });
      });
    return () => controller.abort();
  }, [place, replay, key]);

  const loading = result?.key !== key;
  const error = !loading ? result?.error : undefined;
  const conditions = result?.data;

  const view = useMemo(() => {
    if (!conditions) return null;
    const dates = [...new Set(conditions.hours.map((h) => h.time.slice(0, 10)))];
    const nowIso = conditions.nowIso;
    const today = nowIso?.slice(0, 10) ?? dates[0];
    const nextHour = nowIso ? Number(nowIso.slice(11, 13)) + 1 : 0;
    // Until the visitor chooses, open tomorrow once today's plan has started.
    const wantsTomorrow = nowIso !== null && (day === "tomorrow" || (day === null && plan.start < nextHour));
    const date = wantsTomorrow ? dates[dates.length - 1] : today;
    const now = nowIso ? conditions.hours.find((h) => h.time === nowIso) : undefined;
    const reading = sensor.trim() === "" ? null : Number(sensor);
    const factor = sensorFactor(reading, now?.pm25);
    const hours = dayHours(conditions, date, profile, factor);
    const notBefore = nowIso && date === today ? nextHour : 0;
    return {
      date, today, now, hours, notBefore, factor, wantsTomorrow,
      planned: evaluateWindow(hours, plan.start, plan.duration, profile),
      best: bestWindow(hours, plan, profile, notBefore),
    };
  }, [conditions, day, plan, profile, sensor]);

  const answer = view?.planned
    ? describe(view.planned, view.best, plan.start < view.notBefore)
    : null;
  const steps = view?.planned ? careSteps(view.best ?? view.planned, profile) : [];
  const activeDay: DayChoice = day ?? (view?.wantsTomorrow ? "tomorrow" : "today");
  function choosePlace(p: Place) {
    setPlace(p);
    setSensor("");
  }

  return (
    <>
      <header className="bg-deep text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <h1 className="font-display text-2xl font-extrabold">ClearHour</h1>
          <EvidenceDrawer />
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        <p className="max-w-3xl text-lg">
          Weather apps tell you today is bad. ClearHour finds the hour when heat and dirty air will cost your body the least.
        </p>

        <section className="panel grid gap-4 md:grid-cols-[1fr_auto_auto] md:items-end" aria-label="Place and day">
          <CitySearch place={place} onSelect={choosePlace} />
          <div>
            <span className="mb-1 block text-sm font-semibold" id="day-label">Day</span>
            <div className="flex rounded-lg border border-line p-0.5" role="group" aria-labelledby="day-label">
              {([["today", "Today"], ["tomorrow", "Tomorrow"], ["replay", "Past day"]] as const).map(([value, label]) => (
                <button
                  key={value} type="button" aria-pressed={activeDay === value} onClick={() => setDay(value)}
                  className={`min-h-10 flex-1 cursor-pointer whitespace-nowrap rounded-md px-3 font-semibold ${activeDay === value ? "bg-deep text-white" : "hover:bg-page"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {day === "replay" ? (
            <label className="block text-sm font-semibold">
              <span className="mb-1 block">Date to replay</span>
              <input
                type="date" className="field font-normal" value={replayDate} min={REPLAY_MIN} max={maxReplay}
                onChange={(e) => { if (e.target.value >= REPLAY_MIN && e.target.value <= maxReplay) setReplayDate(e.target.value); }}
              />
            </label>
          ) : (
            <label className="block text-sm font-semibold md:w-52">
              <span className="mb-1 block">Local PM2.5 sensor (optional)</span>
              <input type="number" inputMode="decimal" min="1" max="999" className="field font-normal" placeholder="Reading now, µg/m³" value={sensor} onChange={(e) => setSensor(e.target.value)} />
            </label>
          )}
        </section>

        {day === "replay" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Real days to try:</span>
            {EXAMPLES.map((e) => (
              <button
                key={e.label} type="button" aria-pressed={place.latitude === e.place.latitude && replayDate === e.date}
                onClick={() => { choosePlace(e.place); setReplayDate(e.date); }}
                className="min-h-10 cursor-pointer rounded-lg border border-line bg-white px-3 text-sm font-semibold hover:border-brand aria-pressed:border-brand aria-pressed:bg-go-tint"
              >
                {e.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <section className="panel flex flex-wrap items-center gap-4" role="alert">
            <CloudOff className="size-7 text-avoid" aria-hidden />
            <p className="min-w-60 flex-1 font-semibold">{error}</p>
            <button type="button" onClick={() => setAttempt((a) => a + 1)} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-brand px-4 font-semibold text-white">
              <RotateCw className="size-5" aria-hidden /> Try again
            </button>
            <button
              type="button" onClick={() => { setSensor(""); setResult({ key, data: savedSample() }); }}
              className="min-h-11 cursor-pointer rounded-lg border border-line px-4 font-semibold"
            >
              Use a saved real day
            </button>
          </section>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <div className="order-2 lg:order-1">
            <ProfileForm profile={profile} plan={plan} onProfile={setProfile} onPlan={setPlan} />
          </div>
          <section className="panel order-1 min-h-[32rem] lg:order-2" aria-label="Best time" aria-busy={loading}>
            {view && conditions && !error ? (
              <div className={loading ? "opacity-50 transition-opacity" : "transition-opacity"}>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-soft">
                  <span className="font-semibold text-ink">{conditions.place.name}, {niceDate(view.date)}</span>
                  <span>
                    {conditions.mode === "live" ? "Live forecast" : conditions.mode === "replay" ? "Replay of a past day" : "Saved real data, not live"}
                    {view.factor !== 1 && ", adjusted to your sensor"}
                  </span>
                  {loading && <LoaderCircle className="size-5 animate-spin text-brand" aria-label="Loading" />}
                </p>
                {answer && view.planned ? (
                  <>
                    <h2 className="mt-2 max-w-3xl font-display text-3xl font-extrabold leading-tight sm:text-5xl" aria-live="polite">{answer.title}</h2>
                    <p className="mt-2 max-w-2xl text-lg">{answer.detail}</p>
                    <dl className="my-5 grid gap-px overflow-hidden rounded-xl bg-line sm:grid-cols-2">
                      {([["Your plan", view.planned], [view.best?.avoidHours ? "Least bad time" : "Best time", view.best]] as const).map(([label, w]) => w && (
                        <div key={label} className="bg-page p-4">
                          <dt className="flex flex-wrap items-center gap-2 font-semibold">{label}, {pad(w.start)} to {w.end === 24 ? "24:00" : pad(w.end)} <VerdictBadge verdict={w.verdict} /></dt>
                          <dd className="mt-2 text-sm tabular-nums">
                            <strong className="text-lg">{Math.round(w.doseUg)} µg</strong> PM2.5 breathed in, {(w.doseUg / referenceDose(profile, plan.duration)).toFixed(1)} times the dose in WHO-guideline air
                          </dd>
                          <dd className="text-sm tabular-nums">{count(w.avoidHours)} to avoid, {count(w.careHours)} to take care</dd>
                        </div>
                      ))}
                    </dl>
                    <DayRibbon hours={view.hours} planned={view.planned} best={view.best} notBefore={view.notBefore}
                      onPickStart={(h) => setPlan({ ...plan, start: Math.min(h, 24 - plan.duration) })} />
                    {steps.length > 0 && (
                      <div className="mt-5 border-t border-line pt-4">
                        <h3 className="font-semibold">If you go at {pad((view.best ?? view.planned).start)}</h3>
                        <ul className="mt-1 list-disc space-y-1 pl-5">
                          {steps.map((s) => <li key={s}>{s}</li>)}
                        </ul>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="mt-4 text-lg">Some hours of this day have no data. Try another start time, day or city.</p>
                )}
              </div>
            ) : (
              <div className="grid min-h-96 place-items-center text-center text-soft">
                {error ? <p>The result will appear here once data loads.</p> : (
                  <p className="flex items-center gap-3"><LoaderCircle className="size-6 animate-spin text-brand" aria-hidden /> Loading live air and weather</p>
                )}
              </div>
            )}
          </section>
        </div>

        {view?.planned && !error && (
          <>
            <Simulator planned={view.planned} best={view.best} profile={profile} actions={actions} onActions={setActions} />
            {view.best && conditions && (
              <ShiftCard input={{ city: conditions.place.name, date: view.date, planned: view.planned, best: view.best, hours: view.hours, earliest: plan.earliest, latest: plan.latest }} />
            )}
          </>
        )}
      </main>

      <footer className="mx-auto max-w-7xl space-y-2 px-4 pb-10 pt-2 text-sm text-soft sm:px-6">
        <p>
          Educational tool, not medical advice. Weather and air data by <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a> (CC BY 4.0), air quality from the <a className="underline" href="https://atmosphere.copernicus.eu/" target="_blank" rel="noreferrer">Copernicus Atmosphere Monitoring Service</a> (CAMS ENSEMBLE and global forecasts).
        </p>
        <p>Made for HackTheCure 2026, Environmental Development track. The code was written with Claude Opus 5.6, an AI assistant. Nothing you enter leaves your browser except the city search and its coordinates.</p>
      </footer>
    </>
  );
}
