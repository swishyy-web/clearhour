"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { pad, referenceDose, type PlannedHour, type WindowResult } from "@/lib/planner";
import { fToC, type Profile } from "@/lib/science";
import { startGlide, stepGlide } from "@/lib/glide";
import { STORY, insideAt, shotAt } from "@/scene/shots";
import type { makeWorld } from "@/scene/world";

type World = ReturnType<typeof makeWorld>;
export interface Ride { hours: PlannedHour[]; planned: WindowResult; best: WindowResult | null; profile: Profile; who: string;
  /** Hours from solar noon to sunset. */
  half: number;
  /** The simulator's result: its dose and the hour it starts. */
  after: { dose: number; start: number } }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ramp = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
const NEUTRAL = { pm25: 25 };

/** Conditions at a fractional hour, so the sky changes smoothly between hourly values. */
function sample(hours: PlannedHour[], hour: number) {
  const at = (h: number) => hours.find((x) => x.hour === h);
  const a = at(Math.floor(hour)), b = at(Math.floor(hour) + 1) ?? a;
  if (!a || !b) return NEUTRAL;
  const k = hour % 1;
  return { pm25: a.pm25 + (b.pm25 - a.pm25) * k };
}

/** Dose breathed in so far, part of the way through a window. */
function doseSoFar(w: WindowResult, k: number) {
  const total = w.hours.reduce((s, h) => s + h.pm25, 0);
  const t = k * w.hours.length;
  const done = w.hours.reduce((s, h, i) => s + h.pm25 * clamp(t - i), 0);
  return total > 0 ? (w.doseUg * done) / total : 0;
}

/** Sand level in the lungs. It is proportional to the dose, and your plan fills at most three quarters. */
function levelOf(dose: number, r: Ride) {
  return clamp((0.75 * dose) / Math.max(r.planned.doseUg, 8 * referenceDose(r.profile, r.planned.end - r.planned.start)), 0, 0.97);
}

function Chapter({ w, profile, title, note, set }: {
  w: WindowResult; profile: Profile; title: string; note: string; set: (el: HTMLDivElement | null) => void;
}) {
  return (
    <div ref={set} className="invisible absolute inset-x-0 top-[9svh] px-4 opacity-0 sm:top-[12svh] sm:px-8 lg:px-12">
      <h2 className="display text-[clamp(1.9rem,4vw,3.6rem)]">{title}</h2>
      <p data-dose className="clock mt-6 text-[clamp(5rem,min(14vw,24svh),13rem)] tabular-nums text-sun">0</p>
      <p className="display mt-6 text-2xl sm:text-3xl">µg of fine particles inhaled</p>
      <p className="mt-3 max-w-md text-lg">
        {(w.doseUg / referenceDose(profile, w.end - w.start)).toFixed(1)} times the dose in WHO-guideline air. Feels like {Math.round(fToC(w.maxFeelsF))} °C at most. {note}
      </p>
    </div>
  );
}

/** One unbroken shot behind the whole page. The hour sets its light, PM2.5 its dust wall and the dose the sand in the lungs. */
export function Stage({ ride, scrub, motion, onHour, onRelease, children, dock, after }: {
  ride: Ride | null; scrub: number | null; motion: boolean;
  onHour: (hour: number) => void; onRelease: () => void; children: ReactNode; dock: ReactNode; after: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const plan = useRef<HTMLDivElement>(null);
  const better = useRef<HTMLDivElement>(null);
  const live = useRef({ ride, scrub, motion, onHour, onRelease, since: 0 });

  useEffect(() => {
    live.current = { ride, scrub, motion, onHour, onRelease, since: live.current.since };
  }, [ride, scrub, motion, onHour, onRelease]);
  useEffect(() => {
    document.documentElement.dataset.motion = motion ? "on" : "off";
    if (motion) return startGlide();
  }, [motion]);
  const start = ride?.planned.start, target = ride?.best?.start;
  useEffect(() => {
    live.current.since = performance.now();
  }, [start, target]);

  useEffect(() => {
    const box = root.current!, cv = canvas.current!;
    let calm = !live.current.motion;
    const phone = Math.min(innerWidth, innerHeight) <= 600;
    let world: World | null = null, stopped = false, frame = 0, last = 0, quality = 1, slow = 0;
    let hour: number | null = null, fill = 0.4, told = -1, scrubY = 0, wasScrub = false;
    // The camera trails the scroll a little, drifts with the pointer and settles in when the page opens.
    let cam: number | null = null, opened = 0, px = 0, py = 0, sx = 0, sy = 0;
    const point = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      px = e.clientX / innerWidth - 0.5;
      py = e.clientY / innerHeight - 0.5;
    };
    addEventListener("pointermove", point, { passive: true });
    const air = { ...NEUTRAL };

    const size = () => world?.size(cv.clientWidth, cv.clientHeight, quality);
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
      stepGlide(now);
      const L = live.current, vh = innerHeight, p = clamp((scrollY - box.offsetTop) / vh, 0, STORY + 0.9);
      calm = !L.motion;
      const night = box.querySelector("[data-night]")?.getBoundingClientRect().top;
      const end = night === undefined ? 0 : ramp(0.9, 0.2, night / vh);

      const r = L.ride;
      let want = 12, level = 0.4;
      if (r) {
        const a = r.planned, b = r.best ?? a, len = a.end - a.start - 0.02;
        const k1 = ramp(0.95, 1.8, p), k2 = ramp(2.3, 3.0, p);
        // The page opens on the plan, then time runs to the better hour and the lungs empty.
        if (p < 0.55) {
          const w = now - L.since > 1500 || calm ? b : a;
          want = w.start;
          level = levelOf(w.doseUg, r);
        } else if (p < 2.05) {
          want = a.start + k1 * len;
          level = levelOf(doseSoFar(a, k1), r);
        } else if (p < STORY + 0.25) {
          want = b.start + k2 * len;
          level = levelOf(doseSoFar(b, k2), r);
        } else {
          want = end > 0.3 ? 21 : r.after.start;
          level = levelOf(r.after.dose, r);
        }
        count(plan.current, doseSoFar(a, k1));
        count(better.current, doseSoFar(b, k2));
      }
      show(hero.current, 1 - ramp(0.2, 0.5, p), -p * 60);
      show(plan.current, ramp(0.7, 0.95, p) * (1 - ramp(1.95, 2.1, p)), (1 - ramp(0.7, 0.95, p)) * 40);
      show(better.current, ramp(2.2, 2.4, p), (1 - ramp(2.2, 2.4, p)) * 40);

      if (L.scrub !== null) {
        if (!wasScrub) scrubY = scrollY;
        if (Math.abs(scrollY - scrubY) > vh * 0.12) L.onRelease();
        want = L.scrub;
        if (r) level = levelOf(r.planned.doseUg, r);
      }
      wasScrub = L.scrub !== null;
      if (hour === null || calm) hour = want;
      const top = (p < 0.4 && L.scrub === null ? 4.5 : 16) * dt;
      hour += clamp((want - hour) * (1 - Math.exp(-dt * 7)), -top, top);
      if (Math.abs(want - hour) < 0.01) hour = want;
      const whole = clamp(Math.floor(hour + 0.02), 0, 23);
      if (r && whole !== told) L.onHour((told = whole));

      if (!world) return;
      const s = r ? sample(r.hours, hour) : NEUTRAL, f = calm ? 1 : 1 - Math.exp(-dt * 4);
      air.pm25 += (s.pm25 - air.pm25) * f;
      fill += (level - fill) * (calm ? 1 : 1 - Math.exp(-dt * 2.4));
      cam = cam === null || calm ? p + end : cam + (p + end - cam) * (1 - Math.exp(-dt * 8));
      opened += dt;
      const tall = cv.clientWidth < cv.clientHeight, shot = shotAt(cam, tall), inside = insideAt(cam);
      const settle = calm ? 0 : (1 - clamp(opened / 3.2)) ** 3 * (1 - clamp(cam * 3)), drift = 1 - Math.exp(-dt * 3);
      sx += (px - sx) * drift;
      sy += (py - sy) * drift;
      const sway = 1 - 0.93 * ramp(0.4, 0.86, cam) * (1 - ramp(2.1, 2.4, cam));
      shot.pos = [shot.pos[0] + sx * 1.3 * sway - settle * 5, shot.pos[1] - sy * 0.6 * sway + settle * 5, shot.pos[2] + settle * 13];
      world.draw({
        hour, half: r?.half ?? 6, pm25: air.pm25, fill, ...shot, inside, depth: ramp(0.85, 2.1, cam),
        shade: 1 - ramp(STORY + 0.1, STORY + 0.7, p), tall,
      }, calm ? 0 : dt);
      // Trade sharpness for a steady frame rate on slower graphics.
      if (raw > 1 / 36 && raw < 0.25) slow++;
      else slow = Math.max(0, slow - 0.5);
      if (slow > 30 && quality > 0.4) {
        quality *= 0.78;
        slow = 0;
        size();
      }
    }

    const watch = new ResizeObserver(size);
    watch.observe(cv);
    frame = requestAnimationFrame(tick);
    import("@/scene/world")
      .then(({ makeWorld }) => {
        if (stopped) return;
        world = makeWorld(cv, phone);
        size();
        cv.style.opacity = "1";
      })
      .catch(() => { /* No WebGL: the painted sky behind the canvas stays, and every number still works. */ });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      removeEventListener("pointermove", point);
      world?.dispose();
    };
  }, []);

  const best = ride?.best ?? null;
  const same = ride && (!best || best.start === ride.planned.start);
  return (
    <div ref={root} className="relative text-white">
      <div className="sky sticky top-0 h-lvh overflow-hidden">
        <canvas ref={canvas} className="size-full opacity-0 transition-opacity duration-[1400ms]" aria-hidden />
      </div>
      <div className="relative" style={{ marginTop: "-100lvh", height: `calc(${STORY * 100}svh + max(100svh, var(--stage-min)))` }}>
        <div className="stage sticky flex flex-col overflow-hidden">
          <div className="shade pointer-events-none absolute inset-0" />
          <div className="wrap relative min-h-0 flex-1">
            <div ref={hero}>{children}</div>
            {ride && (
              <>
                <Chapter set={(el) => { plan.current = el; }} w={ride.planned} profile={ride.profile} title={`Inside your airway from ${pad(ride.planned.start)}`} note={`${ride.who}, ${ride.planned.end - ride.planned.start} h outside.`} />
                <Chapter
                  set={(el) => { better.current = el; }} w={best ?? ride.planned} profile={ride.profile}
                  title={same ? "Nothing beats your plan" : `Same job from ${pad(best!.start)}`}
                  note={same ? "No other start you allow does better." : best!.avoidHours ? "Still not good. It is the least bad start." : "Same person, same work, different hour."}
                />
              </>
            )}
          </div>
          {dock}
        </div>
      </div>
      <div className="relative">{after}</div>
    </div>
  );
}
