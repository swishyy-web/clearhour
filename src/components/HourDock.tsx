"use client";

import { Pause, Play } from "lucide-react";
import { VERDICT } from "./VerdictBadge";
import { pad, type PlannedHour, type WindowResult } from "@/lib/planner";
import { fToC } from "@/lib/science";

const BAR = { go: "bg-go", care: "bg-sun", avoid: "bg-avoid bar-avoid" } as const;
const TEXT = { go: "text-go", care: "text-sun", avoid: "text-avoid" } as const;

/** The day as 24 bars. Drag along it and the scene follows. */
export function HourDock({ hours, planned, best, hour, motion, onMotion, onScrub, onStart }: {
  hours: PlannedHour[]; planned: WindowResult; best: WindowResult | null; hour: number; motion: boolean;
  onMotion: () => void; onScrub: (hour: number) => void; onStart: (hour: number) => void;
}) {
  const shown = hours.find((h) => h.hour === hour) ?? hours[0];
  const { Icon, label } = VERDICT[shown.verdict];
  const top = Math.max(40, ...hours.map((h) => h.pm25));
  const inside = (w: WindowResult | null, h: number) => w !== null && h >= w.start && h < w.end;
  return (
    <div className="wrap relative shrink-0 pb-3 max-sm:px-2 sm:pb-5">
      <div className="glass rounded-3xl px-4 py-2.5 sm:py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:gap-x-6">
          <p className="display text-3xl tabular-nums sm:text-4xl">{pad(shown.hour)}</p>
          <p className={`flex items-center gap-1.5 text-lg font-bold ${TEXT[shown.verdict]}`}><Icon className="size-5" strokeWidth={3} aria-hidden /> {label}</p>
          <div className="ml-auto flex sm:order-last gap-2">
            {shown.hour !== planned.start && (
              <button type="button" onClick={() => onStart(shown.hour)} className="hidden min-h-10 cursor-pointer rounded-full border border-white/40 px-4 font-semibold hover:bg-white/10 sm:block">
                Start my plan at {pad(shown.hour)}
              </button>
            )}
            <button type="button" onClick={onMotion} aria-label={motion ? "Pause the animation" : "Play the animation"} className={`flex h-10 min-w-10 cursor-pointer items-center justify-center gap-2 rounded-full ${motion ? "border border-white/40 hover:bg-white/10" : "bg-sun px-4 font-bold text-deep hover:bg-white"}`}>
              {motion ? <Pause className="size-4" aria-hidden /> : <><Play className="size-4" aria-hidden /> Play</>}
            </button>
          </div>
          <p className="tabular-nums"><strong>{Math.round(shown.pm25)}</strong> µg/m³ PM2.5</p>
          <p className="tabular-nums">Feels like <strong>{Math.round(fToC(shown.feelsF))} °C</strong></p>
          <p className="flex gap-x-4 text-sm text-white/85 max-sm:text-xs">
            <span><i className="mr-1.5 inline-block h-1 w-5 bg-white align-middle" />Your plan</span>
            <span><i className="mr-1.5 inline-block h-1 w-5 bg-go align-middle" />{best?.avoidHours ? "Least bad time" : "Best time"}</span>
          </p>
        </div>
        <div className="scrub relative mt-2">
          <div className="grid h-10 grid-cols-24 items-end gap-[2px] sm:h-14" aria-hidden>
            {Array.from({ length: 24 }, (_, h) => {
              const x = hours.find((y) => y.hour === h);
              return (
                <div key={h} className={`flex h-full items-end ${h === shown.hour ? "bg-white/25" : ""}`}>
                  {x && <span className={`block w-full rounded-t-[3px] transition-[height] duration-500 ${BAR[x.verdict]}`} style={{ height: `${Math.max(5, (x.pm25 / top) * 100)}%` }} />}
                </div>
              );
            })}
          </div>
          <div className="mt-1 grid grid-cols-24 gap-x-[2px] gap-y-0.5 text-center text-xs tabular-nums" aria-hidden>
            {Array.from({ length: 24 }, (_, h) => <span key={h} className={`h-1 ${inside(planned, h) ? "bg-white" : "bg-white/10"}`} />)}
            {Array.from({ length: 24 }, (_, h) => <span key={h} className={`h-1 ${inside(best, h) ? "bg-go" : "bg-white/10"}`} />)}
            {Array.from({ length: 24 }, (_, h) => <span key={h} className={h % 3 ? "max-md:invisible" : ""}>{h}</span>)}
          </div>
          <input
            type="range" min={0} max={23} step={1} value={shown.hour} onChange={(e) => onScrub(Number(e.target.value))}
            aria-label="Hour of the day" aria-valuetext={`${pad(shown.hour)}, ${label}, PM2.5 ${Math.round(shown.pm25)}, feels like ${Math.round(fToC(shown.feelsF))} °C`}
            className="absolute inset-0 size-full cursor-ew-resize opacity-0"
          />
        </div>
      </div>
    </div>
  );
}
