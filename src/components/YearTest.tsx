import year from "@/data/backtest.json";
import { percentCut } from "@/lib/planner";

const { all, withoutSaudi } = year;
const share = (n: number) => Math.round((n / all.days) * 100);
const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

/** What the planner would have changed on every day of a real year. Numbers come from `npm run backtest`. */
export function YearTest({ who }: { who: string }) {
  const person = year.people.find((p) => p.name === who) ?? year.people[0];
  const cities = Object.entries(person.cities);
  const top = Math.max(...cities.map(([, c]) => c.avoidPlanned));
  return (
    <section className="wrap mt-[60svh] py-10 max-sm:px-2" aria-labelledby="year-title">
      <div className="glass rise grid gap-10 rounded-[2rem] p-4 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-16">
        <div className="min-w-0">
          <h2 id="year-title" className="display text-[clamp(2.2rem,4.4vw,4rem)]">Tested on a real year</h2>
          <p className="clock mt-8 text-[clamp(4rem,22vw,9.5rem)] lg:text-[clamp(6rem,10vw,10rem)] text-sun">{percentCut(all.avoidPlanned, all.avoidSameDay)}%</p>
          <p className="display mt-5 text-2xl">fewer hours rated Avoid</p>
          <p className="mt-4 max-w-md">
            We replayed every day from {day(year.from)} to {day(year.to)} in {cities.length} cities for the four people in the menu. That is {all.days.toLocaleString("en")} plans on real hourly data.
          </p>
          <p className="mt-3 max-w-md text-soft">
            This is with perfect knowledge of the day. Choosing with only the day before’s data still cut Avoid hours by {percentCut(all.avoidPlanned, all.avoidDayBefore)}%.
          </p>
        </div>
        <div className="min-w-0">
          <h3 className="font-bold">{person.name}: hours rated Avoid in the year</h3>
          <p className="mt-1 flex flex-wrap gap-x-5 text-sm">
            <span className="flex items-center gap-2"><span className="h-1.5 w-6 bg-white" aria-hidden /> Usual time</span>
            <span className="flex items-center gap-2"><span className="h-1.5 w-6 bg-go" aria-hidden /> ClearHour’s time</span>
          </p>
          <table className="mt-3 w-full text-left tabular-nums">
            <thead className="text-sm text-soft">
              <tr>
                <th scope="col" className="py-2 pr-3 font-semibold">City</th>
                <th scope="col" className="w-1/2 py-2 font-semibold">Avoid hours</th>
                <th scope="col" className="py-2 pl-3 text-right font-semibold">PM2.5 breathed in</th>
              </tr>
            </thead>
            <tbody>
              {cities.map(([city, c]) => (
                <tr key={city} className="border-t border-line">
                  <th scope="row" className="py-2 pr-3 font-semibold">{city}</th>
                  <td className="py-2">
                    {([["Usual time", c.avoidPlanned, "bg-white"], ["ClearHour’s time", c.avoidSameDay, "bg-go"]] as const).map(([label, n, colour]) => (
                      <span key={label} className="flex items-center gap-2 text-sm leading-5">
                        <span className="sr-only">{label}:</span>
                        <span className={`h-2 min-w-px rounded-r ${colour}`} style={{ width: `${(n / top) * 75}%` }} aria-hidden />
                        {n.toLocaleString("en")}
                      </span>
                    ))}
                  </td>
                  <td className="py-2 pl-3 text-right">{Math.abs(Math.round(c.doseCut))}% {c.doseCut < 0 ? "more" : "less"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-5 border-t border-line pt-4">
            <strong>Where it falls short.</strong> On {share(all.noGoodDays)}% of days even the best start had an Avoid hour, mostly from dust or heat that lasts all day. On {share(all.moreDustDays)}% the advice meant breathing in more PM2.5 to escape worse heat or another pollutant.
          </p>
          <p className="mt-3">
            <strong>The model’s dust looks too high in Riyadh.</strong> Without the two Saudi cities, Avoid hours fall by {percentCut(withoutSaudi.avoidPlanned, withoutSaudi.avoidSameDay)}%, but PM2.5 breathed in falls by only {Math.round(withoutSaudi.doseCut)}%, not {Math.round(all.doseCut)}%.
          </p>
        </div>
      </div>
    </section>
  );
}
