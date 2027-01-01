import { VerdictBadge } from "./VerdictBadge";
import { pad, type DayOption } from "@/lib/planner";

/** The best start on each forecast day, so "postpone" comes with a day to move to. */
export function NextDays({ days, date, better, onPick }: {
  days: DayOption[]; date: string; better: string | null; onPick: (index: number) => void;
}) {
  const name = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00Z`));
  return (
    <div className="mt-10 border-t border-line pt-8">
      <h3 className="display text-2xl sm:text-3xl">Can it wait?</h3>
      <p className="mt-2 max-w-2xl">The best start for the same person and hours on each forecast day. Later days are less certain, so check again.</p>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {days.map(({ date: d, best }, i) => (
          <li key={d}>
            <button
              type="button" disabled={!best} aria-pressed={d === date} onClick={() => onPick(i)}
              className={`flex h-full w-full flex-col justify-start rounded-2xl border p-4 text-left ${d === date ? "border-white bg-white/15" : "border-line enabled:cursor-pointer enabled:hover:bg-white/10"}`}
            >
              <span className="flex w-full flex-wrap items-center justify-between gap-2"><strong>{i === 0 ? "Today" : i === 1 ? "Tomorrow" : name(d)}</strong>{best && <VerdictBadge verdict={best.verdict} />}</span>
              {best ? (
                <>
                  <span className="display mt-3 block text-3xl tabular-nums">{pad(best.start)}</span>
                  <span className="mt-1 block text-sm tabular-nums">{best.avoidHours} to avoid, {best.careHours} to take care, {Math.round(best.doseUg)} µg PM2.5</span>
                </>
              ) : <span className="mt-3 block text-sm">No start left that fits your limits.</span>}
              {d === better && <span className="mt-2 block font-bold text-sun">{best?.avoidHours ? "Less bad, still unhealthy" : "Better day to go"}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
