"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, CloudOff, RotateCw, SlidersHorizontal } from "lucide-react";
import { CitySearch } from "./CitySearch";
import { HourDock } from "./HourDock";
import { DayRibbon } from "./DayRibbon";
import { EvidenceDrawer } from "./EvidenceDrawer";
import { PRESETS, ProfileForm } from "./ProfileForm";
import { ShiftCard } from "./ShiftCard";
import { Simulator } from "./Simulator";
import { Stage, type Ride } from "./Stage";
import { VerdictBadge } from "./VerdictBadge";
import {
  REPLAY_MIN, RIYADH, loadConditions, savedSample, type Conditions, type Place,
} from "@/lib/openmeteo";
import {
  DEFAULT_ACTIONS, bestWindow, dayHours, evaluateWindow, pad, percentCut,
  sensorFactor, type Actions, type Plan, type WindowResult,
} from "@/lib/planner";
import { fToC, type Profile } from "@/lib/science";

type Result = { key: string; data?: Conditions; error?: string };
type DayChoice = "today" | "tomorrow" | "replay";

const REPLAY_START = "2026-07-20";
const CAIRO: Place = {
  name: "Cairo", region: "Cairo", country: "Egypt", countryCode: "EG",
  latitude: 30.06263, longitude: 31.24967,
};
const EXAMPLES: { label: string; note: string; place: Place; date: string }[] = [
  { label: "20 Jul 2026", note: "heat and dust", place: RIYADH, date: "2026-07-20" },
  { label: "15 Oct 2026", note: "a clean window", place: CAIRO, date: "2026-10-15" },
  { label: "20 Jun 2026", note: "heat or dirty air?", place: CAIRO, date: "2026-06-20" },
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
  const [hour, setHour] = useState(12);
  const [scrub, setScrub] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const settings = useRef<HTMLDialogElement>(null);
  const release = useCallback(() => setScrub(null), []);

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

  const who = PRESETS.find((p) => JSON.stringify(p.profile) === JSON.stringify(profile));
  const example = day === "replay" ? EXAMPLES.findIndex((e) => e.place.latitude === place.latitude && e.date === replayDate) : -1;
  const ride: Ride | null = useMemo(
    () => view?.planned && !error ? { hours: view.hours, planned: view.planned, best: view.best, profile, who: who?.name ?? "Your profile" } : null,
    [view, error, profile, who],
  );
  const openSettings = () => settings.current?.showModal();

  function pickPerson(name: string) {
    const p = PRESETS.find((x) => x.name === name);
    if (!p) return openSettings();
    setScrub(null);
    setProfile(p.profile);
    setPlan(p.plan);
  }
  function pickDay(value: string) {
    setScrub(null);
    if (value === "today" || value === "tomorrow") return setDay(value);
    setDay("replay");
    if (value === "replay") return openSettings();
    const e = EXAMPLES[Number(value)];
    choosePlace(e.place);
    setReplayDate(e.date);
  }
  function moveStart(h: number) {
    setScrub(null);
    setPlan({ ...plan, start: Math.min(h, 24 - plan.duration) });
  }

  return (
    <>
      <Stage
        ride={ride} scrub={scrub} paused={paused} onHour={setHour} onRelease={release}
        dock={ride && (
          <HourDock
            hours={ride.hours} planned={ride.planned} best={ride.best} hour={scrub ?? hour} paused={paused}
            onPause={() => setPaused(!paused)} onScrub={setScrub} onStart={moveStart}
          />
        )}
      >
        <header className="flex items-center justify-between gap-4 py-4 sm:py-6">
          <p className="display text-2xl">ClearHour</p>
          <EvidenceDrawer />
        </header>

        <p className="mt-1 flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1 text-lg sm:mt-[3svh] sm:text-xl">
          <select aria-label="Who is going out" className="word" value={who?.name ?? "custom"} onChange={(e) => pickPerson(e.target.value)}>
            {PRESETS.map((p) => <option key={p.name}>{p.name}</option>)}
            <option value="custom">Someone else</option>
          </select>
          <span>in</span>
          <button type="button" className="word" onClick={openSettings} aria-label={`City: ${place.name}. Change`}>{place.name}</button>
          <span>on</span>
          <select aria-label="Day" className="word" value={example >= 0 ? example : activeDay} onChange={(e) => pickDay(e.target.value)}>
            <option value="today">today</option>
            <option value="tomorrow">tomorrow</option>
            {EXAMPLES.map((e, i) => (
              <optgroup key={e.label} label={`${e.place.name}: ${e.note}`}><option value={i}>{e.label}</option></optgroup>
            ))}
            <option value="replay">{day === "replay" && example < 0 ? niceDate(replayDate) : "another past day"}</option>
          </select>
          <span>from</span>
          <select aria-label="Planned start" className="word tabular-nums" value={plan.start} onChange={(e) => moveStart(Number(e.target.value))}>
            {Array.from({ length: 25 - plan.duration }, (_, h) => <option key={h} value={h}>{pad(h)}</option>)}
          </select>
          <span>for {count(plan.duration)}</span>
          <button type="button" onClick={openSettings} className="ml-1 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-white/40 px-4 text-base font-semibold hover:bg-white/10">
            <SlidersHorizontal className="size-4" aria-hidden /> Details
          </button>
        </p>

        <div aria-busy={loading} className={`mt-4 max-w-5xl transition-opacity sm:mt-[4svh] ${loading && view ? "opacity-60" : ""}`}>
          {error ? (
            <div role="alert">
              <h1 className="display text-[clamp(2.2rem,6vw,5rem)]">No data right now</h1>
              <p className="mt-4 flex max-w-xl items-start gap-3 text-lg"><CloudOff className="mt-1 size-5 shrink-0" aria-hidden /> {error}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button type="button" onClick={() => setAttempt((n) => n + 1)} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-sun px-5 font-bold text-ink">
                  <RotateCw className="size-5" aria-hidden /> Try again
                </button>
                <button type="button" onClick={() => { setSensor(""); setResult({ key, data: savedSample() }); }} className="min-h-11 cursor-pointer rounded-full border border-white/50 px-5 font-semibold hover:bg-white/10">
                  Use a saved real day
                </button>
              </div>
            </div>
          ) : view && conditions ? (
            answer && view.planned ? (
              <>
                <h1 className={`display ${answer.title.length > 26 ? "text-[clamp(2.1rem,min(5.4vw,7svh),5.4rem)] lg:max-w-[50vw]" : "text-[clamp(2.3rem,min(7.2vw,12svh),7.2rem)]"}`} aria-live="polite">{answer.title}</h1>
                <p className="mt-4 max-w-xl text-base sm:text-xl">{answer.detail}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 sm:mt-6">
                <button
                  type="button" onClick={() => { release(); scrollTo({ top: innerHeight * 1.05, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-sun px-5 font-bold text-ink hover:bg-white"
                >
                  Ride through both <ArrowDown className="size-5" aria-hidden />
                </button>
                <p className="text-sm text-white/85">
                  {conditions.place.name}, {niceDate(view.date)}. {conditions.mode === "live" ? "Live forecast" : conditions.mode === "replay" ? "Replay of a past day" : "Saved real data, not live"}
                  {view.factor !== 1 && ", adjusted to your sensor"}.
                </p>
                </div>
              </>
            ) : <h1 className="display text-4xl sm:text-6xl">Some hours of this day have no data. Try another start or day.</h1>
          ) : (
            <h1 className="display text-[clamp(2.3rem,7.2vw,7.2rem)]">Finding your clear hour</h1>
          )}
        </div>
      </Stage>

      {ride && view && conditions && (
        <main>
          <Simulator planned={ride.planned} best={ride.best} profile={profile} actions={actions} onActions={setActions} />

          <section className="py-16 sm:py-28" aria-labelledby="day-title">
            <div className="wrap">
              <h2 id="day-title" className="display max-w-5xl text-[clamp(2.4rem,6vw,5.5rem)]">One day, 24 different risks</h2>
              <div className="mt-10 grid gap-12 xl:grid-cols-[minmax(0,1fr)_22rem] xl:gap-20">
                <DayRibbon hours={ride.hours} planned={ride.planned} best={ride.best} notBefore={view.notBefore} onPickStart={moveStart} />
                <div>
                  {([["Your plan", ride.planned], [ride.best?.avoidHours ? "Least bad time" : "Best time", ride.best]] as const).map(([label, w]) => w && (
                    <div key={label} className="border-t-2 border-ink py-4">
                      <h3 className="flex flex-wrap items-center gap-2 font-bold">{label}, {pad(w.start)} to {w.end === 24 ? "24:00" : pad(w.end)} <VerdictBadge verdict={w.verdict} /></h3>
                      <p className="mt-1 tabular-nums">{Math.round(w.doseUg)} µg PM2.5 breathed in. {count(w.avoidHours)} to avoid, {count(w.careHours)} to take care.</p>
                    </div>
                  ))}
                  {steps.length > 0 && (
                    <div className="border-t-2 border-ink py-4">
                      <h3 className="font-bold">If you go at {pad((ride.best ?? ride.planned).start)}</h3>
                      <ul className="mt-2 list-disc space-y-2 pl-5">{steps.map((s) => <li key={s}>{s}</li>)}</ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {ride.best && (
            <ShiftCard input={{ city: conditions.place.name, date: view.date, planned: ride.planned, best: ride.best, hours: ride.hours, earliest: plan.earliest, latest: plan.latest }} />
          )}
        </main>
      )}

      <footer className="bg-night py-12 text-white">
        <div className="wrap space-y-3 text-sm text-white/85">
          <p className="display text-3xl text-white">ClearHour</p>
          <p className="max-w-3xl">
            Educational tool, not medical advice. The street is an illustration: its haze and dust follow each hour’s PM2.5 on a log scale. Weather and air data by <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a> (CC BY 4.0), air quality from the <a className="underline" href="https://atmosphere.copernicus.eu/" target="_blank" rel="noreferrer">Copernicus Atmosphere Monitoring Service</a> (CAMS ENSEMBLE and global forecasts).
          </p>
          <p className="max-w-3xl">Made for HackTheCure 2026, Environmental Development track. The code was written with Claude Opus 5.6, an AI assistant. Nothing you enter leaves your browser except the city search and its coordinates.</p>
        </div>
      </footer>

      <dialog
        ref={settings} aria-labelledby="settings-title" onClick={(e) => { if (e.target === settings.current) settings.current?.close(); }}
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-md overflow-y-auto bg-white text-ink"
      >
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white px-5 py-3">
          <h2 id="settings-title" className="text-2xl font-extrabold">Your details</h2>
          <button type="button" onClick={() => settings.current?.close()} className="min-h-11 cursor-pointer rounded-full bg-brand px-5 font-semibold text-white">Done</button>
        </div>
        <div className="space-y-5 px-5 py-6">
          <CitySearch place={place} onSelect={choosePlace} />
          <div>
            <span className="mb-1 block text-sm font-semibold" id="day-label">Day</span>
            <div className="flex rounded-lg border border-line p-0.5" role="group" aria-labelledby="day-label">
              {([["today", "Today"], ["tomorrow", "Tomorrow"], ["replay", "Past day"]] as const).map(([value, label]) => (
                <button
                  key={value} type="button" aria-pressed={activeDay === value} onClick={() => setDay(value)}
                  className={`min-h-10 flex-1 cursor-pointer whitespace-nowrap rounded-md px-3 font-semibold ${activeDay === value ? "bg-brand text-white" : "hover:bg-page"}`}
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
            <label className="block text-sm font-semibold">
              <span className="mb-1 block">Local PM2.5 sensor (optional)</span>
              <input type="number" inputMode="decimal" min="1" max="999" className="field font-normal" placeholder="Reading now, µg/m³" value={sensor} onChange={(e) => setSensor(e.target.value)} />
            </label>
          )}
          <div className="border-t border-line pt-5">
            <ProfileForm profile={profile} plan={plan} onProfile={setProfile} onPlan={setPlan} />
          </div>
        </div>
      </dialog>
    </>
  );
}
