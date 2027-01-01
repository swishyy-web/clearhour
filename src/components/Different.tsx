import { Check, Minus } from "lucide-react";

const TOOLS = ["AirNow app", "OSHA-NIOSH heat app", "ClearHour"] as const;
/** What each app's own official page lists. null means the page does not mention it. */
const ROWS: [string, string | null, string | null, string][] = [
  ["Looks ahead", "Air forecast", "Hourly heat", "Hourly air and heat"],
  ["Heat and dirty air together", null, null, "The worse one decides"],
  ["Best start for your whole shift", null, "You compare the hours", "Tries every start you allow"],
  ["Dust you would breathe in", null, null, "For your age and effort"],
  ["What each action is worth", null, "General precautions", "Time, pace, rest and mask, in numbers"],
  ["Message for the crew", null, null, "English and Arabic"],
];

/** How ClearHour differs from two well-known free tools. */
export function Different() {
  return (
    <section className="wrap mt-[60svh] py-10 max-sm:px-2" aria-labelledby="different-title">
      <div className="glass rise rounded-[2rem] p-4 sm:p-10">
        <h2 id="different-title" className="display max-w-5xl text-[clamp(2.2rem,5vw,4.6rem)]">Others give a rating. This picks the hour.</h2>
        <p className="mt-5 max-w-2xl text-lg">
          Good free tools already rate the air or the heat. ClearHour puts both into one decision: when should this person start?
        </p>
        <table className="mt-10 w-full text-left max-md:block">
          <thead className="max-md:sr-only">
            <tr>
              <td />
              {TOOLS.map((t) => <th key={t} scope="col" className={`pb-4 pr-4 text-lg font-bold ${t === "ClearHour" ? "text-sun" : ""}`}>{t}</th>)}
            </tr>
          </thead>
          <tbody className="max-md:block">
            {ROWS.map(([what, ...cells]) => (
              <tr key={what} className="border-t border-line align-top max-md:block max-md:py-4">
                <th scope="row" className="py-4 pr-6 font-bold max-md:block max-md:py-0 max-md:text-lg">{what}</th>
                {cells.map((cell, i) => (
                  <td key={TOOLS[i]} className={`py-4 pr-4 max-md:flex max-md:justify-between max-md:gap-4 max-md:py-1.5 max-md:pr-0 ${i === 2 ? "font-bold" : "text-soft"}`}>
                    <span className={`md:hidden ${i === 2 ? "text-sun" : ""}`}>{TOOLS[i]}</span>
                    <span className="inline-flex items-start gap-2 max-md:text-right">
                      {cell ? <Check className="mt-0.5 size-5 shrink-0 text-go" aria-hidden /> : <Minus className="mt-0.5 size-5 shrink-0" aria-hidden />}
                      {cell ?? "Not listed"}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-5 max-w-3xl border-t border-line pt-4 text-sm text-soft">
          Based on the official <a className="underline" href="https://www.airnow.gov/airnow-mobile-app" target="_blank" rel="noreferrer">AirNow</a> and <a className="underline" href="https://www.cdc.gov/niosh/heat-stress/communication-resources/app.html" target="_blank" rel="noreferrer">OSHA-NIOSH</a> app pages, read on 1 January 2027. “Not listed” means the page does not mention it. Other apps may offer some of these.
        </p>
      </div>
    </section>
  );
}
