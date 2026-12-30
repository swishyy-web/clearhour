"use client";

import { useState } from "react";
import { VERDICT, VerdictBadge } from "./VerdictBadge";
import { pad, type PlannedHour, type WindowResult } from "@/lib/planner";
import { WHO_PM25_24H, fToC } from "@/lib/science";

const LIMITS = { air: "air pollution", heat: "heat", law: "the Saudi midday work ban" } as const;

function Bracket({ window, label, tone, row }: { window: WindowResult; label: string; tone: string; row: number }) {
  // The label sits beside the bar, on the roomier side, so one-hour windows stay readable.
  const labelLeft = window.start > 24 - window.end;
  return (
    <div
      className={`relative h-5 rounded-md ${tone}`}
      style={{ gridColumn: `${window.start + 1} / ${window.end + 1}`, gridRow: row }}
    >
      <span className={`absolute inset-y-0 flex items-center whitespace-nowrap text-xs font-bold ${labelLeft ? "right-full pr-1.5" : "left-full pl-1.5"}`}>{label}</span>
    </div>
  );
}

export function DayRibbon({ hours, planned, best, notBefore, onPickStart }: {
  hours: PlannedHour[];
  planned: WindowResult;
  best: WindowResult | null;
  notBefore: number;
  onPickStart: (hour: number) => void;
}) {
  const [focusHour, setFocusHour] = useState<number | null>(null);
  const top = Math.max(40, ...hours.map((h) => h.pm25)) * 1.05;
  const shown = hours.find((h) => h.hour === focusHour) ?? hours.find((h) => h.hour === planned.start) ?? hours[0];
  const byHour = new Map(hours.map((h) => [h.hour, h]));
  const columns = { gridTemplateColumns: "repeat(24, minmax(0, 1fr))" };
  const who = (WHO_PM25_24H / top) * 100;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h3 className="font-semibold">Fine particles (PM2.5) hour by hour, µg/m³</h3>
        <ul className="flex flex-wrap gap-2" aria-label="Colour key">
          {(["go", "care", "avoid"] as const).map((v) => <li key={v}><VerdictBadge verdict={v} /></li>)}
        </ul>
      </div>

      <div className="mt-4" onMouseLeave={() => setFocusHour(null)}>
        <div className="grid gap-y-1" style={columns}>
          <Bracket window={planned} label="Your plan" tone="bg-white ring-2 ring-inset ring-ink" row={1} />
          {best && <Bracket window={best} label={best.avoidHours ? "Least bad" : "Best time"} tone="bg-deep" row={2} />}
        </div>

        <div className="relative mt-2 grid h-44 items-end border-b border-soft" style={columns}>
          <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-ink/60" style={{ bottom: `${who}%` }}>
            <span className="absolute bottom-0.5 left-0 rounded bg-white/90 px-1 text-xs font-semibold">WHO daily guideline {WHO_PM25_24H}</span>
          </div>
          {Array.from({ length: 24 }, (_, hour) => {
            const h = byHour.get(hour);
            if (!h) return <div key={hour} />;
            const past = hour < notBefore;
            return (
              <button
                key={hour}
                type="button"
                onMouseEnter={() => setFocusHour(hour)}
                onFocus={() => setFocusHour(hour)}
                onBlur={() => setFocusHour(null)}
                onClick={() => onPickStart(hour)}
                aria-label={`${pad(hour)}: PM2.5 ${Math.round(h.pm25)}, feels like ${Math.round(fToC(h.feelsF))} °C, ${VERDICT[h.verdict].label}${past ? ", already passed" : ""}. Start my plan here.`}
                className={`group flex h-full cursor-pointer items-end px-px sm:px-0.5 ${shown.hour === hour ? "bg-page" : ""}`}
              >
                <span
                  className={`block w-full rounded-t ${VERDICT[h.verdict].bar} ${past ? "opacity-35" : ""} transition-[height] duration-300`}
                  style={{ height: `${Math.max(2, (h.pm25 / top) * 100)}%` }}
                />
              </button>
            );
          })}
        </div>

        <div className="grid text-center text-xs tabular-nums text-soft" style={columns} aria-hidden>
          {Array.from({ length: 24 }, (_, hour) => {
            const h = byHour.get(hour);
            const { Icon, icon } = VERDICT[h?.verdict ?? "go"];
            return (
              <div key={hour} className="pt-1">
                {h && <Icon className={`mx-auto size-3 ${icon} ${hour < notBefore ? "opacity-35" : ""}`} strokeWidth={3} />}
                <span className={hour % 3 ? "hidden md:inline" : "whitespace-nowrap"}>{hour}</span>
              </div>
            );
          })}
        </div>

        <h3 className="mt-4 font-semibold">Feels like, °C</h3>
        <div className="mt-1 grid gap-px" style={columns} aria-hidden>
          {Array.from({ length: 24 }, (_, hour) => {
            const h = byHour.get(hour);
            if (!h) return <div key={hour} />;
            const tint = h.feelsF >= 103 ? "bg-avoid text-white" : h.feelsF >= 80 ? "bg-care-tint" : "bg-go-tint";
            return (
              <div key={hour} className={`flex h-7 items-center justify-center text-xs font-semibold tabular-nums ${tint} ${hour < notBefore ? "opacity-45" : ""}`}>
                <span className="hidden sm:inline">{Math.round(fToC(h.feelsF))}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 min-h-20 rounded-lg bg-page p-3" aria-live="polite">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <strong className="tabular-nums">{pad(shown.hour)}</strong>
          <VerdictBadge verdict={shown.verdict} />
          <span className="tabular-nums">PM2.5 {Math.round(shown.pm25)} µg/m³</span>
          {shown.pm10 !== null && <span className="tabular-nums">PM10 {Math.round(shown.pm10)} µg/m³</span>}
          <span className="tabular-nums">Feels like {Math.round(fToC(shown.feelsF))} °C</span>
        </p>
        <p className="mt-1 text-sm text-soft">
          {shown.airLabel} air, US AQI {shown.aqi > 300 ? "over 300" : shown.aqi} from {shown.driver}. Heat: {shown.heatLabel.toLowerCase()}.
          {shown.limitedBy.length > 0 && ` Limited by ${shown.limitedBy.map((l) => LIMITS[l]).join(" and ")}.`}
        </p>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-2 font-semibold text-brand">Show the hours as a table</summary>
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-white">
              <tr>{["Hour", "PM2.5", "AQI", "Feels like", "Verdict"].map((t) => <th key={t} className="py-1.5 pr-3">{t}</th>)}</tr>
            </thead>
            <tbody>
              {hours.map((h) => (
                <tr key={h.hour} className="border-t border-line">
                  <td className="py-1.5 pr-3">{pad(h.hour)}</td>
                  <td className="pr-3">{h.pm25.toFixed(1)}</td>
                  <td className="pr-3">{h.aqi > 300 ? "over 300" : h.aqi}</td>
                  <td className="pr-3">{Math.round(fToC(h.feelsF))} °C</td>
                  <td>{VERDICT[h.verdict].label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
