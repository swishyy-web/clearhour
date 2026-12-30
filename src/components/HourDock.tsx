"use client";

import { Pause, Play } from "lucide-react";
import { VERDICT } from "./VerdictBadge";
import { pad, type PlannedHour, type WindowResult } from "@/lib/planner";
import { fToC } from "@/lib/science";

const BAR = { go: "bg-go-lit", care: "bg-sun", avoid: "bg-avoid-lit bar-avoid" } as const;
const TEXT = { go: "text-go-lit", care: "text-sun", avoid: "text-avoid-lit" } as const;

/** The day as 24 bars. Drag along it and the street above follows. */
export function HourDock({ hours, planned, best, hour, paused, onPause, onScrub, onStart }: {
  hours: PlannedHour[]; planned: WindowResult; best: WindowResult | null; hour: number; paused: boolean;
  onPause: () => void; onScrub: (hour: number) => void; onStart: (hour: number) => void;
}) {
  const shown = hours.find((h) => h.hour === hour) ?? hours[0];
  const { Icon, label } = VERDICT[shown.verdict];
  const top = Math.max(40, ...hours.map((h) => h.pm25));
  const inside = (w: WindowResult | null, h: number) => w !== null && h >= w.start && h < w.end;
  return (
    <div className="shrink-0 bg-night px-4 pb-3 pt-3 sm:px-8 sm:pb-4 lg:px-12">
      <div className="mx-auto max-w-[94rem]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:gap-x-6">
          <p className="display text-3xl tabular-nums sm:text-5xl">{pad(shown.hour)}</p>
          <p className={`flex items-center gap-1.5 text-lg font-bold ${TEXT[shown.verdict]}`}><Icon className="size-5" strokeWidth={3} aria-hidden /> {label}</p>
          <div className="ml-auto flex sm:order-last gap-2">
            {shown.hour !== planned.start && (
              <button type="button" onClick={() => onStart(shown.hour)} className="hidden min-h-10 cursor-pointer rounded-full border border-white/40 px-4 font-semibold hover:bg-white/10 sm:block">
                Start my plan at {pad(shown.hour)}
              </button>
            )}
            <button type="button" onClick={onPause} aria-label={paused ? "Play the street animation" : "Pause the street animation"} className="grid size-10 cursor-pointer place-items-center rounded-full border border-white/40 hover:bg-white/10">
              {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
            </button>
          </div>
          <p className="tabular-nums"><strong>{Math.round(shown.pm25)}</strong> µg/m³ PM2.5</p>
          <p className="tabular-nums">Feels like <strong>{Math.round(fToC(shown.feelsF))} °C</strong></p>
        </div>
        <div className="scrub relative mt-2">
          <div className="grid h-14 grid-cols-24 items-end gap-[2px] sm:h-20" aria-hidden>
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
            {Array.from({ length: 24 }, (_, h) => <span key={h} className={`h-1 ${inside(best, h) ? "bg-go-lit" : "bg-white/10"}`} />)}
            {Array.from({ length: 24 }, (_, h) => <span key={h} className={h % 3 ? "max-md:invisible" : ""}>{h}</span>)}
          </div>
          <input
            type="range" min={0} max={23} step={1} value={shown.hour} onChange={(e) => onScrub(Number(e.target.value))}
            aria-label="Hour of the day" aria-valuetext={`${pad(shown.hour)}, ${label}, PM2.5 ${Math.round(shown.pm25)}, feels like ${Math.round(fToC(shown.feelsF))} °C`}
            className="absolute inset-0 size-full cursor-ew-resize opacity-0"
          />
        </div>
        <p className="mt-1 flex flex-wrap gap-x-5 text-sm text-white/80">
          <span><i className="mr-1.5 inline-block h-1 w-5 bg-white align-middle" />Your plan</span>
          <span><i className="mr-1.5 inline-block h-1 w-5 bg-go-lit align-middle" />{best?.avoidHours ? "Least bad time" : "Best time"}</span>
          <span className="ml-auto max-sm:hidden">Bars show PM2.5. Drag to change the hour.</span>
        </p>
      </div>
    </div>
  );
}
