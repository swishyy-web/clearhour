"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { pad, referenceDose, type PlannedHour, type WindowResult } from "@/lib/planner";
import { fToC, type Profile } from "@/lib/science";
import { STORY, shotAt } from "@/scene/shots";
import type { makeCity } from "@/scene/city";

type City = ReturnType<typeof makeCity>;
export interface Ride { hours: PlannedHour[]; planned: WindowResult; best: WindowResult | null; profile: Profile; who: string }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
const NEUTRAL = { pm25: 25, feelsF: 80 };

/** Conditions at a fractional hour, so the sky changes smoothly between hourly values. */
function sample(hours: PlannedHour[], hour: number) {
  const at = (h: number) => hours.find((x) => x.hour === h);
  const a = at(Math.floor(hour)), b = at(Math.floor(hour) + 1) ?? a;
  if (!a || !b) return NEUTRAL;
  const k = hour % 1;
  return { pm25: a.pm25 + (b.pm25 - a.pm25) * k, feelsF: a.feelsF + (b.feelsF - a.feelsF) * k };
}

/** Dose breathed in so far, part of the way through a window. */
function doseSoFar(w: WindowResult, k: number) {
  const total = w.hours.reduce((s, h) => s + h.pm25, 0);
  const t = k * w.hours.length;
  const done = w.hours.reduce((s, h, i) => s + h.pm25 * clamp(t - i), 0);
  return total > 0 ? (w.doseUg * done) / total : 0;
}

function Chapter({ w, profile, title, note, set }: {
  w: WindowResult; profile: Profile; title: string; note: string; set: (el: HTMLDivElement | null) => void;
}) {
  return (
    <div ref={set} className="invisible absolute inset-x-0 top-[8svh] px-4 opacity-0 sm:top-[13svh] sm:px-8 lg:px-12">
      <h2 className="display text-[clamp(2.4rem,6.4vw,6rem)]">{title}</h2>
      <p className="mt-4 flex items-baseline gap-3">
        <span data-dose className="display text-[clamp(3.5rem,9vw,8rem)] tabular-nums text-sun">0</span>
        <span className="text-lg font-semibold leading-tight sm:text-2xl">µg of fine<br />particles inhaled</span>
      </p>
      <p className="mt-3 max-w-md text-lg">
        {(w.doseUg / referenceDose(profile, w.end - w.start)).toFixed(1)} times the dose in WHO-guideline air. Feels like {Math.round(fToC(w.maxFeelsF))} °C at most. {note}
      </p>
    </div>
  );
}

/** The 3D street. The hour on screen sets its light, haze and dust from that hour's data. */
export function Stage({ ride, scrub, paused, onHour, onRelease, children, dock }: {
  ride: Ride | null; scrub: number | null; paused: boolean;
  onHour: (hour: number) => void; onRelease: () => void; children: ReactNode; dock: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const plan = useRef<HTMLDivElement>(null);
  const better = useRef<HTMLDivElement>(null);
  const live = useRef({ ride, scrub, paused, onHour, onRelease, since: 0 });

  useEffect(() => {
    live.current = { ride, scrub, paused, onHour, onRelease, since: live.current.since };
  }, [ride, scrub, paused, onHour, onRelease]);
  const start = ride?.planned.start, target = ride?.best?.start;
  useEffect(() => {
    live.current.since = performance.now();
  }, [start, target]);

  useEffect(() => {
    const box = root.current!, cv = canvas.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const phone = Math.min(innerWidth, innerHeight) <= 600;
    let city: City | null = null, stopped = false, frame = 0, last = 0, quality = 1, slow = 0;
    let hour: number | null = null, told = -1, scrubY = 0, wasScrub = false;
    const air = { ...NEUTRAL };

    const size = () => city?.size(cv.clientWidth, cv.clientHeight, quality);
    const show = (el: HTMLElement | null, k: number, y: number) => {
      if (!el) return;
      el.style.opacity = k.toFixed(3);
      el.style.visibility = k < 0.02 ? "hidden" : "visible";
      el.style.transform = calm ? "" : `translateY(${y.toFixed(1)}px)`;
    };
    const count = (el: HTMLElement | null, value: number) => {
      const n = el?.querySelector("[data-dose]");
      const text = String(Math.round(value));
      if (n && n.textContent !== text) n.textContent = text;
    };

    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      const raw = (now - last) / 1000, dt = Math.min(0.05, raw);
      last = now;
      const L = live.current, vh = innerHeight, p = clamp((scrollY - box.offsetTop) / vh, 0, STORY);
      if (scrollY > box.offsetTop + box.offsetHeight) return;

      const r = L.ride;
      let want = 12;
      if (r) {
        const a = r.planned, b = r.best ?? a, len = a.end - a.start - 0.02;
        const k1 = ramp(0.95, 1.7, p), k2 = ramp(2.25, 2.95, p);
        // The page opens on the plan, then time runs to the better hour.
        want = p < 0.4 ? (now - L.since > 1500 || calm ? b.start : a.start) : p < 1.8 ? a.start + k1 * len : b.start + k2 * len;
        count(plan.current, doseSoFar(a, k1));
        count(better.current, doseSoFar(b, k2));
      }
      show(hero.current, 1 - ramp(0.2, 0.5, p), -p * 60);
      show(plan.current, ramp(0.7, 0.95, p) * (1 - ramp(1.75, 1.95, p)), (1 - ramp(0.7, 0.95, p)) * 40);
      show(better.current, ramp(2.05, 2.3, p), (1 - ramp(2.05, 2.3, p)) * 40);

      if (L.scrub !== null) {
        if (!wasScrub) scrubY = scrollY;
        if (Math.abs(scrollY - scrubY) > vh * 0.12) L.onRelease();
        want = L.scrub;
      }
      wasScrub = L.scrub !== null;
      if (hour === null || calm) hour = want;
      const top = (p < 0.4 && L.scrub === null ? 4.5 : 16) * dt;
      hour += clamp((want - hour) * (1 - Math.exp(-dt * 7)), -top, top);
      if (Math.abs(want - hour) < 0.01) hour = want;
      const whole = clamp(Math.floor(hour + 0.02), 0, 23);
      if (r && whole !== told) L.onHour((told = whole));

      if (!city) return;
      const s = r ? sample(r.hours, hour) : NEUTRAL, f = calm ? 1 : 1 - Math.exp(-dt * 4);
      air.pm25 += (s.pm25 - air.pm25) * f;
      air.feelsF += (s.feelsF - air.feelsF) * f;
      city.draw({ hour, ...air, ...shotAt(p, cv.clientWidth < cv.clientHeight) }, L.paused || calm ? 0 : dt);
      // Trade sharpness for a steady frame rate on slower graphics.
      if (raw > 1 / 36 && raw < 0.25) slow++;
      else slow = Math.max(0, slow - 0.5);
      if (slow > 45 && quality > 0.5) {
        quality *= 0.8;
        slow = 0;
        size();
      }
    }

    const watch = new ResizeObserver(size);
    watch.observe(cv);
    frame = requestAnimationFrame(tick);
    import("@/scene/city")
      .then(({ makeCity }) => {
        if (stopped) return;
        city = makeCity(cv, phone);
        size();
        cv.style.opacity = "1";
      })
      .catch(() => { /* No WebGL: the painted sky behind the canvas stays, and every number still works. */ });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      city?.dispose();
    };
  }, []);

  const best = ride?.best ?? null;
  const same = ride && (!best || best.start === ride.planned.start);
  return (
    <div ref={root} className="relative" style={{ height: `calc(${STORY * 100}svh + max(100svh, var(--stage-min)))` }}>
      <div className="stage sticky overflow-hidden text-white">
        <div className="flex h-full flex-col">
          <div className="relative min-h-0 flex-1 overflow-hidden">
            <canvas ref={canvas} className="absolute inset-0 size-full opacity-0 transition-opacity duration-700" aria-hidden />
            <div className="stage-shade pointer-events-none absolute inset-0" />
            <div className="wrap relative h-full">
            <div ref={hero}>{children}</div>
            {ride && (
              <>
                <Chapter set={(el) => { plan.current = el; }} w={ride.planned} profile={ride.profile} title={`${pad(ride.planned.start)}, the plan`} note={`${ride.who}, ${ride.planned.end - ride.planned.start} h outside.`} />
                <Chapter
                  set={(el) => { better.current = el; }} w={best ?? ride.planned} profile={ride.profile}
                  title={same ? "Nothing beats it" : `${pad(best!.start)}, same job`}
                  note={same ? "No other start you allow does better." : best!.avoidHours ? "Still not good. It is the least bad start." : "Same person, same work, different hour."}
                />
              </>
            )}
            </div>
          </div>
          {dock}
        </div>
      </div>
    </div>
  );
}
